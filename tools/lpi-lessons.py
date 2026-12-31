#!/usr/bin/env python3
"""Turns LPI's official Learning Materials (PDF) into the pages of Learning Mode, without changing their words.

    pip install pymupdf
    python3 tools/lpi-lessons.py 101=<101-500.pdf> 102=<102-500.pdf>

The licence of the materials (CC BY-NC-ND 4.0) allows another format but no changed versions. So this script
only leaves out what belongs to the paper: page headers and footers, page numbers, the cover pages and the table of
contents. It joins what a page break had cut in two. After that it reads the result back and compares it, letter by
letter, with the text that Poppler's pdftotext, a different program, finds in the PDF. It stops if anything differs.
Then run tools/check-lessons.py, which compares more than letters.
Do not edit the files in game/learn/101 and game/learn/102 by hand.
"""
import collections, hashlib, html, html.parser, json, pathlib, re, subprocess, sys
import pymupdf

OUT = pathlib.Path(__file__).resolve().parent.parent / 'game' / 'learn'
FLAGS = pymupdf.TEXT_PRESERVE_WHITESPACE | pymupdf.TEXT_PRESERVE_LIGATURES | pymupdf.TEXT_INHIBIT_SPACES
TOP, BOTTOM, LEFT, RIGHT = 60, 735, 48.24, 563.76  # the text area of a page, in points
HEADINGS = {25: 'h1', 19: 'h2', 16: 'h3', 14: 'h1', 13: 'h4'}
notes = collections.defaultdict(list)


def near(a, b, by=1.0):
    return abs(a - b) <= by


# ---- One page: lines of text, and the boxes drawn around some of them ----

def split_at_cells(span, cells):
    """MuPDF can take the text of two table cells side by side for one piece. The border between them parts it."""
    y = span['origin'][1]
    borders = [c.x0 for c in cells if c.y0 <= y <= c.y1]
    parts = [[]]
    for c in span['chars']:
        if parts[-1] and any(parts[-1][-1]['bbox'][0] < b <= c['bbox'][0] for b in borders): parts.append([])
        parts[-1].append(c)
    for n, chars in enumerate(parts):
        if n < len(parts) - 1:
            while chars and chars[-1]['c'].isspace(): chars.pop()
        if chars: yield ''.join(c['c'] for c in chars), pymupdf.Rect(chars[0]['bbox']) | pymupdf.Rect(chars[-1]['bbox'])


def read_lines(page, cells):
    links = [(pymupdf.Rect(l['from']), l['uri']) for l in page.get_links() if l.get('uri')]
    spans = []
    for block in page.get_text('rawdict', flags=FLAGS)['blocks']:
        for line in block.get('lines', []):
            for s in line['spans']:
                y = s['origin'][1]
                if not s['chars'] or not TOP < y < BOTTOM:
                    continue
                font, size = s['font'], round(s['size'], 1)
                style = set()
                if 'Mono' in font: style.add('kbd' if size == 7 else 'code')
                if 'Bold' in font: style.add('b')
                if 'Italic' in font: style.add('i')
                if size == 6.4: style.add('sup'); y += 5.8
                for text, box in split_at_cells(s, cells):
                    mid = pymupdf.Point((box.x0 + box.x1) / 2, (box.y0 + box.y1) / 2)
                    href = next((u for r, u in links if r.contains(mid)), None)
                    spans.append(dict(y=y, x0=box.x0, x1=box.x1, text=text, style=frozenset(style), href=href,
                                      size=size, sans='Sans-' in font, gray=s['color'] not in (0, 0x333333)))
    return spans


def as_lines(spans):
    """Spans on one base line, from left to right, are one line."""
    rows = []
    for s in sorted(spans, key=lambda s: (s['y'], s['x0'])):
        if rows and near(rows[-1][0]['y'], s['y'], 1.2): rows[-1].append(s)
        else: rows.append([s])
    for row in rows: row.sort(key=lambda s: s['x0'])
    return rows


