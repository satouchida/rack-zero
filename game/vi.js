// A small vi for the drills: modes, counts, motions, operators, search and the common ":" commands.
// tests/vi.test.mjs types the same keys into the real vim and compares the saved files.
(() => {
  const { toRegex, fillIn, ShellError } = window.RackSandbox;

  function create(text) {
    const lines = text.replace(/\n$/, '').split('\n');
    return { lines, r: 0, c: 0, mode: 'normal', keys: [], line: '', reg: { text: '', whole: false }, undo: [], redo: [], last: null, find: null, file: text, quit: false, dirty: false, msg: '', ops: '', visual: null };
  }

  // vim writes a buffer with nothing in it as an empty file.
  const textOf = (v) => (v.lines.length === 1 && !v.lines[0] ? '' : `${v.lines.join('\n')}\n`);
  const save = (v) => ({ lines: [...v.lines], r: v.r, c: v.c });
  const clamp = (v) => {
    v.r = Math.max(0, Math.min(v.r, v.lines.length - 1));
    v.c = Math.max(0, Math.min(v.c, v.lines[v.r].length - (v.mode === 'insert' ? 0 : 1)));
  };
  const kind = (ch) => (ch === undefined ? 'end' : /\s/.test(ch) ? 'space' : /\w/.test(ch) ? 'word' : 'mark');

  // ---- Motions: each returns the target, and how an operator should treat it ------

  function wordOn(v, p, { end, back }) {
    let { r, c } = p;
    const at = (row, col) => kind(v.lines[row][col]);
    const step = (d) => {
      c += d;
      if (c < 0) { if (r === 0) { c = 0; return false; } r--; c = Math.max(v.lines[r].length - 1, 0); return 'line'; }
      if (c >= v.lines[r].length) { if (r === v.lines.length - 1) { c = Math.max(v.lines[r].length - 1, 0); return false; } r++; c = 0; return 'line'; }
      return true;
    };
    const blank = () => at(r, c) === 'space' || (end && v.lines[r] === '');
    if (!end && !back) {
      const k = at(r, c);
      let moved = true;
      while (k !== 'space' && at(r, c) === k && moved) { moved = step(1); if (moved === 'line') break; }
      if (!moved) return { r, c: v.lines[r].length };
      while (at(r, c) === 'space') if (!step(1)) return { r, c: v.lines[r].length };
      return { r, c };
    }
    const d = back ? -1 : 1;
    if (!step(d)) return { r, c };
    while (blank()) if (!step(d)) return { r, c };
    const k = at(r, c);
    while (v.lines[r][c + d] !== undefined && at(r, c + d) === k) c += d;
    return { r, c };
  }

  function search(v, { src, back }, p) {
    const re = toRegex(src, { flags: 'g' });
    const n = v.lines.length;
    for (let i = 0; i <= n; i++) {
      const r = (((p.r + (back ? -i : i)) % n) + n) % n;
      let hits = [...v.lines[r].matchAll(re)].map((m) => m.index);
      if (i === 0) hits = hits.filter((c) => (back ? c < p.c : c > p.c));
      if (hits.length) return { r, c: back ? hits.at(-1) : hits[0] };
    }
    v.msg = `E486: Pattern not found: ${src}`;
    return null;
  }

  function motion(v, m, count, op) {
    const n = count || 1;
    let p = { r: v.r, c: v.c };
    const line = v.lines[v.r];
    const last = v.lines.length - 1;
    const first = (r) => Math.max(v.lines[r].search(/\S/), 0);
    const row = (r) => (r < 0 || r > last ? null : { r, c: v.c, whole: true });
    if (m === 'h' || m === 'Backspace') return v.c ? { r: v.r, c: Math.max(0, v.c - n) } : null;
    if (m === 'l' || m === ' ') return { r: v.r, c: Math.min(v.c + n, op ? line.length : Math.max(line.length - 1, 0)) };
    if (m === 'j') return row(op ? v.r + n : Math.min(v.r + n, last));
    if (m === 'k') return row(op ? v.r - n : Math.max(v.r - n, 0));
    if (m === '+' || m === 'Enter') return v.r + n > last ? null : { r: v.r + n, c: first(v.r + n), whole: true };
    if (m === '-') return v.r - n < 0 ? null : { r: v.r - n, c: first(v.r - n), whole: true };
    if (m === '0') return { r: v.r, c: 0 };
    if (m === '^') return { r: v.r, c: first(v.r) };
    if (m === '$') { const r = Math.min(v.r + n - 1, last); return { r, c: Math.max(v.lines[r].length - 1, 0), incl: true, end: true }; }
    if (m === 'G' || m === 'gg') { const r = Math.min(count ? count - 1 : m === 'G' ? last : 0, last); return { r, c: first(r), whole: true }; }
    if (/^[ft]/.test(m)) {
      let c = v.c;
      for (let i = 0; i < n; i++) { c = line.indexOf(m[1], c + 1); if (c < 0) return null; }
      return { r: v.r, c: m[0] === 't' ? c - 1 : c, incl: true };
    }
    if (/^[FT]/.test(m)) {
      let c = v.c;
      for (let i = 0; i < n; i++) { c = c ? line.lastIndexOf(m[1], c - 1) : -1; if (c < 0) return null; }
      return { r: v.r, c: m[0] === 'T' ? c + 1 : c };
    }
    if ('wbe'.includes(m)) {
      for (let i = 0; i < n; i++) {
        const next = wordOn(v, p, { end: m === 'e', back: m === 'b' });
        // An operator with w stops at the end of the line for its last word.
        if (m === 'w' && op && i === n - 1 && next.r > p.r) { p = { r: p.r, c: v.lines[p.r].length }; break; }
        p = next;
      }
      return { ...p, incl: m === 'e' };
    }
    if (m === 'n' || m === 'N') {
      if (!v.find) { v.msg = 'E35: No previous regular expression'; return null; }
      for (let i = 0; i < n && p; i++) p = search(v, { ...v.find, back: v.find.back !== (m === 'N') }, p);
      return p;
    }
    return null;
  }

  // ---- Edits ----------------------------------------------------------------------

  function cut(v, a, b, whole, keep) {
    if (whole) {
      const [x, y] = [Math.min(a.r, b.r), Math.max(a.r, b.r)];
      v.reg = { text: v.lines.slice(x, y + 1).join('\n'), whole: true };
      if (keep) return { r: x };
      v.lines.splice(x, y - x + 1);
      return { r: x };
    }
    if (b.r < a.r || (b.r === a.r && b.c < a.c)) [a, b] = [b, a];
    if (a.r === b.r) v.reg = { text: v.lines[a.r].slice(a.c, b.c), whole: false };
    else v.reg = { text: [v.lines[a.r].slice(a.c), ...v.lines.slice(a.r + 1, b.r), v.lines[b.r].slice(0, b.c)].join('\n'), whole: false };
    if (!keep) v.lines.splice(a.r, b.r - a.r + 1, v.lines[a.r].slice(0, a.c) + v.lines[b.r].slice(b.c));
    return a;
  }

  function insertAt(v, r, c) { v.mode = 'insert'; v.r = r; v.c = c; }

  function operate(v, op, a, b, whole) {
    if (op === '>' || op === '<') {
      const [x, y] = [Math.min(a.r, b.r), Math.max(a.r, b.r)];
      for (let r = x; r <= y; r++) v.lines[r] = op === '>' ? (v.lines[r] ? `\t${v.lines[r]}` : '') : v.lines[r].replace(/^(\t| {1,8})/, '');
      v.r = x;
      v.c = Math.max(v.lines[x].search(/\S/), 0);
      return;
    }
    const at = cut(v, a, b, whole, op === 'y');
    if (op === 'y') { v.r = at.r; if (!whole) v.c = at.c; return; }
    if (op === 'c') {
      if (whole) v.lines.splice(at.r, 0, '');
      insertAt(v, at.r, whole ? 0 : at.c);
      return;
    }
    if (!v.lines.length) v.lines.push('');
    v.r = Math.min(at.r, v.lines.length - 1);
    v.c = whole ? Math.max(v.lines[v.r].search(/\S/), 0) : at.c;
  }

  function put(v, before, n) {
    const { text, whole } = v.reg;
    if (!text && !whole) return;
    if (whole) {
      const at = before ? v.r : v.r + 1;
      v.lines.splice(at, 0, ...Array.from({ length: n }, () => text.split('\n')).flat());
      v.r = at;
      v.c = Math.max(v.lines[at].search(/\S/), 0);
      return;
    }
    const l = v.lines[v.r];
    const c = before || !l ? v.c : v.c + 1;
    const add = (l.slice(0, c) + text.repeat(n) + l.slice(c)).split('\n');
    v.lines.splice(v.r, 1, ...add);
    v.c = add.length > 1 ? c : c + text.length * n - 1;
  }

  // One whole normal-mode command, or null while it could still grow. "bad" when it cannot mean anything.
  const FULL = /^([1-9]\d*)?(?:([dcy<>])([1-9]\d*)?)?(gg|[fFtT][\s\S]|r[\s\S]|ZZ|ZQ|[\s\S]|Enter|Backspace|Ctrl-r|Esc)$/;
  function parse(keys, visual) {
    const s = keys.join('');
    if (/^[1-9]\d*$/.test(s)) return null;
    if (!visual && /^\d*[dcy<>](?:[1-9]\d*)?$/.test(s)) return null;
    if (/^\d*(?:[dcy<>]\d*)?[gfFtTrZ]$/.test(s)) return null;
    const m = s.match(FULL);
    return m ? { n1: Number(m[1]) || 0, op: m[2], n2: Number(m[3]) || 0, key: m[4] } : 'bad';
  }

  function normal(v, { n1, op, n2, key }) {
    const count = n1 || n2 ? (n1 || 1) * (n2 || 1) : 0;
    const n = count || 1;
    const line = v.lines[v.r];
    if (op) {
      if (key === op) {
        if (v.r + n > v.lines.length && op !== 'c' && n > 1 && v.r === v.lines.length - 1) return;
        operate(v, op, { r: v.r, c: 0 }, { r: Math.min(v.r + n - 1, v.lines.length - 1), c: 0 }, true);
        return;
      }
      let k = key;
      if (op === 'c' && key === 'w' && kind(line[v.c]) !== 'space') {
        // cw changes to the end of the word, not up to the next one.
        k = 'e';
        if (!line) { insertAt(v, v.r, 0); return; }
        const next = kind(line[v.c + 1]);
        if (n === 1 && next !== kind(line[v.c])) { operate(v, op, { r: v.r, c: v.c }, { r: v.r, c: v.c + 1 }, false); return; }
      }
      const to = motion(v, k, count, true);
      if (!to) return;
      let from = { r: v.r, c: v.c };
      let end = { r: to.r, c: to.c };
      if (to.incl && (to.r > from.r || to.c >= from.c)) end.c = Math.min(end.c + 1, v.lines[to.r].length);
      if (/^[FT]/.test(k)) [from, end] = [end, from];
      operate(v, op, from, end, Boolean(to.whole));
      return;
    }
    const to = motion(v, key, count, false);
    if (to) { v.r = to.r; v.c = to.c; clamp(v); return; }
    const edit = {
      i: () => insertAt(v, v.r, v.c), a: () => insertAt(v, v.r, line ? v.c + 1 : 0),
      I: () => insertAt(v, v.r, Math.max(line.search(/\S/), 0)), A: () => insertAt(v, v.r, line.length),
      o: () => { v.lines.splice(v.r + 1, 0, ''); insertAt(v, v.r + 1, 0); }, O: () => { v.lines.splice(v.r, 0, ''); insertAt(v, v.r, 0); },
      x: () => { if (line) operate(v, 'd', { r: v.r, c: v.c }, { r: v.r, c: Math.min(v.c + n, line.length) }, false); },
      X: () => { if (v.c) operate(v, 'd', { r: v.r, c: Math.max(v.c - n, 0) }, { r: v.r, c: v.c }, false); },
      D: () => operate(v, 'd', { r: v.r, c: v.c }, { r: v.r, c: line.length }, false),
      C: () => operate(v, 'c', { r: v.r, c: v.c }, { r: v.r, c: line.length }, false),
      Y: () => operate(v, 'y', { r: v.r }, { r: Math.min(v.r + n - 1, v.lines.length - 1) }, true),
      s: () => operate(v, 'c', { r: v.r, c: v.c }, { r: v.r, c: Math.min(v.c + n, line.length) }, false),
      S: () => operate(v, 'c', { r: v.r }, { r: Math.min(v.r + n - 1, v.lines.length - 1) }, true),
      p: () => put(v, false, n), P: () => put(v, true, n),
      J: () => {
        for (let i = 0; i < Math.max(n - 1, 1) && v.r < v.lines.length - 1; i++) {
          const [a, b] = [v.lines[v.r], v.lines[v.r + 1].trimStart()];
          v.c = a.length;
          v.lines.splice(v.r, 2, a + (b && a && !/\s$/.test(a) ? ' ' : '') + b);
        }
      },
      '~': () => { const e = Math.min(v.c + n, line.length); v.lines[v.r] = line.slice(0, v.c) + [...line.slice(v.c, e)].map((ch) => (ch === ch.toLowerCase() ? ch.toUpperCase() : ch.toLowerCase())).join('') + line.slice(e); v.c = e; },
      u: () => travel(v, v.undo, v.redo, n), 'Ctrl-r': () => travel(v, v.redo, v.undo, n),
      ZZ: () => write(v, true), ZQ: () => { v.quit = true; },
      v: () => { v.mode = 'visual'; v.visual = { r: v.r, c: v.c, whole: false }; }, V: () => { v.mode = 'visual'; v.visual = { r: v.r, c: v.c, whole: true }; },
      ':': () => { v.mode = 'command'; v.line = ':'; }, '/': () => { v.mode = 'command'; v.line = '/'; }, '?': () => { v.mode = 'command'; v.line = '?'; },
    }[key];
    if (edit) edit();
    else if (key[0] === 'r' && key.length === 2 && v.c + n <= line.length) { v.lines[v.r] = line.slice(0, v.c) + key[1].repeat(n) + line.slice(v.c + n); v.c += n - 1; }
  }

  function travel(v, from, to, n) {
    for (let i = 0; i < n; i++) {
      const s = from.pop();
      if (!s) { v.msg = from === v.undo ? 'Already at oldest change' : 'Already at newest change'; return; }
      to.push(save(v));
      Object.assign(v, { lines: s.lines, r: s.r, c: s.c });
    }
  }

  function write(v, quit) { v.file = textOf(v); v.msg = 'written'; if (quit) v.quit = true; }

  // ---- ":" commands ---------------------------------------------------------------

  function command(v, text) {
    if (text[0] !== ':') {
      const back = text[0] === '?';
      const src = text.slice(1) || v.find?.src;
      if (!src) return;
      v.find = { src, back };
      const p = search(v, v.find, v);
      if (p) { v.r = p.r; v.c = p.c; }
      return;
    }
    const last = v.lines.length;
    const one = '(\\d+|\\.|\\$|(?=[+-]\\d))((?:[+-]\\d+)?)';
    const m = text.slice(1).trim().match(new RegExp(`^(?:(%)|${one}(?:,${one})?)?\\s*(.*)$`));
    const num = (s, off) => (s === undefined ? null : (s === '.' || s === '' ? v.r + 1 : s === '$' ? last : Number(s)) + Number(off || 0));
    const from = m[1] ? 1 : num(m[2], m[3]);
    const to = m[1] ? last : num(m[4], m[5]) ?? from;
    const rest = m[6];
    if (from !== null && (from > to || to > last)) { v.msg = 'E16: Invalid range'; return; }
    if (!rest) { if (from !== null) { v.r = to - 1; v.c = Math.max(v.lines[v.r].search(/\S/), 0); } return; }
    if (/^(w|write)!?$/.test(rest) && from === null) { write(v); return; }
    if (/^(wq|x|wq!|x!|xit|exit)$/.test(rest)) { write(v, true); return; }
    if (/^q(uit)?$/.test(rest)) { if (textOf(v) !== v.file) v.msg = 'E37: No write since last change (add ! to override)'; else v.quit = true; return; }
    if (/^q(uit)?!$/.test(rest)) { v.quit = true; return; }
    if (rest === 'e!') { v.lines = v.file.replace(/\n$/, '').split('\n'); clamp(v); return; }
    if (/^(d|delete)$/.test(rest)) { operate(v, 'd', { r: (from ?? v.r + 1) - 1 }, { r: (to ?? v.r + 1) - 1 }, true); return; }
    const cp = rest.match(/^(m|t|co|copy|move)\s*(\d+|\$|\.)$/);
    if (cp) {
      const [a, b] = [(from ?? v.r + 1) - 1, (to ?? v.r + 1) - 1];
      const dest = num(cp[2]);
      const part = v.lines.slice(a, b + 1);
      v.lines.splice(dest, 0, ...part);
      if (cp[1][0] === 'm') v.lines.splice(dest <= a ? a + part.length : a, part.length);
      v.r = cp[1][0] === 'm' && dest > a ? dest - 1 : dest + part.length - 1;
      return;
    }
    if (/^set\s+(nu|number|nonu|nonumber)$/.test(rest)) { v.numbers = !/no/.test(rest); return; }
    if (/^(set|noh|syntax)\b/.test(rest)) return;
    const s = rest.match(/^s(?:ubstitute)?([^\w\s])((?:\\.|(?!\1).)*)(?:\1((?:\\.|(?!\1).)*)(?:\1([gi]*))?)?$/);
    if (s) {
      const un = (t) => (s[1] === '/' ? (t || '').replaceAll('\\/', '/') : t || '');
      const re = toRegex(un(s[2]), { flags: `${(s[4] || '').includes('g') ? 'g' : ''}${(s[4] || '').includes('i') ? 'i' : ''}` });
      let hit = false;
      for (let r = (from ?? v.r + 1) - 1; r <= (to ?? v.r + 1) - 1; r++) {
        if (!re.test(v.lines[r])) { re.lastIndex = 0; continue; }
        re.lastIndex = 0;
        hit = true;
        v.lines[r] = v.lines[r].replace(re, (...g) => fillIn(un(s[3]), g.slice(0, g.findIndex((x) => typeof x === 'number'))));
        v.r = r;
        v.c = 0;
      }
      if (!hit) v.msg = `E486: Pattern not found: ${s[2]}`;
      return;
    }
    v.msg = `E492: Not an editor command: ${rest}`;
  }

  // ---- Keys -----------------------------------------------------------------------

  function typed(v, k) {
    const l = v.lines[v.r];
    if (k === 'Enter') { v.lines.splice(v.r, 1, l.slice(0, v.c), l.slice(v.c)); v.r++; v.c = 0; } else if (k === 'Backspace') {
      if (v.c) { v.lines[v.r] = l.slice(0, v.c - 1) + l.slice(v.c); v.c--; } else if (v.r) { v.c = v.lines[v.r - 1].length; v.lines.splice(v.r - 1, 2, v.lines[v.r - 1] + l); v.r--; }
    } else if (k.length === 1) { v.lines[v.r] = l.slice(0, v.c) + k + l.slice(v.c); v.c++; }
  }

  function finish(v, before) {
    if (v.lines.join('\n') !== before.lines.join('\n')) {
      v.undo.push(before);
      v.redo = [];
    }
    v.before = null;
  }

  function press(v, k) {
    if (v.quit) return v;
    v.msg = '';
    try {
      if (v.mode === 'insert') {
        v.keys.push(k);
        if (k === 'Esc') {
          const [n] = v.keys.join('').match(/^\d+(?=[iaIA])/) || [1];
          const body = v.typedKeys;
          for (let i = 1; i < Number(n); i++) body.forEach((x) => typed(v, x));
          v.mode = 'normal';
          v.c = Math.max(v.c - 1, 0);
          v.last = v.keys;
          v.keys = [];
          finish(v, v.before);
        } else { v.typedKeys.push(k); typed(v, k); }
      } else if (v.mode === 'command') {
        if (k === 'Esc') v.mode = 'normal';
        else if (k === 'Backspace') { v.line = v.line.slice(0, -1); if (!v.line) v.mode = 'normal'; } else if (k === 'Enter') {
          const before = save(v);
          v.mode = 'normal';
          const { line } = v;
          v.line = '';
          command(v, line);
          clamp(v);
          finish(v, before);
        } else if (k.length === 1) v.line += k;
      } else if (k === 'Esc') { v.keys = []; v.mode = 'normal'; v.visual = null; } else {
        v.keys.push(k);
        const cmd = parse(v.keys, v.mode === 'visual');
        if (!cmd) return v;
        const { keys } = v;
        if (cmd === 'bad') { v.keys = []; return v; }
        if (v.mode === 'normal' && cmd.key === '.' && !cmd.op) {
          v.keys = [];
          if (v.last) { const own = v.last.join('').match(/^\d*/)[0].length; const again = cmd.n1 ? [...String(cmd.n1), ...v.last.slice(own)] : v.last; again.forEach((x) => press(v, x)); v.last = again; }
          return v;
        }
        const before = save(v);
        v.before = before;
        v.typedKeys = [];
        if (v.mode === 'visual' && /^[dxcsy<>JVv]$/.test(cmd.key)) {
          const a = v.visual;
          const op = { x: 'd', s: 'c' }[cmd.key] || cmd.key;
          v.mode = 'normal';
          v.visual = null;
          if (/[vV]/.test(op)) { v.keys = []; return v; }
          const [p, q] = a.r < v.r || (a.r === v.r && a.c <= v.c) ? [a, { r: v.r, c: v.c }] : [{ r: v.r, c: v.c }, a];
          if (op === 'J') { v.r = p.r; normal(v, { n1: q.r - p.r + 1, key: 'J' }); } else operate(v, op, { r: p.r, c: p.c }, { r: q.r, c: Math.min(q.c + 1, v.lines[q.r].length) }, a.whole);
        } else normal(v, cmd);
        if (v.mode === 'insert') return v;
        v.keys = [];
        clamp(v);
        if (/^(u|Ctrl-r)$/.test(cmd.key) && !cmd.op) { v.before = null; return v; }
        if (v.lines.join('\n') !== before.lines.join('\n')) v.last = keys;
        finish(v, before);
      }
    } catch (e) {
      if (!(e instanceof ShellError)) throw e;
      v.msg = e.message;
    }
    return v;
  }

  // "dd<Esc>:wq<Enter>" as single keys.
  const keysOf = (text) => (text.match(/<(?:Esc|Enter|Backspace|Ctrl-r)>|[\s\S]/g) || []).map((k) => (k.length > 1 ? k.slice(1, -1) : k));
  const type = (v, text) => keysOf(text).reduce(press, v);

  window.RackVi = { create, press, type, keysOf, textOf };
})();
