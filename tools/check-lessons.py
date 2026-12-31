#!/usr/bin/env python3
"""Checks the lessons in game/learn against LPI's PDF files, letter by letter, without any code of lpi-lessons.py.

    pip install pdfplumber
    python3 tools/check-lessons.py 101=<101-500.pdf> 102=<102-500.pdf>

It reads the PDF with pdfminer (lpi-lessons.py uses MuPDF) and lays the letters of the PDF beside the letters of the
finished lesson. For each letter both must agree on: the letter and its order, the space or line break before it,
bold, italic, code, key and superscript, headings and their level, how deep it is indented in lists, which paragraph,
table cell or code block it is in, and where a link leads. Pictures must have the same pixels.
"""
import collections, concurrent.futures, html.parser, io, pathlib, re, sys
import pdfplumber
from PIL import Image

LEARN = pathlib.Path(__file__).resolve().parent.parent / 'game' / 'learn'
LEFT = 48.24
SPACES = ' \u00a0\u2009\u202f'


# ---- The PDF ----

def near(a, b, by=0.6): return abs(a - b) <= by


def read_pages(job):
    path, numbers = job
    out = []
    with pdfplumber.open(path) as pdf:
        for n in numbers:
            page = pdf.pages[n]
            grey = lambda o, k: round(o[k][0], 2) if o.get(k) else None
            cells = [(r['x0'], r['top'], r['x1'], r['bottom']) for r in page.rects if r['bottom'] > 60 and r['fill'] and not r['stroke'] and grey(r, 'non_stroking_color') == 1]
            code = [(r['x0'], r['top'], r['x1'], r['bottom']) for r in page.curves + page.rects if r['stroke'] and grey(r, 'stroking_color') == 0.8 and near(r['linewidth'], 0.75, 0.01)]
            bars = [(l['x0'], l['top'], l['bottom'], l['linewidth']) for l in page.lines if grey(l, 'stroking_color') == 0.93]
            links = [(a['x0'], a['top'], a['x1'], a['bottom'], a['uri']) for a in page.hyperlinks if a.get('uri')]
            chars, space = [], False
            for c in page.chars:
                base = 792 - c['matrix'][5]
                if not 60 < base < 735: continue
                if not c['text'].strip(SPACES): space = True; continue
                size, x, mid = round(c['size'], 1), c['x0'], (c['x0'] + c['x1']) / 2
                inside = lambda boxes: next((i for i, b in enumerate(boxes) if b[0] - 1 <= mid <= b[2] + 1 and b[1] <= base <= b[3]), None)
                chars.append(dict(t=c['text'], x=x, x1=c['x1'], y=base, page=n, font=c['fontname'].split('+')[-1], size=c['size'], space=space, gray=grey(c, 'non_stroking_color') == 0.6,
                                  cell=inside(cells), code=inside(code), link=next((l[4] for l in links if l[0] <= mid <= l[2] and l[1] - 1 <= (c['top'] + c['bottom']) / 2 <= l[3] + 1), None)))
                space = False
            pics = [i for i in page.images if i['srcsize'][0] not in (1810, 2550)]
            out.append(dict(n=n, chars=chars, cells=cells, code=code, bars=bars, pictures=[(i['top'], pixels(i)) for i in pics]))
    return out


def pixels(image):
    data = image['stream']
    kind = str(data.attrs.get('Filter', ''))
    if 'DCT' in kind: return Image.open(io.BytesIO(data.rawdata)).convert('RGB').tobytes()
    raw = data.get_data()
    w, h = image['srcsize']
    return raw if len(raw) == w * h * 3 else Image.frombytes('L', (w, h), raw).convert('RGB').tobytes() if len(raw) == w * h else raw


# ---- The lesson ----

INLINE = {'strong': 'b', 'em': 'i', 'code': 'code', 'kbd': 'kbd', 'sup': 'sup', 'a': None}