def read_boxes(page):
    code, bars, cells, heavy, borders, dashes = [], [], [], [], [], []
    for g in page.get_drawings():
        r, w = g['rect'], g.get('width')
        fill, pen = (round(g[k][0], 2) if g.get(k) else None for k in ('fill', 'color'))
        if g['type'] == 'fs' and w == 0.75 and fill == 0.96: code.append(r)
        elif g['type'] == 's' and pen == 0.93: bars.append((r, 'quote' if w == 5 else 'note'))
        elif g['type'] == 's' and pen == 0.96: dashes.append(r.y0)
        elif g['type'] == 's' and pen == 0.87:
            borders.append(r)
            if w == 1.25: heavy.append(r.y0)
        elif g['type'] == 'f' and fill == 1.0: cells.append(r)
    boxes = [dict(kind='code', rect=r, cut_top=any(near(d, r.y0) for d in dashes), cut_end=any(near(d, r.y1) for d in dashes)) for r in code]
    for r, kind in bars:
        x = r.x0 + 12 if kind == 'note' else r.x0 + 5
        boxes.append(dict(kind=kind, rect=pymupdf.Rect(r.x0 - 85 if kind == 'note' else r.x0 - 3, r.y0, RIGHT + 1, r.y1), bar=r.x0, left=x))
    # Cells with a border belong to a table. Rows that touch are one table.
    cells = [c for c in cells if any(near(b.y0, c.y0) and near(b.y1, c.y0) and b.x0 <= c.x0 + 1 and b.x1 >= c.x1 - 1 for b in borders)]
    tables = []
    for c in sorted(cells, key=lambda c: (round(c.y0, 1), c.x0)):
        t = tables[-1] if tables else None
        if t and near(t['rows'][-1][0].y0, c.y0, 0.5) and c.x0 > t['rows'][-1][-1].x0 + 1: t['rows'][-1].append(c)
        elif t and near(t['rows'][-1][0].y1, c.y0, 0.5) and near(t['rows'][0][0].x0, c.x0): t['rows'].append([c])
        else: tables.append(dict(kind='table', rows=[[c]]))
    for t in tables:
        t['rect'] = pymupdf.Rect(t['rows'][0][0].tl, t['rows'][-1][-1].br)
        t['head'] = any(near(y, t['rows'][0][0].y1, 0.6) for y in heavy)
        boxes.append(t)
    for info in page.get_image_info(xrefs=True):
        if info['width'] not in (1810, 2550):  # the Creative Commons picture in the footer and the cover
            boxes.append(dict(kind='image', rect=pymupdf.Rect(info['bbox']), xref=info['xref'], doc=page.parent))
    return boxes


# ---- Lines and boxes become paragraphs, code, tables ... in reading order ----

def plain(runs):
    return ''.join(t for t, *_ in runs)


def add_runs(runs, line, before=None, width=0):
    """Joins the next line. The PDF drops the space at a line end, but keeps a hyphen where a word was cut."""
    new = [(s['text'], s['style'], s['href']) for s in line]
    if runs:
        old, text = plain(runs), plain(new)
        url = runs[-1][2] and runs[-1][2] == new[0][2] and '://' in old
        joined = (url or old[-1:].isspace() or text[:1].isspace() or re.search(r'[^\s-]-$|[(“]$', old)
                  or 'code' in new[0][1] and re.search(r'(^|\s)--[a-z-]+$', old) and re.match(r'-[a-z]{2}', text)  # --gen|-key
                  or 'code' not in new[0][1] and re.match(r'[.,;:)?!”](?!\w)', text)
                  or 'code' not in runs[-1][1] and re.search(r'\S/$', old))
        # Something without spaces that is too long for a whole line, as in a narrow table, was cut anywhere.
        used = before[-1]['x1'] - before[0]['x0']
        if not joined and not re.search(r'\s', plain([(s['text'],) for s in before])) and width - used < 3:
            joined = True
            notes['cut anywhere'].append((old[-30:], text[:30], round(width - used, 1)))
        glue = '' if joined else ' '
        if not re.search(r'[\w.,:;)?!”’\]-]$', old): notes['line ends'].append((old[-25:], glue, text[:25]))
        if runs[-1][1] != new[0][1] and not joined and re.match(r'[^\w/~(]|\w{1,2}\b', text): notes['style change'].append((old[-25:], glue, text[:25]))
        if glue:
            same = runs[-1][1:] == new[0][1:]
            runs.append((glue, *(runs[-1][1:] if same else (frozenset(), None))))
    runs += new