class Lesson(html.parser.HTMLParser):
    def __init__(self):
        super().__init__()
        self.chars, self.stack, self.space, self.block, self.lists = [], [], False, 0, []
        self.cell = self.pre = self.table = 0
        self.tables, self.blanks, self.pictures, self.pres = [], 0, [], []
        self.fresh = True

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == 'img': self.pictures.append(attrs['src']); return
        self.stack.append((tag, attrs))
        if tag == 'table': self.tables.append([])
        if tag == 'tr': self.tables[-1].append(0)
        if tag in ('td', 'th'): self.cell += 1; self.tables[-1][-1] += 1
        if tag == 'pre': self.pres.append('')
        if attrs.get('class') == 'blank': self.blanks += 1
        if tag in ('ol', 'ul'): self.lists.append(0)
        if tag not in INLINE: self.block += 1; self.fresh = True
        if tag == 'li':
            self.lists[-1] = int(attrs.get('value', self.lists[-1] + 1))
            ordered = [t for t, _ in self.stack if t in ('ol', 'ul')][-1] == 'ol'
            for c in f'{self.lists[-1]}.' if ordered else '•': self.put(c, marker=True)
            self.fresh = True

    def handle_startendtag(self, tag, attrs):
        self.handle_starttag(tag, attrs)

    def handle_endtag(self, tag):
        while self.stack.pop()[0] != tag: pass
        if tag in ('ol', 'ul'): self.lists.pop()
        if tag not in INLINE: self.block += 1; self.fresh = True

    def put(self, c, marker=False):
        tags = [t for t, _ in self.stack]
        style = {INLINE[t] for t in tags if INLINE.get(t)}
        heading = next((t for t in tags if re.fullmatch('h[1-4]', t)), None)
        if heading or 'dt' in tags or (tags and 'aside' in tags and tags[-1] == 'strong' and tags[-2] == 'aside'): style.add('b')
        # Lists and definitions go 15 points further in. A note starts beside its label.
        depth = sum(t in ('li', 'dd') for t in tags)
        self.chars.append(dict(t=c, style=frozenset(style), heading=heading, depth=depth, block=self.block, first=self.fresh, space=self.space, marker=marker,
                               cell=self.cell if 'td' in tags or 'th' in tags else None, pre=len(self.pres) if 'pre' in tags else None, note='aside' in tags, quote='blockquote' in tags,
                               label='aside' in tags and tags[-1] == 'strong' and tags[-2] == 'aside', line=self.pres[-1].count('\n') if 'pre' in tags else 0,
                               link=next((a['href'] for t, a in self.stack if t == 'a'), None)))
        self.space = self.fresh = False

    def handle_data(self, data):
        if any(t == 'pre' for t, _ in self.stack): 
            for c in data:
                if c in SPACES + '\n': self.space = True
                else: self.put(c)
                self.pres[-1] += c
            return
        for c in data:
            if c in SPACES + '\n': self.space = True
            else: self.put(c)


# ---- Side by side ----

def check(part, pages, page_text, counts):
    wrong = collections.defaultdict(list)
    lesson = Lesson(); lesson.feed(page_text)
    ours, theirs = lesson.chars, [c for p in pages for c in p['chars']]
    for c in theirs:
        if c['t'] in '◦▪': c['t'] = '•'
    # The label of a note stands beside it, so its place in the order can differ.
    labels = lambda cs, is_label: (''.join(c['t'] for c in cs if is_label(c)), [c for c in cs if not is_label(c)])
    is_theirs = lambda c: 'Sans' in c['font'] and any(width < 1 and c['x1'] < x and top - 1 <= c['y'] <= bottom + 1 for x, top, bottom, width in pages_by(pages, c['page'])['bars'])
    a, ours = labels(ours, lambda c: c['label']); b, theirs = labels(theirs, is_theirs)
    if a != b: wrong['labels of notes'].append((a, b))

    text = ''.join(c['t'] for c in theirs)
    pairs, i, heads = [], 0, 0
    for n, c in enumerate(ours):
        if i < len(theirs) and theirs[i]['t'] != c['t'] or i and i < len(theirs) and theirs[i]['page'] != theirs[i - 1]['page'] and theirs[i]['cell'] is not None and c['cell']:
            # A table that goes on over a page repeats its head there. The lesson has it once.
            j = i
            while j < len(theirs) and theirs[j]['page'] == theirs[i]['page'] and theirs[j]['cell'] is not None and near(cell_of(pages, theirs[j])[1], cell_of(pages, theirs[i])[1]): j += 1
            if text[i:j] and text[i:j] in text[:i] and text[j:j + 8] == ''.join(x['t'] for x in ours[n:n + 8]) and theirs[i]['t'] != c['t']: i = j; heads += 1
        if i >= len(theirs) or theirs[i]['t'] != c['t']:
            wrong['text'].append((''.join(x['t'] for x in ours[max(0, n - 20):n + 20]), text[max(0, i - 20):i + 20])); break
        pairs.append((c, theirs[i])); i += 1
    else:
        if i != len(theirs): wrong['text'].append(('missing at the end', text[i:i + 60]))
    show = lambda n: ''.join((' ' if p[0]['space'] else '') + p[0]['t'] for p in pairs[max(0, n - 15):n + 15])

    levels = {}
    cell_map, before = {}, None
    for n, (o, t) in enumerate(pairs):
        counts['letters'] += 1
        font, size = t['font'], t['size']
        style = {s for s, on in (('b', 'Bold' in font), ('i', 'Italic' in font), ('kbd', 'Mono' in font and near(size, 7, .1)), ('code', 'Mono' in font and not near(size, 7, .1)), ('sup', near(size, 6.4, .1))) if on}
        mine = set(o['style'])
        if not o['marker'] and style != mine: wrong['style'].append((show(n), sorted(style), sorted(mine)))
        big = size > 12 or ('Sans' in font and size > 12)
        if big != bool(o['heading']): wrong['heading'].append(show(n))
        if big: levels.setdefault(o['heading'], set()).add(round(size))
        if (t['link'] or None) != (o['link'] or None): wrong['link'].append((show(n), t['link'], o['link']))
        if (o['cell'] is None) != (t['cell'] is None): wrong['in a table'].append(show(n))
        elif o['cell']:
            key = (t['page'], cell_of(pages, t))
            if cell_map.setdefault(o['cell'], key) != key: wrong['cell'].append(show(n))
        if (o['pre'] is None) != (t['code'] is None): wrong['in code'].append(show(n))
        if o['first'] and not o['marker'] and not big and o['cell'] is None and o['pre'] is None and not o['note'] and not o['quote']:
            x = t['x'] - (2 if 'kbd' in style else 0)
            if not near(x, LEFT + 15 * o['depth'], 1.2): wrong['indent'].append((show(n), round(x - LEFT, 1), o['depth']))
        if o['marker'] and o['t'] != '.' and o['first'] and o['cell'] is None and not o['note'] and not LEFT + 15 * o['depth'] - 25 < t['x'] < LEFT + 15 * o['depth'] - 3: wrong['indent'].append((show(n), 'marker', round(t['x'] - LEFT, 1), o['depth']))
        if before:
            po, pt = before
            same_line = t['page'] == pt['page'] and near(t['y'], pt['y'], 7 if 'sup' in style or near(pt['size'], 6.4, .1) else 1) and t['x'] > pt['x']
            joined = o['block'] == po['block']
            if same_line and joined and not po['marker']:
                gap = t['space'] or t['x'] - pt['x1'] > 4.2 and 'Mono' not in t['font'] + pt['font']
                if bool(gap) != o['space']: wrong['space'].append((show(n), gap, o['space']))
            elif not same_line and joined and not po['marker']:
                if o['pre']:
                    counts['code lines'] += 1
                    if o['line'] == po['line']: wrong['code line'].append(show(n))
                elif t['page'] == pt['page']:
                    counts['wrapped lines'] += 1
                    # The PDF has no space at a line end, so whether one belongs there follows from the words.
                    # Options such as --gen-key are cut before a hyphen.
                    k, word = n - 1, ''
                    while k >= 0 and pairs[k][0]['block'] == o['block']:
                        word = pairs[k][0]['t'] + word
                        if pairs[k][0]['space']: break
                        k -= 1
                    after = ''.join(p[0]['t'] for p in pairs[n:n + 3])
                    if o['space'] and re.fullmatch('--[a-z-]+', word) and re.match('-[a-z]{2}', after) or o['space'] and re.search(r'\w-$', word): wrong['space at a line end'].append(show(n))
                    if not 0 < t['y'] - pt['y'] < 17.5 and not big: wrong['one paragraph'].append((show(n), round(t['y'] - pt['y'], 1)))
                elif o['cell'] is None and pt['x1'] < 545: wrong['one paragraph over pages'].append((show(n), pt['x1']))
            elif not joined and not po['marker'] and not o['marker'] and o['cell'] == po['cell'] and o['depth'] == po['depth'] and t['page'] == pt['page'] and not big and t['y'] - pt['y'] < 17.5: wrong['two paragraphs'].append((show(n), round(t['y'] - pt['y'], 1)))
            elif not joined and not po['marker'] and not o['marker'] and t['page'] != pt['page'] and pt['x1'] > 563.7 and near(t['x'], LEFT + 15 * o['depth']) and o['pre'] is po['pre'] is o['cell'] is None and not big: wrong['two paragraphs over pages'].append(show(n))
            if o['pre'] and po['pre'] and same_line is False and o['pre'] == po['pre'] and t['page'] == pt['page']:
                if round((t['y'] - pt['y']) / 14.51) != o['line'] - po['line']: wrong['empty lines in code'].append(show(n))
        if o['pre']:
            column = lesson.pres[o['pre'] - 1].split('\n')[o['line']]
        before = (o, t)
    levels.pop('h1', None)  # the title, which 101.2 prints smaller than the headings under it
    if any(len(s) > 1 for s in levels.values()) or [min(levels[h]) for h in sorted(levels)] != sorted((min(s) for s in levels.values()), reverse=True): wrong['heading level'].append({k: sorted(v) for k, v in levels.items()})

    # The column of every letter in code is its distance from the left edge.
    rows = collections.defaultdict(list)
    for o, t in pairs:
        if o['pre']: rows[o['pre'], o['line']].append(t)
    for (pre, line), ts in rows.items():
        if any(t['code'] is None for t in ts): continue
        box = pages_by(pages, ts[0]['page'])['code'][ts[0]['code']]
        want = [round((t['x'] - box[0] - 9) / 5.4) for t in ts]
        got = [k for k, c in enumerate(lesson.pres[pre - 1].split('\n')[line]) if c not in SPACES]
        if want != got: wrong['column in code'].append((lesson.pres[pre - 1].split('\n')[line][:50], want[:5], got[:5]))
        counts['code rows'] += 1

    # Every table has as many cells in each row as the PDF, empty ones included; every empty line to write on is there.
    grid, blanks = collections.Counter(), 0
    for p in pages:
        for y in sorted({round(c[1], 1) for c in p['cells']}):
            row = [c for c in p['cells'] if round(c[1], 1) == y]
            filled = lambda c: any(t['cell'] is not None and cell_of(pages, t) == c for t in theirs if t['page'] == p['n'])
            if len(row) == 1 and not filled(row[0]): blanks += 1
            elif not (len(row) == 2 and row[0][1] < 75 and row[0][3] - row[0][1] > 75 and not any(map(filled, row))): grid[len(row)] += 1  # that is the row with LPI's logo
    mine = collections.Counter(n for t in lesson.tables for n in t)
    lesson.blanks += mine.pop(1, 0)  # empty lines right below each other, which the lesson has as one table
    if sum(grid.values()) - heads != sum(mine.values()) or set(grid) != set(mine): wrong['table rows'].append((dict(grid), dict(mine), heads))
    if blanks != lesson.blanks: wrong['lines to write on'].append((blanks, lesson.blanks))
    codes = sum(len(p['code']) for p in pages)
    counts.update({'tables': len(lesson.tables), 'code blocks': len(lesson.pres), 'lines to write on': lesson.blanks, 'code boxes in the PDF, cut by pages': codes})
    want = [data for p in pages for _, data in sorted(p['pictures'], key=lambda x: x[0])]
    got = [Image.open(LEARN.parent / s).convert('RGB').tobytes() for s in lesson.pictures]
    counts['pictures'] += len(got)
    if want != got: wrong['pictures'].append((part, len(want), len(got), [len(x) for x in want], [len(x) for x in got]))
    return wrong