def code_text(rows, box):
    pitch, left = 14.51, box['rect'].x0 + 9
    first = box['rect'].y0 + (10.75 if box['cut_top'] else 19.85)
    out, y = [], first - pitch
    for row in rows:
        out += [[] for _ in range(round((row[0]['y'] - y) / pitch) - 1)]
        if not near(row[0]['x0'], left, 0.6): notes['code indent'].append((round(row[0]['x0'] - left, 1), plain([(s['text'],) for s in row])))
        for n, s in enumerate(row):  # every letter is 5.4 points wide, so this finds lost or added spaces
            if not near(s['x0'], left + 5.4 * len(plain([(t['text'],) for t in row[:n]])), 1): notes['code columns'].append(plain([(t['text'],) for t in row]))
        out.append([(s['text'].replace('\u00a0', ' '), s['style'] - {'code'}, s['href']) for s in row])
        y = row[0]['y']
    if box['cut_end']: out += [[] for _ in range(int((box['rect'].y1 - y - 2) / pitch))]
    return out


def items_of(spans, boxes, left, right):
    """Everything inside one area, from top to bottom."""
    outer = [b for b in boxes if not any(o is not b and o['rect'].contains(b['rect']) and o['rect'] != b['rect'] for o in boxes)]
    items, free = [], list(spans)
    for b in outer:
        r = b['rect']
        inside = lambda s: r.y0 - 0.5 <= s['y'] <= r.y1 + 0.5 and r.x0 - 1 <= s['x0'] <= r.x1 + 1
        mine = [s for s in free if inside(s)]
        free = [s for s in free if not inside(s)]
        within = [x for x in boxes if x is not b and r.contains(x['rect'])]
        item = dict(kind=b['kind'], y=r.y0, end=r.y1, x=r.x0)
        if b['kind'] == 'code':
            item.update(lines=code_text(as_lines(mine), b), cut_top=b['cut_top'], cut_end=b['cut_end'])
        elif b['kind'] == 'table':
            item.update(head=b['head'], cols=[round(c.x0) for c in b['rows'][0]], rows=[[items_of(
                [s for s in mine if c.y0 - 0.5 <= s['y'] <= c.y1 + 0.5 and c.x0 - 0.5 <= s['x0'] < c.x1],
                [x for x in within if c.contains(x['rect'])], c.x0 + 3, c.x1 - 3) for c in row] for row in b['rows']])
        elif b['kind'] == 'image':
            item.update(xref=b['xref'], doc=b['doc'])
        else:
            label = [s for s in mine if s['x0'] < b['bar']]
            item.update(label=''.join(s['text'] for s in label), x=min([s['x0'] for s in label] or [b['bar'] - 42.2]) - 12 if b['kind'] == 'note' else b['bar'],
                        left=b['left'], kids=items_of([s for s in mine if s['x0'] >= b['bar']], within, b['left'], right - 12))
        items.append(item)
    for row in as_lines(free):
        size = max(s['size'] for s in row)
        heading = HEADINGS.get(size) if row[0]['sans'] or 'code' in row[0]['style'] else None
        marker, x = None, row[0]['x0'] - (2 if 'kbd' in row[0]['style'] else 0)  # a key has a border
        m = None if heading else re.match(r'[•◦▪]|\d+\.|[a-z]\.', row[0]['text'])
        # A list item's number or bullet stands left of the text edge, which is always a multiple of 15 points away.
        if m and not near((x - left) % 15, 0, 0.3) and not near((x - left) % 15, 15, 0.3):
            marker, x = m[0], left + 15 * -(-(x - left + 6 * len(m[0]) - 5) // 15)
            row = [dict(row[0], text=row[0]['text'][m.end():]), *row[1:]]
            if not row[0]['text']: row = row[1:]
        items.append(dict(kind='text', y=row[0]['y'], end=row[0]['y'], x=x, x1=row[-1]['x1'], right=right, marker=marker, heading=heading,
                          by=all(s['gray'] for s in row), caption=size == 10.4, rows=[row]))
    items.sort(key=lambda i: i['y'])
    out = []
    for i in items:
        p = out[-1] if out else None
        if (p and i['kind'] == p['kind'] == 'text' and not i['marker'] and i['heading'] == p['heading'] and near(i['x'], p['x'])
                and i['y'] - p['end'] < (17.5 if not i['heading'] else 2 * i['rows'][0][0]['size'])):
            p['rows'] += i['rows']; p['end'] = i['end']; p['x1'] = i['x1']
        else: out.append(i)
    return out


def join_pages(before, after):
    """Puts together what a page break had cut."""
    if not before or not after: return before + after
    a, b = before[-1], after[0]
    if a['kind'] == b['kind']:
        if a['kind'] == 'text' and not b['marker'] and not a['heading'] and not b['heading'] and near(a['x'], b['x']) and near(a['x1'], a['right'], 0.05):
            a.update(rows=a['rows'] + b['rows'], x1=b['x1'], end=b['end'])  # only a line that goes on is stretched to the edge
            return before + after[1:]
        if a['kind'] == 'code' and a['cut_end'] and b['cut_top']:
            a.update(lines=a['lines'] + b['lines'], cut_end=b['cut_end'])
            return before + after[1:]
        if a['kind'] == 'table' and a['cols'] == b['cols'] and a['end'] > 600 and b['y'] < 75 and len(a['cols']) > 1:
            text = lambda t: [''.join(plain_items(c)) for c in t['rows'][0]]
            again = a['head'] and text(a) == text(b)
            notes['table over pages'].append((again, text(a)[:3], text(b)[:3]))
            if again: repeated.append(''.join(text(b)))
            a['rows'] += b['rows'][1:] if again else b['rows']
            return before + after[1:]
        if a['kind'] in ('note', 'quote') and a['end'] > 600 and b['y'] < 80 and not (a.get('label') and b.get('label')):
            a.update(label=a['label'] or b['label'], kids=join_pages(a['kids'], b['kids']), end=b['end'])
            return before + after[1:]
    return before + after


repeated = []


def plain_items(items):
    for i in items:
        if i['kind'] == 'text':
            if i['marker']: yield i['marker']
            for row in i['rows']: yield ''.join(s['text'] for s in row)
        elif i['kind'] == 'code':
            for line in i['lines']: yield plain(line)
        elif i['kind'] == 'table':
            for row in i['rows']:
                for c in row: yield from plain_items(c)
        elif i['kind'] in ('note', 'quote'):
            yield i['label']; yield from plain_items(i['kids'])


# ---- HTML ----

def inline(runs):
    merged = []
    for t, style, href in runs:
        if merged and merged[-1][1:] == (style, href) and 'kbd' not in style: merged[-1] = (merged[-1][0] + t, style, href)
        else: merged.append((t, style, href))
    out = ''
    for t, style, href in merged:
        h = html.escape(t, quote=False)
        for name, tag in (('sup', 'sup'), ('kbd', 'kbd'), ('code', 'code'), ('i', 'em'), ('b', 'strong')):
            if name in style: h = f'<{tag}>{h}</{tag}>'
        out += f'<a href="{html.escape(href)}">{h}</a>' if href else h
    return out


def runs_of(item):
    runs = []
    for n, row in enumerate(item['rows']): add_runs(runs, row, item['rows'][n - 1], item['right'] - item['x'])
    return runs


def to_html(items, left, where):
    """Nests lists and definitions by how far they are indented."""
    root = dict(tag='', x=left, kids=[])
    stack = [root]

    def last_list(tag, attrs=''):
        kids = stack[-1]['kids']
        if not (kids and isinstance(kids[-1], dict) and kids[-1]['tag'] == tag): kids.append(dict(tag=tag, attrs=attrs, kids=[]))
        return kids[-1]

    for n, i in enumerate(items):
        x, after = i['x'], items[n + 1] if n + 1 < len(items) else None
        if i['kind'] == 'text' and i['marker']:
            while len(stack) > 1 and stack[-1]['x'] >= x - 2: stack.pop()
            number = re.match(r'\d+', i['marker'])
            tag = 'ol' if i['marker'][-1] == '.' else 'ul'
            group = last_list(tag)
            attrs = ''
            if number:
                if int(number[0]) == 1 and group['kids']:
                    group = dict(tag='ol', attrs='', kids=[]); stack[-1]['kids'].append(group)
                if int(number[0]) != len(group['kids']) + 1: attrs = f' value="{number[0]}"'
            elif tag == 'ol': group['attrs'] = ' type="a"'
            li = dict(tag='li', attrs=attrs, x=x, kids=[f'<p>{inline(runs_of(i))}</p>'])
            group['kids'].append(li); stack.append(li)
            continue
        while len(stack) > 1 and x < stack[-1]['x'] - 2: stack.pop()
        if i['kind'] != 'text' or not i['heading']:
            if x > stack[-1]['x'] + 3 and not (i['kind'] == 'text' and i['caption']): notes['indent'].append((where, i['kind'], round(x - stack[-1]['x'], 1), ''.join(plain_items([i]))[:50]))
        kids = stack[-1]['kids']
        if i['kind'] == 'text':
            runs = runs_of(i)
            if i['heading']:
                stack = [root]
                kids = root['kids']
                # A heading is bold as a whole, so that needs no tag.
                kids.append(f"<{i['heading']}>{inline([(t, s - {'b'}, h) for t, s, h in runs])}</{i['heading']}>")
            elif after and after['x'] >= x + 13 and near(after['x'], x + 15) | bool(after.get('marker')) and all('b' in s or not t.strip() for t, s, _ in runs):
                group = last_list('dl')
                group['kids'].append(f"<dt>{inline([(t, s - {'b'}, h) for t, s, h in runs])}</dt>")
                dd = dict(tag='dd', attrs='', x=x + 15, kids=[])
                if not (after.get('marker') is None and after['x'] < x + 13): group['kids'].append(dd); stack.append(dd)
            else:
                if all('b' in s for t, s, _ in runs if t.strip()) and len(root['kids']) and where: notes['bold paragraph'].append((where, plain(runs)[:60]))
                kids.append(f"<p{' class=by' if i['by'] else ' class=cap' if i['caption'] else ''}>{inline(runs)}</p>")
        elif i['kind'] == 'code':
            kids.append('<pre tabindex="0"><code>' + '\n'.join(inline(line) for line in i['lines']) + '</code></pre>')
        elif i['kind'] == 'image':
            data = i['doc'].extract_image(i['xref'])
            name = f"{where}-{len([1 for f in files if f.startswith(where + '-')]) + 1}.{data['ext']}"
            files[name] = data['image']
            kids.append(f'<img src="learn/{name}" width="{data["width"]}" height="{data["height"]}" alt="" loading="lazy" />')
        elif i['kind'] == 'table':
            if len(i['rows']) == 1 and len(i['rows'][0]) == 1 and not i['rows'][0][0] and i['end'] - i['y'] < 12:
                kids.append('<div class="blank"></div>'); continue
            rows = []
            for r, row in enumerate(i['rows']):
                tag = 'th scope="col"' if i['head'] and r == 0 else 'td'
                cells = ''
                for c in row:
                    body = to_html(c, c[0]['x'] if c else 0, where)
                    if body.count('<p>') == 1 and body.startswith('<p>') and body.endswith('</p>'): body = body[3:-4]
                    cells += f'<{tag}>{body}</{tag[:2]}>'
                rows.append(f'<tr>{cells}</tr>')
            kids.append('<div class="table" tabindex="0"><table>' + (f"<thead>{rows.pop(0)}</thead>" if i['head'] else '') + f"<tbody>{''.join(rows)}</tbody></table></div>")
        elif i['kind'] == 'note':
            if not i['label']: notes['note without label'].append(where)
            kids.append(f"<aside class=\"{i['label'].lower()}\"><strong>{i['label']}</strong><div>{to_html(i['kids'], i['left'], where)}</div></aside>")
        else:
            kids.append(f"<blockquote>{to_html(i['kids'], min(k['x'] for k in i['kids']), where)}</blockquote>")

    def write(node):
        if isinstance(node, str): return node
        body = ''.join(map(write, node['kids']))
        if node['tag'] == 'li': body = re.sub(r'^<p>((?:(?!</p>).)*)</p>(?=$|<[uo]l)', r'\1', body)
        return f"<{node['tag']}{node['attrs']}>{body}</{node['tag']}>" if node['tag'] else body
    return write(root)


# ---- The whole document ----

files = {}


def convert(exam, path):
    doc = pymupdf.open(path)
    parts, part, imprint = [], None, ''
    for number, page in enumerate(doc, 1):
        boxes = read_boxes(page)
        cells = [c for b in boxes if b['kind'] == 'table' for row in b['rows'] for c in row]
        items = items_of(read_lines(page, cells), boxes, LEFT, RIGHT)
        first = next((i for i in items if i['kind'] == 'text'), None)
        title = plain(runs_of(first)) if first else ''
        size = first['rows'][0][0]['size'] if first else 0
        if title.startswith('Imprint'):
            imprint = [plain(runs_of(i)) for i in items if i['kind'] == 'text'][1:]
            break
        if m := re.fullmatch(r'(\d+\.\d+) Lesson (\d+)', title) if first and first['heading'] else None: part = dict(id=f'{m[1]}-{m[2]}', title=title, items=[], pages=[number, 0])
        elif m := re.fullmatch(r'(\d+\.\d+) (?!Lesson)(.+)', title) if size == 14 else None: part = dict(id=m[1], title=title, items=[], pages=[number, 0])
        elif re.match(r'Topic \d+:', title) and len(items) < 3: topics.append(dict(id=title[6:9], title=title)); part = None
        else: title = None
        if title and part: parts.append(part)
        if not part:
            if number > 11 and items and not title: notes['skipped page'].append((exam, number))
            continue
        repeated.clear()
        part['items'] = join_pages(part['items'], items)
        part['repeated'] = part.get('repeated', []) + repeated
        part['pages'][1] = number
    for p in parts:
        body = to_html(p['items'], LEFT, f"{exam}/{p['id']}")
        # One lesson (101.2) has its headings one level higher than all others.
        if body.count('<h1>') > 1:
            title, rest = body.split('</h1>', 1)
            body = title + '</h1>' + re.sub(r'(</?h)([1-3])>', lambda m: f'{m[1]}{int(m[2]) + 1}>', rest)
        # One section for each main heading, so that Learning Mode can keep the answers closed.
        head, *rest = re.split(r'(?=<h2>|<h3>(?:Guided|Explorational|Answers))', body)
        p['html'] = head + ''.join(f'<section>{s}</section>\n' for s in rest)
        # An objective is shown inside the page of its first lesson, so its title is one level lower.
        if '-' not in p['id']: p['html'] = re.sub(r'(</?h)1>', r'\g<1>2>', p['html'])
    return parts, imprint


topics = []


def letters(text):
    return re.sub(r'\s+', '', text)


def words(text):
    return collections.Counter(re.sub(r'[\u2009\u202f\u00a0]', ' ', text).split())


def verify(path, part):
    """Compares a finished page with what pdftotext reads on the same pages of the PDF."""
    a, b = part['pages']
    raw = subprocess.run(['pdftotext', '-raw', '-enc', 'UTF-8', '-f', str(a), '-l', str(b), '-x', '0', '-y', str(TOP - 4), '-W', '612', '-H', str(BOTTOM - TOP), '-r', '72', path, '-'],
                         capture_output=True, text=True, check=True).stdout
    raw = re.sub('[◦▪]', '•', raw)
    reader = Reader()
    reader.feed(part['html'])
    ours = reader.text
    want, got = collections.Counter(letters(raw)), collections.Counter(letters(ours))
    for r in part['repeated']: got += collections.Counter(letters(r))
    # The same pieces must follow in the same order. The labels of notes stand beside them, so they are left out.
    place, source = 0, letters(raw)
    for piece in map(letters, reader.text.split('\n')):
        if not piece or piece in ('NOTE', 'TIP', 'WARNING'): continue
        found = source.find(piece, place)
        if found < 0: notes['order'].append((part['id'], piece[:60]))
        else: place = found + len(piece)
    return want - got, got - want, words(raw) - words(ours), words(ours) - words(raw)


class Reader(html.parser.HTMLParser):
    """The text of a page as a browser shows it, with the numbers and bullets of its lists."""
    def __init__(self):
        super().__init__(); self.text, self.lists = '', []

    def handle_starttag(self, tag, attrs):
        if tag in ('ol', 'ul'): self.lists.append([tag, 0])
        if tag not in ('strong', 'em', 'code', 'a', 'sup', 'kbd'): self.text += '\n'
        if tag == 'li':
            kind = self.lists[-1]
            kind[1] = int(dict(attrs).get('value', kind[1] + 1))
            self.text += '• ' if kind[0] == 'ul' else f'{kind[1]}. '

    def handle_endtag(self, tag):
        if tag in ('ol', 'ul'): self.lists.pop()
        if tag not in ('strong', 'em', 'code', 'a', 'sup', 'kbd'): self.text += '\n'

    def handle_data(self, data): self.text += data


def main():
    sources = dict(a.split('=', 1) for a in sys.argv[1:])
    index, different = dict(topics=[], lessons=[], sources={}), 0
    for exam, path in sources.items():
        parts, imprint = convert(exam, path)
        for p in parts:
            missing, extra, theirs, ours = verify(path, p)
            if missing or extra: different += 1; print('DIFFERENT', p['id'], dict(missing), dict(extra), *list(theirs)[:9], *list(ours)[:9])
            # What is left are words that a line end had cut in two, and the repeated heads of tables.
            elif theirs or ours: notes['words'].append((p['id'], list(theirs), list(ours)))
            files[f"{exam}/{p['id']}.html"] = f"<!-- {imprint[0]} CC BY-NC-ND 4.0, not under the licence of this repository. See ../LICENSE.txt. Made by tools/lpi-lessons.py; do not edit. -->\n{p['html']}\n"
            index['lessons'].append(dict(id=p['id'], title=p['title']))
        index['sources'][exam] = imprint
    index['topics'] = topics
    for name, found in notes.items():
        print(f'\n## {name}: {len(found)}', *dict.fromkeys(map(str, found)), sep='\n   ')
    if different or notes['order'] or notes['indent'] or notes['note without label'] or notes['code columns'] or notes['code indent']:
        sys.exit('The result differs from the PDF. Nothing was written.')
    for exam in sources:
        for old in (OUT / exam).glob('*'): old.unlink()
    for name, data in files.items():
        (OUT / name).parent.mkdir(parents=True, exist_ok=True)
        (OUT / name).write_bytes(data if isinstance(data, bytes) else data.encode())
    (OUT / 'lessons.js').write_text('// Made by tools/lpi-lessons.py. The titles and notices are LPI\'s, see LICENSE.txt.\nwindow.RackLessons = ' + json.dumps(index, ensure_ascii=False, indent=1) + ';\n')
    # tests/learn.test.mjs compares these, so nobody changes LPI's text by accident.
    made = sorted([*OUT.glob('10?/*'), OUT / 'lessons.js'])
    (OUT.parent.parent / 'tests' / 'lessons.sha256').write_text(''.join(f'{hashlib.sha256(f.read_bytes()).hexdigest()}  {f.relative_to(OUT).as_posix()}\n' for f in made))
    print(f"\n{len(index['lessons'])} pages and {len(files) - len(index['lessons'])} pictures. Every letter and its order match the PDFs.")


if __name__ == '__main__':
    main()