def pages_by(pages, n): return next(p for p in pages if p['n'] == n)
def cell_of(pages, t): return pages_by(pages, t['page'])['cells'][t['cell']]


def main():
    failed, counts, total = False, collections.Counter(), collections.Counter()
    for exam, path in (a.split('=', 1) for a in sys.argv[1:]):
        with pdfplumber.open(path) as pdf: size = len(pdf.pages)
        with concurrent.futures.ProcessPoolExecutor(4) as pool:
            chunks = [(path, range(i, min(i + 25, size))) for i in range(10, size, 25)]
            pages = [p for chunk in pool.map(read_pages, chunks) for p in chunk]
        parts, now, left_out = {}, None, []
        for p in pages:
            big = [c for c in p['chars'] if c['size'] > 13.5 and c['y'] == p['chars'][0]['y']] if p['chars'] else []
            line = ''.join((' ' if c['space'] else '') + c['t'] for c in big)
            if m := re.fullmatch(r'(\d{3}\.\d) Lesson (\d)', line): now = f'{m[1]}-{m[2]}'
            elif m := re.match(r'(\d{3}\.\d) [A-Z]', line): now = m[1]
            elif line.startswith('Topic') or ''.join(c['t'] for c in p['chars']).startswith('Imprint'): now = None
            if now: parts.setdefault(now, []).append(p)
            else: left_out.append(''.join((' ' if c['space'] else '') + c['t'] for c in p['chars'])[:70])
        files = {f.stem for f in (LEARN / exam).glob('*.html')}
        if files != set(parts): failed = True; print('Other lessons than in the PDF:', files ^ set(parts))
        for part, own in parts.items():
            wrong = check(part, own, (LEARN / exam / f'{part}.html').read_text().split('-->\n', 1)[1], counts)
            for kind, found in wrong.items():
                failed = True; total[kind] += len(found)
                print(f'{part}: {kind}: {len(found)}', *found[:4], sep='\n     ')
        print(f'Exam {exam}: {len(parts)} parts compared. Pages after the table of contents that are not in the lessons: {left_out}')
    print(dict(counts))
    if failed: sys.exit(f'Different: {dict(total)}')
    print('Everything agrees.')


if __name__ == '__main__': main()
