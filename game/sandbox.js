// A small shell on an in-memory file system, for the drills. It really runs what is typed, so any valid route counts.
// tests/sandbox.test.mjs compares it with the real bash, coreutils, grep and sed.
// The shift terminal (shell-parser.js) uses it too. It sets st.host, whose run() answers admin commands, and puts the blade's files in st.fs.
(() => {
  const MAX_STEPS = 5000;
  const POSIX = { alpha: 'A-Za-z', digit: '0-9', alnum: 'A-Za-z0-9', upper: 'A-Z', lower: 'a-z', space: '\\s', blank: ' \\t', punct: '!-\\/:-@\\[-`{-~', xdigit: '0-9A-Fa-f' };

  class ShellError extends Error { constructor(message, code = 1) { super(message); this.code = code; } }
  class Flow { constructor(kind, value) { this.kind = kind; this.value = value; } }

  // ---- Files ------------------------------------------------------------------

  const node = (t, mode, extra = {}) => ({ t, mode, own: 'lab', grp: 'lab', c: '', ...extra });

  function abs(st, path) {
    const parts = [];
    for (const p of (path.startsWith('/') ? path : `${st.cwd}/${path}`).split('/')) {
      if (p === '..') parts.pop();
      else if (p && p !== '.') parts.push(p);
    }
    return `/${parts.join('/')}`;
  }
  const parent = (p) => p.replace(/\/[^/]+$/, '') || '/';
  const base = (p) => p.replace(/\/+$/, '').split('/').pop() || '/';
  const isDir = (st, p) => get(st, p)?.t === 'd';

  // Follows symbolic links, in the last part and in the directories before it.
  function real(st, path, depth = 0) {
    if (depth > 10) return path;
    let cur = '';
    const parts = path.split('/').filter(Boolean);
    for (let i = 0; i < parts.length; i++) {
      const next = `${cur}/${parts[i]}`;
      const n = st.fs.get(next);
      if (n?.t === 'l') {
        const target = n.c.startsWith('/') ? n.c : `${cur || ''}/${n.c}`;
        return real(st, abs({ cwd: '/' }, [target, ...parts.slice(i + 1)].join('/')), depth + 1);
      }
      cur = next;
    }
    return cur || '/';
  }
  const get = (st, path) => st.fs.get(real(st, path));

  const children = (st, dir) => {
    const pre = dir === '/' ? '/' : `${dir}/`;
    return [...st.fs.keys()].filter((p) => p !== '/' && p.startsWith(pre) && !p.slice(pre.length).includes('/')).sort();
  };
  const tree = (st, dir) => [dir, ...(st.fs.get(dir)?.t === 'd' ? children(st, dir).flatMap((c) => tree(st, c)) : [])];

  function readFile(st, name, cmd) {
    const n = get(st, abs(st, name));
    if (!n) throw new ShellError(`${cmd}: ${name}: No such file or directory`);
    if (n.t === 'd') throw new ShellError(`${cmd}: ${name}: Is a directory`);
    return n.c;
  }

  function writeFile(st, name, text, append, cmd = 'bash') {
    if (name === '/dev/null') return;
    const path = real(st, abs(st, name));
    const n = st.fs.get(path);
    if (n?.t === 'd') throw new ShellError(`${cmd}: ${name}: Is a directory`);
    if (!isDir(st, parent(path))) throw new ShellError(`${cmd}: ${name}: No such file or directory`);
    if (n) n.c = append ? n.c + text : text;
    else st.fs.set(path, node('f', 0o666 & ~st.umask, { c: text }));
  }

  // files: { 'notes.txt': 'text', 'dir/': '', 'link': { link: 'target' }, 'x.sh': { text, mode, own, grp } }
  function create({ files = {}, cwd = '/home/lab', env = {}, umask = 0o022 } = {}) {
    const st = {
      fs: new Map([['/', node('d', 0o755)]]), cwd, umask, status: 0, steps: 0, depth: 0, args: ['bash'],
      vars: { HOME: '/home/lab', USER: 'lab', PATH: '/usr/local/bin:/usr/bin:/bin', PWD: cwd, SHELL: '/bin/bash', ...env },
      exported: new Set(['HOME', 'USER', 'PATH', 'PWD', 'SHELL', ...Object.keys(env)]), aliases: {}, funcs: {},
    };
    const dir = (p) => { if (!st.fs.has(p)) { dir(parent(p)); st.fs.set(p, node('d', 0o755)); } };
    dir(cwd);
    for (const p of ['/bin', '/usr/bin', '/tmp', '/dev']) dir(p);
    for (const [name, v] of Object.entries(files)) {
      const path = abs(st, name);
      const spec = typeof v === 'string' ? { text: v } : v;
      dir(parent(path));
      if (name.endsWith('/')) { dir(path); Object.assign(st.fs.get(path), pick(spec)); } else {
        st.fs.set(path, spec.link !== undefined ? node('l', 0o777, { c: spec.link }) : node('f', 0o644, { c: spec.text ?? '', ...pick(spec) }));
      }
    }
    return st;
  }
  const pick = ({ mode, own, grp, size }) => Object.fromEntries(Object.entries({ mode, own, grp, size }).filter(([, v]) => v !== undefined));

  // The state a drill compares: every file with its type, text, mode, owner and which names share one inode.
  function snapshot(st) {
    const names = new Map();
    for (const [p, n] of st.fs) names.set(n, [...(names.get(n) || []), p]);
    return new Map([...st.fs].map(([p, n]) => [p, JSON.stringify([n.t, n.c, n.mode, n.own, n.grp, names.get(n).slice().sort()])]));
  }

  // ---- Regular expressions ------------------------------------------------------

  // Turns a POSIX basic or extended expression, with the GNU additions, into a JavaScript one.
  function toRegex(src, { ere = false, flags = '', fixed = false } = {}) {
    if (fixed) return new RegExp(src.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&'), flags);
    let out = '';
    let start = true;
    for (let i = 0; i < src.length; i++) {
      const c = src[i];
      const was = start;
      start = false;
      if (c === '[') {
        let j = i + 1;
        let set = '[';
        if (src[j] === '^') { set += '^'; j++; }
        let first = true;
        for (; j < src.length && (src[j] !== ']' || first); j++, first = false) {
          const cls = src.slice(j).match(/^\[:(\w+):\]/);
          if (cls) {
            if (!POSIX[cls[1]]) throw new ShellError('invalid character class');
            set += POSIX[cls[1]];
            j += cls[0].length - 1;
          } else set += /[\\\][]/.test(src[j]) ? `\\${src[j]}` : src[j];
        }
        if (j >= src.length) throw new ShellError('Unmatched [, [^, [:, [., or [=');
        out += `${set}]`;
        i = j;
      } else if (c === '\\') {
        const d = src[++i];
        if (d === undefined) throw new ShellError('Trailing backslash');
        if (!ere && '(){}|+?'.includes(d)) { out += d; start = d === '(' || d === '|'; } else if (d === '<') out += '\\b(?=\\w)';
        else if (d === '>') out += '\\b(?<=\\w)';
        else if (/[1-9bBwWsS]/.test(d)) out += `\\${d}`;
        else out += /[a-zA-Z]/.test(d) ? d : `\\${d}`;
      } else if (!ere && '(){}|+?'.includes(c)) out += `\\${c}`;
      else if (c === '*' && was) out += '\\*';
      else if (!ere && c === '^' && !was) out += '\\^';
      else if (!ere && c === '$' && i < src.length - 1 && !/^\\[)|]/.test(src.slice(i + 1))) out += '\\$';
      else {
        out += c === '/' ? '\\/' : c;
        start = c === '^' || (ere && (c === '(' || c === '|'));
      }
    }
    try {
      return new RegExp(out, flags);
    } catch {
      throw new ShellError('Invalid regular expression');
    }
  }

  function globRegex(glob) {
    let out = '^';
    for (let i = 0; i < glob.length; i++) {
      const c = glob[i];
      const end = c === '[' ? glob.indexOf(']', i + 2) : -1;
      if (c === '*') out += '[^/]*';
      else if (c === '?') out += '[^/]';
      else if (end > 0) {
        out += `[${glob.slice(i + 1, end).replace(/^!/, '^').replace(/\[:(\w+):/, (m, k) => POSIX[k] || m).replace(/\\/g, '\\\\')}]`;
        i = glob[end + 1] === ']' && glob.slice(i, end).includes('[:') ? end + 1 : end;
      } else if (c === '\\') out += `\\${glob[++i] ?? '\\'}`;
      else out += c.replace(/[.+^${}()|[\]\\]/g, '\\$&');
    }
    return new RegExp(`${out}$`);
  }

  // ---- Parsing ------------------------------------------------------------------

  const OPS = ['&&', '||', ';;', '&>>', '&>', '2>&1', '1>&2', '>&2', '2>>', '2>', '1>>', '1>', '<<<', '>>', '<<', '>', '<', '|&', '|', ';', '&', '(', ')', '\n'];

  // A word is a list of pieces { s, q }: q is '' (bare), "'" (literal) or '"' (expands, does not split).
  function tokenize(src) {
    const toks = [];
    let i = 0;
    let word = null;
    const piece = (s, q) => { word ||= []; word.push({ s, q }); };
    const flush = () => { if (word) toks.push({ word }); word = null; };
    const until = (open, close) => {
      let depth = 1;
      const from = i;
      for (; i < src.length; i++) {
        if (src[i] === '\\') i++;
        else if (src[i] === "'" && close === ')') { i = src.indexOf("'", i + 1); if (i < 0) break; } else if (open && src[i] === open) depth++;
        else if (src[i] === close && --depth === 0) return src.slice(from, i++);
      }
      throw new ShellError(`bash: unexpected EOF while looking for matching \`${close}'`);
    };
    const dollar = (q) => {
      if (src.startsWith('$((', i)) {
        const end = src.indexOf('))', i);
        if (end < 0) throw new ShellError("bash: unexpected EOF while looking for matching `)'");
        piece({ math: src.slice(i + 3, end) }, q);
        i = end + 2;
      } else if (src.startsWith('$(', i)) { i += 2; piece({ sub: until('(', ')') }, q); } else if (src.startsWith('${', i)) { i += 2; piece({ param: until('{', '}') }, q); } else {
        const m = src.slice(i + 1).match(/^(\w+|[?#@*$!])/);
        const name = m && (/^\d/.test(m[0]) ? m[0][0] : m[0]);
        if (!name) { piece('$', q || "'"); i++; } else { piece({ param: name }, q); i += 1 + name.length; }
      }
    };
    while (i < src.length) {
      const c = src[i];
      const op = !word || !/^[12]/.test(src.slice(i)) ? OPS.find((o) => src.startsWith(o, i)) : null;
      if (c === '\\') {
        if (src[i + 1] !== '\n') piece(src[i + 1] ?? '\\', "'");
        i += 2;
      } else if (c === "'") {
        const end = src.indexOf("'", i + 1);
        if (end < 0) throw new ShellError("bash: unexpected EOF while looking for matching `''");
        piece(src.slice(i + 1, end), "'");
        i = end + 1;
      } else if (c === '"') {
        piece('', '"');
        for (i++; src[i] !== '"';) {
          if (i >= src.length) throw new ShellError('bash: unexpected EOF while looking for matching `"\'');
          if (src[i] === '\\' && '$`"\\\n'.includes(src[i + 1])) { if (src[i + 1] !== '\n') piece(src[i + 1], '"'); i += 2; } else if (src[i] === '$') dollar('"');
          else if (src[i] === '`') { i++; piece({ sub: until('', '`') }, '"'); } else piece(src[i++], '"');
        }
        i++;
      } else if (c === '$') dollar('');
      else if (c === '`') { i++; piece({ sub: until('', '`') }, ''); } else if (c === ' ' || c === '\t') { flush(); i++; } else if (c === '#' && !word) {
        while (i < src.length && src[i] !== '\n') i++;
      } else if (op) { flush(); toks.push({ op }); i += op.length; } else { piece(c, ''); i++; }
    }
    flush();
    return toks;
  }

  const bare = (tok) => (tok?.word?.every((p) => p.q === '' && typeof p.s === 'string') ? tok.word.map((p) => p.s).join('') : null);
  const KEYWORDS = new Set(['if', 'then', 'elif', 'else', 'fi', 'for', 'while', 'until', 'do', 'done', 'case', 'esac', '{', '}', 'function', '!']);

  function parse(src) {
    const toks = tokenize(src);
    let i = 0;
    const kw = () => { const w = bare(toks[i]); return KEYWORDS.has(w) ? w : null; };
    const bad = () => { throw new ShellError(`bash: syntax error near unexpected token \`${toks[i] ? toks[i].op?.replace('\n', 'newline') ?? bare(toks[i]) : 'newline'}'`); };
    const want = (w) => { if (kw() !== w) bad(); i++; };
    const lines = () => { while (toks[i]?.op === '\n' || toks[i]?.op === ';') i++; };

    function list(...ends) {
      const items = [];
      let join = ';';
      lines();
      while (i < toks.length && !ends.includes(kw()) && !(toks[i].op === ')' || toks[i].op === ';;')) {
        items.push({ join, cmd: pipeline() });
        const op = toks[i]?.op;
        if (op === '&&' || op === '||') { join = op; i++; while (toks[i]?.op === '\n') i++; if (!toks[i]) bad(); } else {
          join = ';';
          if ([';', '\n', '&'].includes(op)) { i++; lines(); } else if (toks[i] && op !== ')' && op !== ';;') bad();
        }
      }
      return { type: 'list', items };
    }
    function pipeline() {
      const not = kw() === '!' && Boolean(++i);
      const cmds = [command()];
      while (toks[i]?.op === '|' || toks[i]?.op === '|&') {
        if (toks[i++].op === '|&') cmds.at(-1).redirs.push({ op: '2>&1' });
        while (toks[i]?.op === '\n') i++;
        cmds.push(command());
      }
      return { type: 'pipe', cmds, not };
    }
    function redirs(into) {
      while (toks[i]?.op && /[<>]/.test(toks[i].op)) {
        const { op } = toks[i++];
        if (op === '<<') throw new ShellError('This lab does not support here-documents.');
        into.push(/&[12]$/.test(op) ? { op } : { op, word: toks[i]?.word || bad() });
        if (!/&[12]$/.test(op)) i++;
      }
    }
    const withRedirs = (cmd) => { cmd.redirs = []; redirs(cmd.redirs); return cmd; };
    const block = (...ends) => { const l = list(...ends); if (!l.items.length) bad(); return l; };

    function command() {
      const k = kw();
      if (toks[i]?.op === '(') { i++; const body = list(); if (toks[i]?.op !== ')') bad(); i++; return withRedirs({ type: 'sub', body }); }
      if (k === '{') { i++; const body = block('}'); want('}'); return withRedirs(body); }
      if (k === 'if') {
        const arms = [];
        let other = null;
        do { i++; const test = block('then'); want('then'); arms.push({ test, body: block('elif', 'else', 'fi') }); } while (kw() === 'elif');
        if (kw() === 'else') { i++; other = block('fi'); }
        want('fi');
        return withRedirs({ type: 'if', arms, other });
      }
      if (k === 'while' || k === 'until') { i++; const test = block('do'); want('do'); const body = block('done'); want('done'); return withRedirs({ type: 'while', not: k === 'until', test, body }); }
      if (k === 'for') {
        i++;
        const name = bare(toks[i++]);
        const words = [];
        let all = true;
        if (!/^[A-Za-z_]\w*$/.test(name ?? '')) bad();
        if (bare(toks[i]) === 'in') { all = false; i++; while (toks[i]?.word) words.push(toks[i++].word); }
        lines();
        want('do');
        const body = block('done');
        want('done');
        return withRedirs({ type: 'for', name, words, all, body });
      }
      if (k === 'case') {
        i++;
        const word = toks[i++]?.word || bad();
        if (bare(toks[i++]) !== 'in') { i--; bad(); }
        const arms = [];
        lines();
        while (kw() !== 'esac') {
          if (toks[i]?.op === '(') i++;
          const pats = [toks[i++]?.word || bad()];
          while (toks[i]?.op === '|') { i++; pats.push(toks[i++]?.word || bad()); }
          if (toks[i]?.op !== ')') bad();
          i++;
          arms.push({ pats, body: list('esac') });
          if (toks[i]?.op === ';;') i++;
          lines();
          if (!toks[i]) bad();
        }
        want('esac');
        return withRedirs({ type: 'case', word, arms });
      }
      if (k === 'function' || (bare(toks[i]) && toks[i + 1]?.op === '(' && toks[i + 2]?.op === ')')) {
        if (k === 'function') i++;
        const name = bare(toks[i++]) || bad();
        if (toks[i]?.op === '(') i += 2;
        lines();
        return { type: 'func', name, body: command(), redirs: [] };
      }
      if (k) bad();
      const cmd = { type: 'simple', words: [], redirs: [] };
      while (toks[i]?.word || (toks[i]?.op && /[<>]/.test(toks[i].op))) {
        if (toks[i].word) cmd.words.push(toks[i++].word);
        else redirs(cmd.redirs);
      }
      if (!cmd.words.length && !cmd.redirs.length) bad();
      return cmd;
    }
    const tree1 = list();
    if (i < toks.length) bad();
    return tree1;
  }

  // ---- Expansion ----------------------------------------------------------------

  function param(st, spec) {
    if (spec === '?') return String(st.status);
    if (spec === '#') return String(st.args.length - 1);
    if (spec === '$') return '4242';
    if (spec === '@' || spec === '*') return st.args.slice(1).join(' ');
    if (/^\d+$/.test(spec)) return st.args[Number(spec)] ?? '';
    const m = spec.match(/^(#?)(\w+)(?:(:?[-=+?]|##?|%%?)([\s\S]*))?$/);
    if (!m) throw new ShellError(`bash: \${${spec}}: bad substitution`);
    const [, len, name, op, raw] = m;
    const value = /^\d+$/.test(name) ? st.args[Number(name)] : st.vars[name];
    if (len) return String((value ?? '').length);
    if (!op) return value ?? '';
    const arg = () => expandText(st, raw);
    const unset = value === undefined || (op.startsWith(':') && value === '');
    if (op.endsWith('-')) return unset ? arg() : value;
    if (op.endsWith('=')) { if (unset) st.vars[name] = arg(); return st.vars[name]; }
    if (op.endsWith('+')) return unset ? '' : arg();
    if (op.endsWith('?')) { if (unset) throw new ShellError(`bash: ${name}: ${arg() || 'parameter null or not set'}`); return value; }
    const re = globRegex(arg()).source.slice(1, -1).replaceAll('[^/]', '[\\s\\S]');
    const v = value ?? '';
    const cuts = [...Array(v.length + 1).keys()].filter((k) => new RegExp(`^(?:${re})$`).test(op[0] === '#' ? v.slice(0, k) : v.slice(k)));
    if (!cuts.length) return v;
    return op === '#' ? v.slice(cuts[0]) : op === '##' ? v.slice(cuts.at(-1)) : op === '%' ? v.slice(0, cuts.at(-1)) : v.slice(0, cuts[0]);
  }

  function arith(st, src) {
    const text = src.replace(/\$?\{?([A-Za-z_]\w*)\}?/g, (m, v) => `(${st.vars[v] || 0})`).replace(/\$(\d|#)/g, (m, v) => `(${param(st, v) || 0})`);
    if (!/^[\d\s+\-*/%()<>=!&|]*$/.test(text)) throw new ShellError(`bash: ${src}: syntax error in expression`);
    try {
      // Digits and operators only, checked above.
      const v = Function(`"use strict"; return (${text.replace(/\b0+(?=\d)/g, '') || 0});`)();
      if (!Number.isFinite(Number(v))) throw new Error();
      return String(Math.trunc(Number(v)));
    } catch {
      throw new ShellError(`bash: ${src}: ${/[/%]\s*\(?0/.test(text) ? 'division by 0' : 'syntax error in expression'}`);
    }
  }

  function value(st, s) {
    if (typeof s === 'string') return s;
    if (s.param !== undefined) return param(st, s.param);
    if (s.math !== undefined) return arith(st, s.math);
    const inner = fork(st);
    inner.tty = false;
    const r = execText(inner, s.sub, '');
    st.steps = inner.steps;
    st.subErr = (st.subErr || '') + r.err;
    st.status = r.code;
    return r.out.replace(/\n+$/, '');
  }
  const expandText = (st, text) => tokenizeWord(text).map((p) => value(st, p.s)).join('');
  const tokenizeWord = (text) => tokenize(`"${text.replace(/"/g, '')}"`)[0].word;
  // One string without splitting, for assignments and file names. ~ is the home directory at the start and, in assignments, after a colon.
  const joined = (st, word, assign) => word.map((p, i) => {
    const before = word[i - 1];
    const after = word[i + 1];
    const home = p.s === '~' && p.q === '' && (!before || (assign && before.s === ':' && before.q === '')) && (!after || after.s === '/' || (assign && after.s === ':'));
    return home ? st.vars.HOME : value(st, p.s);
  }).join('');

  function braces(word) {
    const flat = word.map((p) => (p.q === '' && typeof p.s === 'string' ? p.s : '\u0001')).join('');
    if (!/\{[^{}]*(,|\.\.)[^{}]*\}/.test(flat) || flat.includes('\u0001')) return [word];
    const go = (s) => {
      const m = s.match(/^([\s\S]*?)\{([^{}]*(?:,|\.\.)[^{}]*)\}([\s\S]*)$/);
      if (!m) return [s];
      const range = m[2].match(/^(-?\d+|[a-zA-Z])\.\.(-?\d+|[a-zA-Z])$/);
      let opts = m[2].split(',');
      if (range) {
        const num = /\d/.test(range[1]);
        const [a, b] = [range[1], range[2]].map((x) => (num ? Number(x) : x.charCodeAt(0)));
        const wide = num && /^0\d/.test(range[1]) ? range[1].length : 0;
        opts = Array.from({ length: Math.min(Math.abs(b - a) + 1, 500) }, (_, k) => a + (b >= a ? k : -k)).map((x) => (num ? String(x).padStart(wide, '0') : String.fromCharCode(x)));
      } else if (!m[2].includes(',')) return [s];
      return opts.flatMap((o) => go(`${m[1]}${o}${m[3]}`));
    };
    return go(flat).map((s) => [{ s, q: '' }]);
  }

  function expandWord(st, word0) {
    return braces(word0).flatMap((word) => {
      const fields = [];
      let cur = null;
      const add = (text, quoted) => { cur ||= { text: '', glob: '' }; cur.text += text; cur.glob += quoted ? text.replace(/[*?[\]\\]/g, '\\$&') : text; };
      word.forEach((p, k) => {
        if (p.q === '"' && p.s?.param === '@') {
          if (st.args.length === 1 && word.length === 2) cur = null;
          st.args.slice(1).forEach((a, j) => { if (j) { fields.push(cur); cur = null; } add(a, true); });
          return;
        }
        let v = value(st, p.s);
        if (k === 0 && p.q === '' && p.s === '~' && (word.length === 1 || word[1].s === '/')) v = st.vars.HOME;
        if (p.q !== '' || typeof p.s === 'string') { add(v, p.q !== ''); return; }
        const parts = v.split(/[ \t\n]+/);
        parts.forEach((part, j) => {
          if (j) { if (cur) fields.push(cur); cur = null; }
          if (part) add(part, false);
        });
      });
      if (cur) fields.push(cur);
      return fields.flatMap(({ text, glob }) => (/(^|[^\\])[*?[]/.test(glob) ? pathGlob(st, glob, text) : [text]));
    });
  }

  function pathGlob(st, glob, text) {
    const parts = glob.split('/');
    let found = [glob.startsWith('/') ? '/' : ''];
    parts.forEach((part, k) => {
      if (!part) return;
      const last = k === parts.length - 1;
      found = found.flatMap((pre) => {
        if (!/[*?[]/.test(part)) { const p = pre + part.replace(/\\(.)/g, '$1'); return get(st, abs(st, p)) ? [last ? p : `${p}/`] : []; }
        const re = globRegex(part);
        return children(st, real(st, abs(st, pre || '.'))).map(base).filter((b) => re.test(b) && (!b.startsWith('.') || part.startsWith('.')))
          .filter((b) => last || isDir(st, abs(st, pre + b))).map((b) => pre + b + (last ? '' : '/'));
      });
    });
    return found.length ? found : [text];
  }

  // ---- Running ------------------------------------------------------------------

  const fork = (st) => ({ ...st, vars: { ...st.vars }, exported: new Set(st.exported), aliases: { ...st.aliases }, funcs: { ...st.funcs }, args: [...st.args] });
  const ok = (out = '') => ({ out, err: '', code: 0 });
  const no = (err, code = 1, out = '') => ({ out, err: err ? `${err}\n` : '', code });

  function execText(st, text, input) {
    if (++st.depth > 20) throw new ShellError('bash: maximum nesting level exceeded');
    try { return exec(st, parse(text), input); } finally { st.depth--; }
  }

  function exec(st, cmd, input) {
    if (++st.steps > MAX_STEPS) throw new ShellError('The lab stopped a command that ran for too long.');
    if (cmd.redirs?.length) return redirected(st, cmd, input);
    return KINDS[cmd.type](st, cmd, input);
  }

  function redirected(st, cmd, input) {
    // Files are opened first, left to right, as in a real shell: "sort f > f" loses the data.
    let out = { to: 'out' };
    let err = { to: 'err' };
    const open = [];
    for (const r of cmd.redirs) {
      if (r.op === '2>&1') { err = out; continue; }
      if (r.op === '>&2' || r.op === '1>&2') { out = err; continue; }
      const name = joined(st, r.word);
      if (r.op === '<<<') { input = `${name}\n`; continue; }
      try {
        if (r.op === '<') { input = readFile(st, name, 'bash'); continue; }
        writeFile(st, name, '', r.op.includes('>>'));
      } catch (e) {
        if (!(e instanceof ShellError)) throw e;
        return no(e.message);
      }
      const file = { name, text: '' };
      open.push(file);
      if (r.op.startsWith('&')) { out = file; err = file; } else if (r.op.startsWith('2')) err = file;
      else out = file;
    }
    const { tty } = st;
    if (out.to !== 'out') st.tty = false;
    const r = exec(st, { ...cmd, redirs: [] }, input);
    st.tty = tty;
    const result = { out: '', err: '', code: r.code, flow: r.flow };
    const send = (dest, text) => { if (dest.to) result[dest.to] += text; else dest.text += text; };
    send(err, r.err);
    send(out, r.out);
    for (const f of open) {
      try { if (f.text) writeFile(st, f.name, f.text, true); } catch (e) {
        if (!(e instanceof ShellError)) throw e;
        result.err += `bash: ${e.message}\n`;
        result.code = 1;
      }
    }
    return result;
  }

  function loopBody(st, cmd, input, acc) {
    st.loops = (st.loops || 0) + 1;
    const r = exec(st, cmd.body, input);
    st.loops--;
    acc.out += r.out;
    acc.err += r.err;
    acc.code = r.code;
    if (r.flow?.kind === 'break') return true;
    if (r.flow && r.flow.kind !== 'continue') { acc.flow = r.flow; return true; }
    return false;
  }

  const KINDS = {
    list(st, { items }, input) {
      const acc = ok();
      acc.code = st.status;
      for (const { join, cmd } of items) {
        if ((join === '&&' && st.status !== 0) || (join === '||' && st.status === 0)) continue;
        const r = exec(st, cmd, input);
        acc.out += r.out;
        acc.err += r.err;
        acc.code = st.status = r.code;
        if (r.flow) { acc.flow = r.flow; break; }
      }
      return acc;
    },
    pipe(st, { cmds, not }, input) {
      if (cmds.length === 1 && !not) return exec(st, cmds[0], input);
      let feed = input;
      let err = '';
      let r;
      for (const c of cmds) {
        const inner = cmds.length > 1 ? fork(st) : st;
        if (cmds.length > 1) inner.tty = st.tty && c === cmds.at(-1);
        r = exec(inner, c, feed);
        st.steps = inner.steps;
        err += r.err;
        feed = r.out;
      }
      return { out: r.out, err, code: not ? Number(!r.code) : r.code, flow: cmds.length === 1 ? r.flow : undefined };
    },
    sub(st, { body }, input) {
      const inner = fork(st);
      const r = exec(inner, body, input);
      st.steps = inner.steps;
      return { out: r.out, err: r.err, code: r.flow?.value ?? r.code };
    },
    if(st, { arms, other }, input) {
      const acc = ok();
      for (const { test, body } of [...arms, ...(other ? [{ body: other }] : [])]) {
        if (test) {
          const t = exec(st, test, input);
          acc.out += t.out;
          acc.err += t.err;
          if (t.code) continue;
        }
        const r = exec(st, body, input);
        return { out: acc.out + r.out, err: acc.err + r.err, code: r.code, flow: r.flow };
      }
      return acc;
    },
    while(st, cmd, input) {
      const acc = ok();
      const feed = { text: input };
      for (;;) {
        const t = exec(st, cmd.test, feed);
        acc.out += t.out;
        acc.err += t.err;
        if (Boolean(t.code) !== cmd.not) break;
        if (loopBody(st, cmd, feed, acc)) break;
      }
      return acc;
    },
    for(st, cmd, input) {
      const acc = ok();
      const words = cmd.all ? st.args.slice(1) : cmd.words.flatMap((w) => expandWord(st, w));
      for (const w of words) {
        st.vars[cmd.name] = w;
        if (loopBody(st, cmd, input, acc)) break;
      }
      return acc;
    },
    case(st, { word, arms }, input) {
      const v = joined(st, word);
      const arm = arms.find((a) => a.pats.some((p) => new RegExp(globRegex(joined(st, p)).source.replaceAll('[^/]', '[\\s\\S]')).test(v)));
      return arm ? exec(st, arm.body, input) : ok();
    },
    func(st, { name, body }) { st.funcs[name] = body; return ok(); },
    simple(st, { words }, input) {
      const first = bare({ word: words[0] || [] });
      if (first && Object.hasOwn(st.aliases, first) && !st.inAlias) {
        const rest = words.slice(1);
        const tokens = tokenize(st.aliases[first]).map((t) => t.word);
        if (tokens.every(Boolean)) {
          st.inAlias = true;
          try { return KINDS.simple(st, { words: [...tokens, ...rest] }, input); } finally { st.inAlias = false; }
        }
      }
      st.subErr = '';
      const assigns = [];
      let k = 0;
      for (; k < words.length; k++) {
        const eq = words[k].findIndex((p) => p.s === '=' && p.q === '');
        const name = eq > 0 ? bare({ word: words[k].slice(0, eq) }) : null;
        if (!name || !/^[A-Za-z_]\w*$/.test(name)) break;
        assigns.push([name, joined(st, words[k].slice(eq + 1), true)]);
      }
      const argv = words.slice(k).flatMap((w) => expandWord(st, w));
      const { subErr } = st;
      if (!argv.length) {
        for (const [n, v] of assigns) st.vars[n] = v;
        return { out: '', err: subErr, code: subErr ? 1 : 0 };
      }
      let r;
      if (assigns.length && !BUILTINS.has(argv[0])) {
        const inner = fork(st);
        for (const [n, v] of assigns) { inner.vars[n] = v; inner.exported.add(n); }
        r = invoke(inner, argv, input);
        st.steps = inner.steps;
      } else {
        const saved = assigns.map(([n]) => [n, st.vars[n]]);
        for (const [n, v] of assigns) st.vars[n] = v;
        r = invoke(st, argv, input);
        for (const [n, v] of saved) { if (v === undefined) delete st.vars[n]; else st.vars[n] = v; }
      }
      return subErr ? { ...r, err: subErr + r.err } : r;
    },
  };

  function callWith(st, name, args, run) {
    const saved = st.args;
    st.args = [name, ...args];
    const r = run();
    st.args = saved;
    return r;
  }

  function runScript(st, path, args, text, input) {
    const inner = fork(st);
    for (const v of Object.keys(inner.vars)) if (!inner.exported.has(v)) delete inner.vars[v];
    inner.aliases = {};
    inner.funcs = {};
    inner.status = 0;
    const r = callWith(inner, path, args, () => execText(inner, text, input));
    st.steps = inner.steps;
    return { out: r.out, err: r.err, code: r.flow?.value ?? r.code };
  }

  function invoke(st, argv, input) {
    const [name, ...args] = argv;
    const text = typeof input === 'object' && input ? input.text : input;
    if (Object.hasOwn(st.funcs, name)) {
      const r = callWith(st, st.args[0], args, () => exec(st, st.funcs[name], input));
      return r.flow?.kind === 'return' ? { ...r, code: r.flow.value, flow: undefined } : r;
    }
    try {
      const own = st.host?.run(st, name, args, text ?? '');
      if (own) return own;
      if (name.includes('/')) {
        const n = get(st, abs(st, name));
        if (!n) return /^\/(usr\/)?s?bin\//.test(name) && COMMANDS[base(name)] ? COMMANDS[base(name)](st, args, text ?? '') : no(`bash: ${name}: No such file or directory`, 127);
        if (n.t === 'd') return no(`bash: ${name}: Is a directory`, 126);
        if (!(n.mode & 0o111)) return no(`bash: ${name}: Permission denied`, 126);
        return runScript(st, name, args, n.c, text);
      }
      if (name === 'read') return READ(st, args, input);
      if (!Object.hasOwn(COMMANDS, name)) return no(`bash: ${name}: command not found`, 127);
      return COMMANDS[name](st, args, text ?? '');
    } catch (e) {
      if (e instanceof Flow) return { ...ok(), code: e.value ?? 0, flow: e };
      if (e instanceof ShellError && !/^bash: (syntax|unexpected|maximum)|^The lab|^This lab/.test(e.message)) return no(e.message.startsWith(`${name}:`) || e.message.startsWith('bash:') ? e.message : `${name}: ${e.message}`, /grep$|^tar$|^ls$/.test(name) ? 2 : e.code);
      throw e;
    }
  }

  // ---- Commands -----------------------------------------------------------------

  // Splits options from operands. `vals` lists the options that take a value; long ones map to short.
  function opt(cmd, args, flags, vals = '', long = {}) {
    const o = {};
    const rest = [];
    let i = 0;
    const set = (k, v) => { o[k] = v; (o.all ||= []).push([k, v]); };
    for (; i < args.length; i++) {
      const a = args[i];
      if (a === '--') { rest.push(...args.slice(i + 1)); break; }
      if (a.startsWith('--')) {
        const [name, ...v] = a.slice(2).split('=');
        const hit = Object.keys(long).filter((l) => l.startsWith(name));
        const k = long[name] ?? (hit.length === 1 ? long[hit[0]] : undefined);
        if (!k) throw new ShellError(`${cmd}: unrecognized option '${a}'`);
        if (vals.includes(k)) { if (!v.length && args[i + 1] === undefined) throw new ShellError(`${cmd}: option '${a}' requires an argument`); set(k, v.length ? v.join('=') : args[++i]); } else set(k, true);
      } else if (a.length > 1 && a.startsWith('-')) {
        for (let j = 1; j < a.length; j++) {
          const k = a[j];
          if (vals.includes(k)) {
            const v = a.slice(j + 1) || args[++i];
            if (v === undefined) throw new ShellError(`${cmd}: option requires an argument -- '${k}'`);
            set(k, v);
            break;
          }
          if (!flags.includes(k)) throw new ShellError(`${cmd}: invalid option -- '${k}'`);
          set(k, true);
        }
      } else rest.push(a);
    }
    return { o, rest };
  }

  const split = (t) => { if (!t) return []; const l = t.split('\n'); if (l.at(-1) === '') l.pop(); return l; };
  const lines = (list) => (list.length ? `${list.join('\n')}\n` : '');

  // Reads each named file, or the input. Missing files are reported and the rest still read.
  function sources(st, cmd, names, input) {
    let err = '';
    const got = [];
    for (const n of names.length ? names : ['-']) {
      try { got.push({ name: n, text: n === '-' ? input : readFile(st, n, cmd) }); } catch (e) { if (!(e instanceof ShellError)) throw e; err += `${e.message}\n`; }
    }
    return { got, err, code: err ? 1 : 0, text: got.map((g) => g.text).join('') };
  }

  const escapes = (s) => s.replace(/\\(n|t|\\|0?[0-7]{1,3}|a|r)/g, (m, c) => ({ n: '\n', t: '\t', '\\': '\\', a: '\x07', r: '\r' })[c] ?? String.fromCharCode(parseInt(c, 8)));

  function trSet(s) {
    const full = escapes(s).replace(/\[:(\w+):\]/g, (m, k) => ({ upper: 'A-Z', lower: 'a-z', digit: '0-9', alpha: 'A-Za-z', alnum: '0-9A-Za-z', space: '\t\n\v\f\r ', blank: ' \t', punct: '!-/:-@[-`{-~' })[k] ?? m);
    const out = [];
    for (let i = 0; i < full.length; i++) {
      if (full[i + 1] === '-' && full[i + 2] !== undefined) {
        for (let c = full.charCodeAt(i); c <= full.charCodeAt(i + 2); c++) out.push(String.fromCharCode(c));
        i += 2;
      } else out.push(full[i]);
    }
    return out;
  }

  function ranges(cmd, spec) {
    const list = spec.split(',').map((r) => r.match(/^(\d*)(-?)(\d*)$/));
    if (list.some((m) => !m || (!m[1] && !m[3]))) throw new ShellError(`${cmd}: invalid field range`);
    return (n) => list.some(([, a, dash, b]) => (dash ? n >= (Number(a) || 1) && n <= (Number(b) || Infinity) : n === Number(a)));
  }

  function newMode(spec, mode, dir, umask) {
    if (/^[0-7]{1,4}$/.test(spec)) return parseInt(spec, 8);
    for (const part of spec.split(',')) {
      const m = part.match(/^([ugoa]*)((?:[-+=][rwxXst]*)+)$/);
      if (!m) throw new ShellError(`chmod: invalid mode: '${spec}'`);
      const who = m[1].includes('a') || !m[1] ? 'ugo' : m[1];
      for (const [, op, perms] of m[2].matchAll(/([-+=])([rwxXst]*)/g)) {
        let bits = 0;
        for (const w of who) {
          const shift = { u: 6, g: 3, o: 0 }[w];
          for (const p of perms) {
            if (p === 's') bits |= { u: 0o4000, g: 0o2000, o: 0 }[w];
            else if (p === 't') bits |= w === 'o' ? 0o1000 : 0;
            else if (p !== 'X' || dir || mode & 0o111) bits |= { r: 4, w: 2, x: 1, X: 1 }[p] << shift;
          }
          if (op === '=') mode &= ~((7 << shift) | { u: 0o4000, g: 0o2000, o: 0o1000 }[w]);
        }
        if (!m[1]) bits &= ~umask;
        mode = op === '-' ? mode & ~bits : mode | bits;
      }
    }
    return mode;
  }

  const modeText = (n) => {
    const r = (s, x, on, off) => `${s & 4 ? 'r' : '-'}${s & 2 ? 'w' : '-'}${x ? (s & 1 ? on : off) : s & 1 ? 'x' : '-'}`;
    return `${{ d: 'd', l: 'l', f: '-', c: 'c' }[n.t]}${r(n.mode >> 6, n.mode & 0o4000, 's', 'S')}${r(n.mode >> 3, n.mode & 0o2000, 's', 'S')}${r(n.mode, n.mode & 0o1000, 't', 'T')}`;
  };

  const human = (n) => {
    for (const [unit, size] of [['G', 1024 ** 3], ['M', 1024 ** 2], ['K', 1024]]) {
      if (n >= size) return `${n > 9.9 * size ? Math.ceil(n / size) : (Math.ceil((n / size) * 10) / 10).toFixed(1)}${unit}`;
    }
    return String(n);
  };

  const each = (names, fn) => {
    let err = '';
    let out = '';
    let code = 0;
    for (const n of names) {
      try { out += fn(n) || ''; } catch (e) { if (!(e instanceof ShellError)) throw e; err += e.message && `${e.message}\n`; code = Math.max(code, e.code); }
    }
    return { out, err, code };
  };

  const need = (st, name, cmd, verb = '') => {
    const p = abs(st, name);
    if (!st.fs.has(p) && !get(st, p)) throw new ShellError(`${cmd}: ${verb ? `cannot ${verb} '${name}'` : name}: No such file or directory`, cmd === 'ls' ? 2 : 1);
    return st.fs.has(p) ? p : real(st, p);
  };

  function copyMove(st, cmd, args, o, rest) {
    if (rest.length < (o.t ? 1 : 2)) throw new ShellError(rest.length ? `${cmd}: missing destination file operand after '${rest[0]}'` : `${cmd}: missing file operand`);
    const dest = o.t || rest.pop();
    const into = isDir(st, abs(st, dest)) && !o.T;
    if ((rest.length > 1 || o.t || dest.endsWith('/')) && !into) throw new ShellError(`${cmd}: target '${dest}'${get(st, abs(st, dest)) ? '' : ': No such file or directory'}`);
    return each(rest, (name) => {
      const src = need(st, name, cmd, 'stat');
      const to = into ? `${real(st, abs(st, dest))}/${base(name)}`.replace('//', '/') : real(st, abs(st, dest));
      const n = st.fs.get(src);
      const there = st.fs.get(to);
      if (cmd === 'cp' && isDir(st, src) && !(o.r || o.R || o.a)) throw new ShellError(`cp: -r not specified; omitting directory '${name}'`);
      if (!isDir(st, parent(to))) throw new ShellError(`${cmd}: cannot ${cmd === 'cp' ? 'create regular file' : 'move'} '${dest}': No such file or directory`);
      if (src === to || there === n) throw new ShellError(`${cmd}: '${name}' and '${dest}' are the same file`);
      if (there && o.n) return '';
      if (there && o.b) st.fs.set(`${to}~`, there);
      if (cmd === 'mv') {
        for (const p of tree(st, src)) { const x = st.fs.get(p); st.fs.delete(p); st.fs.set(to + p.slice(src.length), x); }
      } else {
        for (const p of tree(st, src)) {
          let x = st.fs.get(p);
          if (x.t === 'l' && !(o.r || o.R || o.a || o.d || o.P)) x = get(st, p);
          if (x.t === 'c') x = node('f', 0o666);
          const t = to + p.slice(src.length);
          const old = st.fs.get(t);
          const keep = o.p || o.a;
          if (old && old.t === 'f' && x.t === 'f' && !o.b) { old.c = x.c; if (keep) Object.assign(old, pick(x)); } else if (!(old && x.t === 'd')) st.fs.set(t, { ...x, ...(keep ? {} : { own: 'lab', grp: 'lab', mode: x.t === 'l' ? x.mode : x.mode & ~st.umask & 0o777 }) });
        }
      }
      return o.v ? `${cmd === 'mv' ? 'renamed ' : ''}'${name}' -> '${into ? `${dest.replace(/\/$/, '')}/${base(name)}` : dest}'\n` : '';
    });
  }

  function grep(st, args, input, name = 'grep') {
    const { o, rest } = opt(name, args, 'EFGivnclLowxrRqhHs', 'emABC', { 'ignore-case': 'i', 'invert-match': 'v', count: 'c', 'line-number': 'n', 'extended-regexp': 'E', 'fixed-strings': 'F', 'only-matching': 'o', 'word-regexp': 'w', 'files-with-matches': 'l', recursive: 'r', quiet: 'q', regexp: 'e', 'line-regexp': 'x', 'max-count': 'm', 'after-context': 'A', 'before-context': 'B', context: 'C' });
    const pats = o.e !== undefined ? o.all.filter(([k]) => k === 'e').map(([, v]) => v) : [rest.shift()];
    if (pats[0] === undefined) throw new ShellError(`Usage: ${name} [OPTION]... PATTERNS [FILE]...`);
    const ere = o.E || name === 'egrep';
    const fixed = o.F || name === 'fgrep';
    const res = pats.flatMap((p) => p.split('\n')).map((p) => {
      const src = toRegex(p, { ere, fixed }).source;
      const s = src === '(?:)' ? '' : src;
      return new RegExp(o.x ? `^(?:${s})$` : o.w ? `(?<!\\w)(?:${s})(?!\\w)` : s, `g${o.i ? 'i' : ''}`);
    });
    const deep = o.r || o.R;
    const names = deep ? (rest.length ? rest : ['.']).flatMap((r) => { const top = need(st, r, name); return tree(st, top).filter((p) => st.fs.get(p).t === 'f').map((p) => (r === '.' && !rest.length ? p.slice(top.length + 1) : r.replace(/\/$/, '') + p.slice(top.length))); }) : rest;
    const src = sources(st, name, names, input);
    const label = (names.length > 1 || deep || o.H) && !o.h;
    let out = '';
    let any = false;
    for (const { name: file, text } of src.got) {
      const all = split(text);
      let hits = all.map((l, i) => i).filter((i) => res.some((re) => { re.lastIndex = 0; return re.test(all[i]); }) !== Boolean(o.v));
      if (o.m) hits = hits.slice(0, Number(o.m));
      if (hits.length) any = true;
      const pre = (i, sep = ':') => `${label ? `${file}${sep}` : ''}${o.n ? `${i + 1}${sep}` : ''}`;
      if (o.q) continue;
      if (o.l || o.L) { if (Boolean(hits.length) !== Boolean(o.L)) out += `${file}\n`; } else if (o.c) out += `${label ? `${file}:` : ''}${hits.length}\n`;
      else if (o.o) { if (!o.v) for (const i of hits) for (const re of res) { re.lastIndex = 0; out += [...all[i].matchAll(re)].filter((m) => m[0]).map((m) => `${pre(i)}${m[0]}\n`).join(''); } } else {
        const before = Number(o.B ?? o.C ?? 0);
        const after = Number(o.A ?? o.C ?? 0);
        const shown = new Set(hits.flatMap((i) => Array.from({ length: before + after + 1 }, (_, k) => i - before + k)).filter((i) => i >= 0 && i < all.length));
        let last = null;
        for (const i of [...shown].sort((a, b) => a - b)) {
          if ((before || after) && last !== null && i > last + 1) out += '--\n';
          out += `${pre(i, hits.includes(i) ? ':' : '-')}${all[i]}\n`;
          last = i;
        }
      }
    }
    return { out, err: o.s ? '' : src.err, code: src.err ? 2 : any ? 0 : 1 };
  }

  // The part of awk that reads columns: -F, one pattern (/re/, $n ~ /re/ or a comparison) and { print ... }.
  function awk(st, args, input) {
    const { o, rest } = opt('awk', args, '', 'Fv', { 'field-separator': 'F' });
    const program = rest.shift();
    if (program === undefined) return no('usage: awk [-F fs] \'pattern { action }\' [file ...]', 2);
    const odd = () => new ShellError('This lab runs only simple awk programs, such as awk -F: \'$3 > 999 { print $1, $NF }\'.');
    const m = program.trim().match(/^((?:\/(?:\\.|[^/])*\/|"[^"]*"|[^{"/])*?)(?:\{\s*print\b([^{}]*)\})?$/);
    if (!m || o.v !== undefined || (!m[1].trim() && m[2] === undefined)) throw odd();
    const sep = o.F === undefined || o.F === ' ' ? null : new RegExp(o.F.length === 1 ? o.F.replace(/[.*+?^${}()|[\]\\]/, '\\$&') : toRegex(o.F, { ere: true }).source);
    const term = (t) => {
      const w = t.trim();
      if (/^"[^"]*"$/.test(w)) return () => escapes(w.slice(1, -1));
      if (/^-?\d+(\.\d+)?$/.test(w)) return () => w;
      if (w === 'NR') return (r) => String(r.nr);
      if (w === 'NF') return (r) => String(r.f.length);
      const f = w.match(/^\$(?:(\d+)|NF|\(NF\s*-\s*(\d+)\))$/);
      if (!f) throw odd();
      return (r) => { const k = f[1] !== undefined ? Number(f[1]) : r.f.length - Number(f[2] ?? 0); return k === 0 ? r.line : r.f[k - 1] ?? ''; };
    };
    const items = (text, re) => text.match(re) || [];
    const print = m[2] === undefined || !m[2].trim() ? [[term('$0')]] : m[2].replace(/;\s*$/, '').split(/,(?=(?:[^"]*"[^"]*")*[^"]*$)/).map((part) => {
      const words = items(part, /"[^"]*"|\$\([^)]*\)|[^\s"$]+|\$\w+|\S/g);
      if (!words.length) throw odd();
      return words.map(term);
    });
    let pass = () => true;
    const cond = m[1].trim();
    if (cond) {
      const found = cond.match(/^(?:(\S+)\s*(!?~)\s*|(!?))\/((?:\\.|[^/])*)\/$/);
      const cmp = cond.match(/^(\$?\w+|\$\([^)]*\))\s*(==|!=|<=|>=|<|>)\s*("[^"]*"|\S+)$/);
      if (found) {
        const re = toRegex(found[4], { ere: true });
        const on = term(found[1] ?? '$0');
        pass = (r) => re.test(on(r)) !== (found[2] === '!~' || found[3] === '!');
      } else if (cmp) {
        const [a, b] = [term(cmp[1]), term(cmp[3])];
        const text = cmp[3].startsWith('"');
        pass = (r) => {
          let [x, y] = [a(r), b(r)];
          if (!text && [x, y].every((v) => /^\s*-?\d+(\.\d+)?\s*$/.test(v))) [x, y] = [Number(x), Number(y)];
          return { '==': x === y, '!=': x !== y, '<': x < y, '>': x > y, '<=': x <= y, '>=': x >= y }[cmp[2]];
        };
      } else throw odd();
    }
    const src = sources(st, 'awk', rest, input);
    const rows = split(src.text).map((line, i) => ({ line, nr: i + 1, f: sep ? (line ? line.split(sep) : []) : line.trim() ? line.trim().split(/\s+/) : [] }));
    return { out: lines(rows.filter(pass).map((r) => print.map((part) => part.map((t) => t(r)).join('')).join(' '))), err: src.err, code: src.err ? 2 : 0 };
  }

  // The replacement half of s///: & is the whole match, \1 the first group.
  const fillIn = (to, groups) => to.replace(/\\(\d)|\\n|\\t|\\(.)|&/g, (x, d, e) => (d !== undefined ? groups[d] ?? '' : x === '&' ? groups[0] : x === '\\n' ? '\n' : x === '\\t' ? '\t' : e));

  function sedScript(script, ere) {
    const cmds = [];
    let s = script;
    const re = (delim) => {
      let out = '';
      let set = false;
      while (s.length && (s[0] !== delim || set)) {
        if (s[0] === '\\' && s[1] === delim && delim !== '\\') { out += delim; s = s.slice(2); continue; }
        if (s[0] === '\\') { out += s.slice(0, 2); s = s.slice(2); continue; }
        if (s[0] === '[' && !set && /^\[\^?\]?[^\]]*\]/.test(s)) set = true;
        else if (s[0] === ']') set = false;
        out += s[0];
        s = s.slice(1);
      }
      if (!s) throw new ShellError(`sed: -e expression #1, char ${script.length}: unterminated \`s' command`);
      s = s.slice(1);
      return out;
    };
    const addr = () => {
      let m;
      if ((m = s.match(/^\d+/))) { s = s.slice(m[0].length); return { line: Number(m[0]) }; }
      if (s[0] === '$') { s = s.slice(1); return { last: true }; }
      if (s[0] === '/') { s = s.slice(1); const src = re('/'); const i = s[0] === 'I'; if (i) s = s.slice(1); return { re: toRegex(src, { ere, flags: i ? 'i' : '' }) }; }
      return null;
    };
    while ((s = s.replace(/^[\s;]+/, ''))) {
      const c = { a: addr() };
      if (c.a && s[0] === ',') { s = s.slice(1); c.b = addr(); if (!c.b) throw new ShellError(`sed: -e expression #1, char ${script.length - s.length}: unexpected \`,'`); }
      s = s.replace(/^\s+/, '');
      if (s[0] === '!') { c.not = true; s = s.slice(1).replace(/^\s+/, ''); }
      const name = s[0];
      s = s.slice(1);
      c.name = name;
      if (name === 's' || name === 'y') {
        const d = s[0];
        s = s.slice(1);
        const from = re(d);
        const to = re(d);
        if (name === 'y') { c.from = [...from]; c.to = [...to]; } else {
          const [f] = s.match(/^[gpIi0-9]*/);
          s = s.slice(f.length);
          c.re = toRegex(from, { ere, flags: `g${/i/i.test(f) ? 'i' : ''}` });
          Object.assign(c, { to, all: f.includes('g'), print: f.includes('p'), nth: Number(f.match(/\d+/)?.[0] ?? 1) });
        }
      } else if (['a', 'i', 'c'].includes(name)) { c.text = s.replace(/^\\?\s*/, ''); s = ''; } else if (!name || !'dpqn='.includes(name)) throw new ShellError(`sed: -e expression #1, char ${script.length - s.length}: ${name ? `unknown command: \`${name}'` : 'missing command'}`);
      if (s && !/^\s*(;|$|\n|})/.test(s)) throw new ShellError(`sed: -e expression #1, char ${script.length - s.length + 1}: ${name === 's' ? "unknown option to `s'" : 'extra characters after command'}`);
      cmds.push(c);
    }
    return cmds;
  }

  function sedRun(cmds, text, quiet) {
    const all = split(text);
    let out = '';
    const active = new Map();
    const hit = (a, i, l) => (a.line ? a.line === i + 1 : a.last ? i === all.length - 1 : a.re.test(l));
    for (let i = 0; i < all.length; i++) {
      let l = all[i];
      let gone = false;
      let quit = false;
      let after = '';
      for (const c of cmds) {
        let on = true;
        if (c.a && !c.b) on = hit(c.a, i, l);
        else if (c.b) {
          if (active.get(c)) { on = !(c.b.line < i + 1); if (hit(c.b, i, l) || c.b.line <= i + 1) active.set(c, false); } else {
            on = hit(c.a, i, l);
            active.set(c, on && !(c.b.line <= i + 1) && !(c.b.last && i === all.length - 1));
          }
        }
        if (on === Boolean(c.not)) continue;
        if (c.name === 'd') { gone = true; break; }
        if (c.name === 'p') out += `${l}\n`;
        else if (c.name === '=') out += `${i + 1}\n`;
        else if (c.name === 'q') { quit = true; break; } else if (c.name === 'i') out += `${c.text}\n`;
        else if (c.name === 'a') after += `${c.text}\n`;
        else if (c.name === 'c') { out += `${c.text}\n`; gone = true; break; } else if (c.name === 'y') l = [...l].map((ch) => (c.from.includes(ch) ? c.to[c.from.indexOf(ch)] : ch)).join('');
        else if (c.name === 's') {
          let count = 0;
          let done = false;
          l = l.replace(c.re, (...m) => {
            count++;
            if (count < c.nth || (!c.all && done)) return m[0];
            done = true;
            const groups = m.slice(0, m.findIndex((x) => typeof x === 'number'));
            return fillIn(c.to, groups);
          });
          if (done && c.print) out += `${l}\n`;
        }
      }
      if (!gone && !quiet) out += `${l}\n`;
      out += after;
      if (quit) break;
    }
    return out;
  }

  function find(st, args) {
    const tops = [];
    while (args.length && !/^[-(!]/.test(args[0])) tops.push(args.shift());
    let i = 0;
    let acted = false;
    let max = Infinity;
    let min = 0;
    let out = '';
    let err = '';
    const batches = [];
    const val = () => { if (args[i + 1] === undefined) throw new ShellError(`find: missing argument to \`${args[i]}'`); return args[++i]; };
    const num = (v) => { const n = parseInt(v.replace(/^[-+]/, ''), 10); if (Number.isNaN(n)) throw new ShellError(`find: invalid argument \`${v}'`); return (x) => (v[0] === '+' ? x > n : v[0] === '-' ? x < n : x === n); };
    const remove = (p) => { if (st.fs.get(p).t === 'd' && children(st, p).length) { err += `find: cannot delete '${p}': Directory not empty\n`; return false; } st.fs.delete(p); return true; };
    function or() { const l = [and()]; while (args[i] === '-o' || args[i] === '-or') { i++; l.push(and()); } return (p, n, s) => l.some((f) => f(p, n, s)); }
    function and() { const l = [one()]; while (i < args.length && args[i] !== '-o' && args[i] !== '-or' && args[i] !== ')') { if (args[i] === '-a' || args[i] === '-and') i++; l.push(one()); } return (p, n, s) => l.every((f) => f(p, n, s)); }
    function one() {
      const a = args[i];
      let f;
      if (a === '(') { i++; f = or(); if (args[i] !== ')') throw new ShellError("find: missing `)'"); } else if (a === '!' || a === '-not') { i++; const g = one(); return (...x) => !g(...x); } else if (a === '-name' || a === '-iname') {
        const re = globRegex(val());
        const r2 = a === '-iname' ? new RegExp(re.source, 'i') : re;
        f = (p) => r2.test(base(p));
      } else if (a === '-type') { const t = val(); f = (p, n) => n.t === t; } else if (a === '-user') { const u = val(); f = (p, n) => n.own === u; } else if (a === '-group') { const g = val(); f = (p, n) => n.grp === g; } else if (a === '-empty') f = (p, n) => (n.t === 'd' ? !children(st, p).length : n.t === 'f' && !n.c);
      else if (a === '-perm') {
        const v = val();
        const bits = /^[-/]?[0-7]+$/.test(v) ? parseInt(v.replace(/^[-/]/, ''), 8) : newMode(v.replace(/^[-/]/, ''), 0, false, 0);
        f = (p, n) => (v[0] === '-' ? (n.mode & bits) === bits : v[0] === '/' ? !bits || Boolean(n.mode & bits) : n.mode === bits);
      } else if (a === '-size') {
        const v = val();
        const m = v.match(/^([-+]?)(\d+)([ckMG]?)$/);
        if (!m) throw new ShellError(`find: invalid argument \`${v}' to \`-size'`);
        const unit = { c: 1, k: 1024, M: 1024 ** 2, G: 1024 ** 3, '': 512 }[m[3]];
        const t = num(m[1] + m[2]);
        f = (p, n) => t(Math.ceil((n.size ?? n.c.length) / unit));
      } else if (a === '-mtime') { const t = num(val()); f = (p, n) => t(Math.floor(n.age ?? 0)); } else if (a === '-maxdepth') { max = Number(val()); f = () => true; } else if (a === '-mindepth') { min = Number(val()); f = () => true; } else if (a === '-print') { acted = true; f = (p, n, s) => { out += `${s}\n`; return true; }; } else if (a === '-delete') { acted = true; f = (p) => remove(p); } else if (a === '-exec' || a === '-ok') {
        acted = true;
        const cmd = [];
        for (i++; i < args.length && args[i] !== ';' && !(args[i] === '+' && cmd.at(-1) === '{}'); i++) cmd.push(args[i]);
        if (i >= args.length) throw new ShellError("find: missing argument to `-exec'");
        const go = (words) => { const r = invoke(st, words, ''); out += r.out; err += r.err; return !r.code; };
        if (args[i] === '+') { const b = { cmd, list: [], go }; batches.push(b); f = (p, n, s) => { b.list.push(s); return true; }; } else f = (p, n, s) => go(cmd.map((w) => w.replaceAll('{}', s)));
      } else throw new ShellError(`find: unknown predicate \`${a}'`);
      i++;
      return f;
    }
    const test = args.length ? or() : () => true;
    if (i < args.length) throw new ShellError(`find: paths must precede expression: \`${args[i]}'`);
    for (const top of tops.length ? tops : ['.']) {
      const root = abs(st, top);
      if (!st.fs.has(root)) { err += `find: '${top}': No such file or directory\n`; continue; }
      const deep = args.includes('-delete');
      const list = tree(st, root);
      for (const p of deep ? list.reverse() : list) {
        const n = st.fs.get(p);
        const depth = p === root ? 0 : p.slice(root === '/' ? 0 : root.length).split('/').length - 1;
        const shown = p === root ? top : `${top.replace(/\/$/, '')}${p.slice(root === '/' ? 0 : root.length)}`;
        if (n && depth <= max && depth >= min && test(p, n, shown) && !acted) out += `${shown}\n`;
      }
    }
    for (const b of batches) if (b.list.length) b.go(b.cmd.slice(0, -1).concat(b.list));
    return { out, err, code: err ? 1 : 0 };
  }

  // Archives and compressed files keep their content in readable form, with a header that names the format.
  const PACK = { gzip: 'gz', bzip2: 'bz2', xz: 'xz' };
  const packed = (kind, text) => `\u0000${kind}\n${text}`;
  const unpack = (text) => { const m = text.match(/^\u0000(gzip|bzip2|xz)\n([\s\S]*)$/); return m ? { kind: m[1], text: m[2] } : null; };

  function compressor(kind, cmd) {
    return (st, args, input) => {
      const { o, rest } = opt(cmd, args, 'dkcvf123456789', '', { decompress: 'd', keep: 'k', stdout: 'c', verbose: 'v', force: 'f' });
      const undo = o.d || cmd.startsWith('un') || /^b?unzip|^gunzip|cat$/.test(cmd);
      const toOut = o.c || cmd.endsWith('cat');
      const plain = (t, n) => { const u = unpack(t); if (u?.kind !== kind) throw new ShellError(`${cmd}: ${n}: not in ${kind} format`); return u.text; };
      if (!rest.length) return ok(undo ? plain(input, 'stdin') : packed(kind, input));
      return each(rest, (name) => {
        const text = readFile(st, name, cmd);
        const path = real(st, abs(st, name));
        const ext = `.${PACK[kind]}`;
        if (undo && !toOut && !path.endsWith(ext)) throw new ShellError(`${cmd}: ${name}: unknown suffix -- ignored`, 2);
        const res = undo ? plain(text, name) : packed(kind, text);
        if (toOut) return res;
        const to = undo ? path.slice(0, -ext.length) : path + ext;
        if (st.fs.has(to) && !o.f) throw new ShellError(`${cmd}: ${base(to)} already exists`);
        st.fs.set(to, { ...st.fs.get(path), c: res });
        if (!o.k) st.fs.delete(path);
        return '';
      });
    };
  }

  function tar(st, args, input) {
    if (args[0] && !args[0].startsWith('-')) {
      // Old style: "tar czf name files". Letters that take a value use the next words, in order.
      const [letters, ...rest] = args;
      args = [];
      for (const l of letters) args.push(`-${l}`, ...('fC'.includes(l) ? [rest.shift() ?? ''] : []));
      args.push(...rest);
    }
    const { o, rest } = opt('tar', args, 'cxtrzjJvpk', 'fC', { create: 'c', extract: 'x', get: 'x', list: 't', append: 'r', gzip: 'z', bzip2: 'j', xz: 'J', verbose: 'v', file: 'f', directory: 'C' });
    const at = o.C ? { ...st, cwd: real(st, abs(st, o.C)) } : st;
    if (o.C && !isDir(st, abs(st, o.C))) throw new ShellError(`tar: ${o.C}: Cannot open: No such file or directory`);
    if (['c', 'x', 't', 'r'].filter((k) => o[k]).length !== 1) throw new ShellError("tar: You must specify one of the '-Acdtrux' options");
    const kind = o.z ? 'gzip' : o.j ? 'bzip2' : o.J ? 'xz' : null;
    const archive = (t) => { const u = unpack(t); if (kind && u?.kind !== kind) throw new ShellError(`${kind}: stdin: not in ${kind} format`); const m = (u ? u.text : t).match(/^\u0000tar\n([\s\S]*)$/); if (!m) throw new ShellError('tar: This does not look like a tar archive'); return JSON.parse(m[1]); };
    if (o.c || o.r) {
      if (!rest.length) throw new ShellError('tar: Cowardly refusing to create an empty archive');
      const items = o.r ? archive(readFile(st, o.f, 'tar')) : [];
      let err = '';
      const added = [];
      for (const name of rest) {
        const top = abs(at, name);
        if (!st.fs.has(top)) { err += `tar: ${name}: Cannot stat: No such file or directory\n`; continue; }
        if (name.startsWith('/')) err += "tar: Removing leading `/' from member names\n";
        for (const p of tree(st, top)) {
          const n = st.fs.get(p);
          added.push({ ...n, name: (name.replace(/\/$/, '') + p.slice(top.length)).replace(/^\//, '') + (n.t === 'd' ? '/' : '') });
        }
      }
      const body = `\u0000tar\n${JSON.stringify([...items, ...added])}`;
      const text = kind ? packed(kind, body) : body;
      const list = o.v ? lines(added.map((a) => a.name)) : '';
      if (!o.f || o.f === '-') return { out: text, err: err + list, code: 0 };
      writeFile(st, o.f, text, false, 'tar');
      return { out: list, err, code: /Cannot/.test(err) ? 2 : 0 };
    }
    const items = archive(!o.f || o.f === '-' ? input : readFile(st, o.f, 'tar'));
    const chosen = items.filter((a) => !rest.length || rest.some((r) => a.name === r || a.name === `${r}/` || a.name.startsWith(`${r.replace(/\/$/, '')}/`)));
    if (rest.length && !chosen.length) throw new ShellError(`tar: ${rest[0]}: Not found in archive`);
    if (o.x) {
      for (const { name, ...n } of chosen) {
        const p = abs(at, name);
        const make = (d) => { if (!st.fs.has(d)) { make(parent(d)); st.fs.set(d, node('d', 0o755)); } };
        make(parent(p));
        if (!(n.t === 'd' && st.fs.has(p))) st.fs.set(p, { ...n });
      }
    }
    return ok(o.t || o.v ? lines(chosen.map((a) => (o.t && o.v ? `${modeText(a)} ${a.own}/${a.grp} ${String(a.c.length).padStart(9)} 2026-01-10 09:00 ${a.name}` : a.name))) : '');
  }

  function test(st, args, name = 'test') {
    const a = [...args];
    const bad = (m) => { throw new ShellError(`bash: ${name}: ${m}`); };
    const int = (v) => (/^\s*[-+]?\d+\s*$/.test(v) ? Number(v) : bad(`${v}: integer expression expected`));
    const f = (p) => get(st, abs(st, p));
    const unary = {
      '-e': (p) => Boolean(f(p)), '-f': (p) => f(p)?.t === 'f', '-d': (p) => f(p)?.t === 'd', '-s': (p) => Boolean(f(p)?.c), '-L': (p) => st.fs.get(abs(st, p))?.t === 'l', '-h': (p) => st.fs.get(abs(st, p))?.t === 'l',
      '-r': (p) => Boolean((f(p)?.mode ?? 0) & 0o400), '-w': (p) => Boolean((f(p)?.mode ?? 0) & 0o200), '-x': (p) => Boolean((f(p)?.mode ?? 0) & 0o100), '-z': (s) => s === '', '-n': (s) => s !== '',
    };
    const binary = {
      '=': (x, y) => x === y, '==': (x, y) => x === y, '!=': (x, y) => x !== y, '-eq': (x, y) => int(x) === int(y), '-ne': (x, y) => int(x) !== int(y), '-lt': (x, y) => int(x) < int(y), '-le': (x, y) => int(x) <= int(y), '-gt': (x, y) => int(x) > int(y), '-ge': (x, y) => int(x) >= int(y),
    };
    const one = () => {
      if (a[0] === '!') { a.shift(); return !one(); }
      if (Object.hasOwn(binary, a[1] ?? '') && a.length >= 3) { const [x, op, y] = a.splice(0, 3); return binary[op](x, y); }
      if (Object.hasOwn(unary, a[0] ?? '') && a.length >= 2) { const [op, x] = a.splice(0, 2); return unary[op](x); }
      return Boolean(a.shift());
    };
    if (!a.length) return no('', 1);
    let r = one();
    while (a.length) {
      const op = a.shift();
      if (op !== '-a' && op !== '-o') bad(a.length ? 'too many arguments' : `${args[0]}: unary operator expected`);
      const x = one();
      r = op === '-a' ? r && x : r || x;
    }
    return no('', r ? 0 : 1);
  }

  function READ(st, args, input) {
    const { rest } = opt('read', args, 'rs', 'p', {});
    const feed = typeof input === 'object' && input ? input : { text: input ?? '' };
    if (!feed.text) { for (const n of rest) st.vars[n] = ''; return no('', 1); }
    const at = feed.text.indexOf('\n');
    const line = at < 0 ? feed.text : feed.text.slice(0, at);
    feed.text = at < 0 ? '' : feed.text.slice(at + 1);
    const names = rest.length ? rest : ['REPLY'];
    const ifs = st.vars.IFS ?? ' \t\n';
    const words = /^[ \t\n]*$/.test(ifs) && ifs ? line.trim().split(/[ \t]+/) : ifs ? line.split(new RegExp(`[${ifs.replace(/[\\\]^-]/g, '\\$&')}]`)) : [line];
    names.forEach((n, i) => { st.vars[n] = i < names.length - 1 ? words[i] ?? '' : words.slice(i).join(ifs.trim()[0] ?? ' '); });
    return no('', at < 0 ? 1 : 0);
  }

  const printf = (fmt, args) => {
    let out = '';
    const vals = [...args];
    do {
      out += escapes(fmt).replace(/%(-?\d*)(?:\.(\d+))?([sdxo%])/g, (m, w, p, k) => {
        if (k === '%') return '%';
        let v = vals.shift() ?? (k === 's' ? '' : '0');
        if (k !== 's') v = Number(v).toString({ d: 10, x: 16, o: 8 }[k]);
        else if (p) v = v.slice(0, Number(p));
        const pad = Math.abs(Number(w) || 0);
        return w.startsWith('-') ? v.padEnd(pad) : /^0/.test(w) && k !== 's' ? v.padStart(pad, '0') : v.padStart(pad);
      });
    } while (vals.length && /%-?\d*(\.\d+)?[sdxo]/.test(fmt));
    return out;
  };

  const filter = (cmd, flags, vals, long, fn) => (st, args, input) => {
    const { o, rest } = opt(cmd, args, flags, vals, long);
    const src = sources(st, cmd, rest, input);
    return { out: fn(src.text, o, src.got, st), err: src.err, code: src.code };
  };

  const count = (n) => String(n);
  const BUILTINS = new Set(['export', 'unset', 'cd', 'alias', 'unalias', 'set', 'shift', 'local', 'readonly', 'source', '.', 'umask', 'eval', 'read']);

  const COMMANDS = {
    true: () => ok(), false: () => no('', 1), ':': () => ok(),
    echo(st, args) {
      let nl = '\n';
      let e = false;
      while (/^-[neE]+$/.test(args[0] ?? '')) { const f = args.shift(); if (f.includes('n')) nl = ''; if (f.includes('e')) e = true; }
      return ok((e ? escapes(args.join(' ')) : args.join(' ')) + nl);
    },
    printf: (st, [fmt, ...args]) => (fmt === undefined ? no('bash: printf: usage: printf format [arguments]', 2) : ok(printf(fmt, args))),
    pwd: (st) => ok(`${st.cwd}\n`),
    cd(st, [to = st.vars.HOME]) {
      const p = abs(st, to === '-' ? st.vars.OLDPWD ?? '.' : to);
      if (!get(st, p)) return no(`bash: cd: ${to}: No such file or directory`);
      if (!isDir(st, p)) return no(`bash: cd: ${to}: Not a directory`);
      st.vars.OLDPWD = st.cwd;
      st.cwd = st.vars.PWD = p;
      return ok(to === '-' ? `${p}\n` : '');
    },
    cat: filter('cat', 'nAEbs', '', { number: 'n' }, (t, o) => (o.n || o.b || o.A || o.E ? lines(((k) => split(t).map((l) => `${o.n || (o.b && l) ? `${String(++k).padStart(6)}\t` : ''}${o.A ? l.replace(/\t/g, '^I') : l}${o.A || o.E ? '$' : ''}`))(0)) : t)),
    tac: filter('tac', '', '', {}, (t) => lines(split(t).reverse())),
    rev: filter('rev', '', '', {}, (t) => lines(split(t).map((l) => [...l].reverse().join('')))),
    head: (st, args, input) => headTail(st, 'head', args, input),
    tail: (st, args, input) => headTail(st, 'tail', args, input),
    wc(st, args, input) {
      const { o, rest } = opt('wc', args, 'lwcm', '', { lines: 'l', words: 'w', bytes: 'c', chars: 'm' });
      const src = sources(st, 'wc', rest, input);
      const keys = ['l', 'w', 'm', 'c'].filter((k) => (o.l || o.w || o.c || o.m ? o[k] : k !== 'm'));
      const nums = src.got.map(({ name, text }) => ({ name, n: { l: (text.match(/\n/g) || []).length, w: (text.match(/\S+/g) || []).length, m: text.length, c: new TextEncoder().encode(text).length } }));
      if (nums.length > 1) nums.push({ name: 'total', n: Object.fromEntries('lwmc'.split('').map((k) => [k, nums.reduce((s, x) => s + x.n[k], 0)])) });
      const wide = keys.length === 1 && nums.length === 1 ? 0 : rest.length ? Math.max(...nums.map((x) => count(Math.max(x.n.c, x.n.l)).length)) : 7;
      return { out: nums.map((x) => `${keys.map((k) => count(x.n[k]).padStart(wide)).join(' ')}${x.name === '-' && !rest.length ? '' : ` ${x.name}`}\n`).join(''), err: src.err, code: src.code };
    },
    sort(st, args, input) {
      const { o, rest } = opt('sort', args, 'nrufbhV', 'kto', { 'numeric-sort': 'n', reverse: 'r', unique: 'u', key: 'k', 'field-separator': 't', output: 'o', 'ignore-case': 'f' });
      const src = sources(st, 'sort', rest, input);
      const keys = (o.all || []).filter(([k]) => k === 'k').map(([, v]) => { const m = v.match(/^(\d+)(?:\.\d+)?([a-z]*)(?:,(\d+)([a-z]*))?$/); if (!m) throw new ShellError(`sort: invalid number at field start: '${v}'`); return { from: Number(m[1]), to: Number(m[3] || Infinity), f: m[2] + (m[4] || '') }; });
      const field = (l, k) => (o.t ? l.split(o.t).slice(k.from - 1, k.to).join(o.t) : (l.match(/\s*\S+/g) || []).slice(k.from - 1, k.to).join(''));
      const cmp = (x, y, f) => {
        if (f.includes('n') || f.includes('h')) { const v = (s) => { const m = s.trim().match(/^(-?[\d.]+)([KMGT]?)/); return m ? Number(m[1]) * (f.includes('h') ? 1024 ** ' KMGT'.indexOf(m[2] || ' ') : 1) : 0; }; return v(x) - v(y); }
        const [a, b] = f.includes('f') ? [x.toUpperCase(), y.toUpperCase()] : [x, y];
        return a < b ? -1 : a > b ? 1 : 0;
      };
      const global = (o.n ? 'n' : '') + (o.h ? 'h' : '') + (o.f ? 'f' : '');
      const by = (a, b) => {
        for (const k of keys.length ? keys : [null]) { const f = k?.f || global + (o.r ? 'r' : ''); const c = k ? cmp(field(a, k), field(b, k), f) : cmp(a, b, f); if (c) return f.includes('r') ? -c : c; }
        return 0;
      };
      let list = split(src.text);
      list.sort((a, b) => by(a, b) || (o.u ? 0 : cmp(a, b, '') * (o.r ? -1 : 1)));
      if (o.u) list = list.filter((l, i) => !i || by(l, list[i - 1]) !== 0);
      if (o.o) { writeFile(st, o.o, lines(list), false, 'sort'); return { out: '', err: src.err, code: src.code }; }
      return { out: lines(list), err: src.err, code: src.err ? 2 : 0 };
    },
    uniq(st, args, input) {
      const { o, rest } = opt('uniq', args, 'cdui', '', { count: 'c', repeated: 'd', unique: 'u', 'ignore-case': 'i' });
      const src = sources(st, 'uniq', rest.slice(0, 1), input);
      const runs = [];
      for (const l of split(src.text)) { const last = runs.at(-1); if (last && (o.i ? last.l.toLowerCase() === l.toLowerCase() : last.l === l)) last.n++; else runs.push({ l, n: 1 }); }
      return { ...src, out: lines(runs.filter((r) => (o.d ? r.n > 1 : o.u ? r.n === 1 : true)).map((r) => (o.c ? `${String(r.n).padStart(7)} ${r.l}` : r.l))) };
    },
    cut: filter('cut', 's', 'dfcb', { delimiter: 'd', fields: 'f', characters: 'c', bytes: 'b', 'only-delimited': 's' }, (t, o) => {
      const spec = o.f ?? o.c ?? o.b;
      if (!spec) throw new ShellError('cut: you must specify a list of bytes, characters, or fields');
      if (o.d !== undefined && o.d.length !== 1) throw new ShellError('cut: the delimiter must be a single character');
      const keep = ranges('cut', spec);
      const d = o.d ?? '\t';
      return lines(split(t).filter((l) => !(o.f && o.s && !l.includes(d))).map((l) => (o.f ? (l.includes(d) ? l.split(d).filter((x, i) => keep(i + 1)).join(d) : l) : [...l].filter((x, i) => keep(i + 1)).join(''))));
    }),
    tr(st, args, input) {
      const { o, rest } = opt('tr', args, 'dscC', '', { delete: 'd', 'squeeze-repeats': 's', complement: 'c' });
      if (!rest.length || (!o.d && !o.s && rest.length < 2)) return no(rest.length ? `tr: missing operand after '${rest[0]}'` : 'tr: missing operand');
      if (rest.length > 2) return no(`tr: extra operand '${rest[2]}'`);
      const a = new Set(trSet(rest[0]));
      const has = (c) => a.has(c) !== Boolean(o.c || o.C);
      const from = [...trSet(rest[0])];
      const to = rest[1] === undefined ? null : trSet(rest[1]);
      let last = '';
      let out = '';
      const squeeze = o.s ? new Set(to ?? []) : null;
      for (const c of input) {
        if (o.d && has(c)) continue;
        const d = !o.d && to && has(c) ? (o.c || o.C ? to.at(-1) : to[from.lastIndexOf(c)] ?? to.at(-1)) : c;
        if (squeeze && d === last && (to ? squeeze.has(d) : has(d))) continue;
        out += d;
        last = d;
      }
      return ok(out);
    },
    nl: filter('nl', '', 'bws', { 'body-numbering': 'b' }, (t, o) => { let k = 0; return lines(split(t).map((l) => (l || o.b === 'a' ? `${String(++k).padStart(Number(o.w ?? 6))}${o.s ?? '\t'}${l}` : `${' '.repeat(Number(o.w ?? 6) + 1)}`))); }),
    paste(st, args, input) {
      const { o, rest } = opt('paste', args, 's', 'd', { delimiters: 'd', serial: 's' });
      const cols = sources(st, 'paste', rest, input).got.map((g) => split(g.text));
      if (cols.length < (rest.length || 1)) readFile(st, rest.find((r) => r !== '-' && !get(st, abs(st, r))), 'paste');
      const d = o.d === undefined ? '\t' : escapes(o.d);
      return ok(lines(o.s ? cols.map((c) => c.join(d)) : Array.from({ length: Math.max(...cols.map((c) => c.length)) }, (_, i) => cols.map((c) => c[i] ?? '').join(d))));
    },
    split(st, args, input) {
      const { o, rest } = opt('split', args, 'd', 'lba', { lines: 'l', bytes: 'b' });
      const text = rest[0] && rest[0] !== '-' ? readFile(st, rest[0], 'split') : input;
      const size = Number(o.l ?? o.b ?? 1000);
      const parts = [];
      if (o.b) for (let i = 0; i < text.length; i += size) parts.push(text.slice(i, i + size));
      else { const l = split(text); for (let i = 0; i < l.length; i += size) parts.push(lines(l.slice(i, i + size))); }
      parts.forEach((p, i) => writeFile(st, `${rest[1] ?? 'x'}${o.d ? String(i).padStart(2, '0') : String.fromCharCode(97 + Math.floor(i / 26), 97 + (i % 26))}`, p, false, 'split'));
      return ok();
    },
    grep: (st, a, i) => grep(st, a, i), egrep: (st, a, i) => grep(st, a, i, 'egrep'), fgrep: (st, a, i) => grep(st, a, i, 'fgrep'),
    sed(st, args, input) {
      // -i takes its suffix only when attached, so it is read here and not by opt().
      let inPlace = null;
      args = args.filter((a) => { const m = a.match(/^(?:-i|--in-place=?)(.*)$/); if (m) inPlace = m[1]; return !m; });
      const { o, rest } = opt('sed', args, 'nErs', 'e', { quiet: 'n', silent: 'n', 'regexp-extended': 'E', expression: 'e' });
      const scripts = (o.all || []).filter(([k]) => k === 'e').map(([, v]) => v);
      if (!scripts.length) scripts.push(rest.shift());
      if (scripts[0] === undefined) return no('Usage: sed [OPTION]... {script-only-if-no-other-script} [input-file]...');
      const ere = o.E || o.r;
      if (inPlace !== null) return each(rest, (f) => { const old = readFile(st, f, 'sed'); if (inPlace) writeFile(st, f + inPlace, old, false); writeFile(st, f, sedRun(scripts.flatMap((s) => sedScript(s, ere)), old, o.n), false); });
      const src = sources(st, 'sed', rest, input);
      return { out: sedRun(scripts.flatMap((s) => sedScript(s, ere)), src.text, o.n), err: src.err, code: src.err ? 2 : 0 };
    },
    awk: (st, args, input) => awk(st, args, input),
    find: (st, args) => find(st, [...args]),
    ls(st, args) {
      const { o, rest } = opt('ls', args.filter((a) => !/^--color/.test(a)), 'lahdi1RArtFSnp', '', { all: 'a', 'almost-all': 'A', directory: 'd', recursive: 'R', inode: 'i', 'human-readable': 'h', reverse: 'r', classify: 'F' });
      const inode = (n) => 1000 + [...new Set(st.fs.values())].indexOf(n);
      const node1 = (p) => st.fs.get(p) ?? get(st, p);
      const bytes = (n) => (n.t === 'd' ? 4096 : n.size ?? n.c.length);
      const long = o.l || o.n;
      const mark = (n) => (n.t === 'd' && (o.F || o.p) ? '/' : o.F && n.t === 'l' && !long ? '@' : o.F && n.t === 'f' && n.mode & 0o111 ? '*' : '');
      // rows: [path, name to show]. A long list on a blade has the total line and even columns of the real tool.
      const show = (rows, total) => {
        const cells = rows.map(([p, name]) => {
          const n = node1(p);
          const links = n.t === 'd' ? 2 : [...st.fs.values()].filter((x) => x === n).length;
          return { n, name: `${name}${mark(n)}${long && n.t === 'l' ? ` -> ${n.c}` : ''}`, cols: [String(links), n.own, n.grp, o.h ? human(bytes(n)) : String(bytes(n))] };
        });
        if (!long) {
          const names = cells.map(({ n, name }) => (o.i ? `${inode(n)} ${name}` : name));
          return st.tty && !o[1] && names.length ? `${names.join('  ')}\n` : lines(names);
        }
        const wide = [0, 1, 2, 3].map((i) => (st.host ? Math.max(0, ...cells.map((c) => c.cols[i].length)) : i === 3 ? 5 : 0));
        const blocks = cells.reduce((sum, { n }) => sum + (n.t === 'l' || n.t === 'c' ? 0 : Math.ceil(bytes(n) / 4096) * 4), 0);
        return (st.host && total ? `total ${o.h ? human(blocks * 1024) : blocks}\n` : '') + lines(cells.map(({ n, name, cols }) => `${o.i ? `${inode(n)} ` : ''}${modeText(n)} ${cols[0].padStart(wide[0])} ${cols[1].padEnd(wide[1])} ${cols[2].padEnd(wide[2])} ${cols[3].padStart(wide[3])} ${st.host?.date ?? 'Jan 10 09:00'} ${name}`));
      };
      const list = (d) => {
        const c = children(st, d).filter((p) => o.a || o.A || !base(p).startsWith('.')).map((p) => [p, base(p)]);
        if (o.S) c.sort((x, y) => bytes(node1(y[0])) - bytes(node1(x[0])));
        if (o.r) c.reverse();
        return show([...(o.a ? [[d, '.'], [parent(d), '..']] : []), ...c], true);
      };
      const names = rest.length ? rest : ['.'];
      let err = '';
      let code = 0;
      const files = [];
      const dirs = [];
      for (const name of names) {
        try {
          const p = need(st, name, 'ls', 'access');
          if (!isDir(st, p) || o.d || (long && st.fs.get(p)?.t === 'l' && !name.endsWith('/'))) files.push([p, name]);
          else dirs.push([real(st, p), name]);
        } catch (e) { if (!(e instanceof ShellError)) throw e; err += `${e.message}\n`; code = e.code; }
      }
      const parts = files.length ? [show(files, false)] : [];
      for (const [d, name] of dirs) {
        if (o.R) parts.push(tree(st, d).filter((x) => st.fs.get(x).t === 'd').map((x) => `${name}${x.slice(d.length)}:\n${list(x)}`).join('\n'));
        else parts.push((names.length > 1 ? `${name}:\n` : '') + list(d));
      }
      return { out: parts.join('\n'), err, code };
    },
    cp: (st, a) => { const { o, rest } = opt('cp', a, 'rRapfvndbPiuT', 't', { recursive: 'r', archive: 'a', preserve: 'p', verbose: 'v', 'no-clobber': 'n', force: 'f', 'target-directory': 't', backup: 'b' }); return copyMove(st, 'cp', a, o, rest); },
    mv: (st, a) => { const { o, rest } = opt('mv', a, 'fvnbiuT', 't', { verbose: 'v', 'no-clobber': 'n', force: 'f', 'target-directory': 't', backup: 'b' }); return copyMove(st, 'mv', a, o, rest); },
    rm(st, args) {
      const { o, rest } = opt('rm', args, 'rRfvid', '', { recursive: 'r', force: 'f', verbose: 'v', dir: 'd' });
      if (!rest.length && !o.f) return no('rm: missing operand');
      return each(rest, (name) => {
        const p = abs(st, name);
        const n = st.fs.get(p) ?? (st.fs.has(real(st, p)) ? st.fs.get(real(st, p)) : null);
        if (!n) { if (o.f) return ''; throw new ShellError(`rm: cannot remove '${name}': No such file or directory`); }
        if (n.t === 'd' && !(o.r || o.R || (o.d && !children(st, p).length))) throw new ShellError(`rm: cannot remove '${name}': Is a directory`);
        if (p === '/' || st.cwd === p) throw new ShellError(`rm: refusing to remove '${name}'`);
        for (const x of tree(st, st.fs.has(p) ? p : real(st, p))) st.fs.delete(x);
        return '';
      });
    },
    mkdir(st, args) {
      const { o, rest } = opt('mkdir', args, 'pv', 'm', { parents: 'p', mode: 'm', verbose: 'v' });
      if (!rest.length) return no('mkdir: missing operand');
      return each(rest, (name) => {
        const p = real(st, abs(st, name));
        if (st.fs.has(p)) { if (o.p && isDir(st, p)) return ''; throw new ShellError(`mkdir: cannot create directory '${name}': File exists`); }
        const make = (d) => { if (st.fs.has(d)) return; make(parent(d)); st.fs.set(d, node('d', 0o777 & ~st.umask)); };
        if (!isDir(st, parent(p)) && !o.p) throw new ShellError(`mkdir: cannot create directory '${name}': No such file or directory`);
        make(p);
        if (o.m) st.fs.get(p).mode = newMode(o.m, 0o777, true, st.umask);
        return '';
      });
    },
    rmdir(st, args) {
      const { o, rest } = opt('rmdir', args, 'p', '', { parents: 'p' });
      return each(rest, (name) => {
        const gone = o.p ? name.split('/').map((x, i, l) => l.slice(0, l.length - i).join('/')).filter(Boolean) : [name];
        for (const g of gone) {
          const p = need(st, g, 'rmdir', 'remove');
          if (!isDir(st, p)) throw new ShellError(`rmdir: failed to remove '${g}': Not a directory`);
          if (children(st, p).length) throw new ShellError(`rmdir: failed to remove '${g}': Directory not empty`);
          st.fs.delete(p);
        }
        return '';
      });
    },
    touch(st, args) {
      const { rest } = opt('touch', args, 'camh', 'drt', {});
      return each(rest, (n) => { if (!get(st, abs(st, n))) writeFile(st, n, '', false, 'touch'); });
    },
    ln(st, args) {
      const { o, rest } = opt('ln', args, 'sfvnr', '', { symbolic: 's', force: 'f' });
      if (!rest.length) return no('ln: missing file operand');
      const dest = rest.length > 1 ? rest.pop() : '.';
      const into = isDir(st, abs(st, dest)) && !(o.n && st.fs.get(abs(st, dest)).t === 'l');
      return each(rest, (src) => {
        const to = into ? `${real(st, abs(st, dest))}/${base(src)}` : abs(st, dest);
        if (st.fs.has(to)) { if (!o.f) throw new ShellError(`ln: failed to create ${o.s ? 'symbolic' : 'hard'} link '${into ? `${dest}/${base(src)}` : dest}': File exists`); st.fs.delete(to); }
        if (!isDir(st, parent(to))) throw new ShellError(`ln: failed to create link '${dest}': No such file or directory`);
        if (o.s) { st.fs.set(to, node('l', 0o777, { c: src })); return ''; }
        const n = st.fs.get(need(st, src, 'ln', 'access').replace(/^$/, '/'));
        if (n.t === 'd') throw new ShellError(`ln: ${src}: hard link not allowed for directory`);
        st.fs.set(to, n);
        return '';
      });
    },
    readlink: (st, args) => { const { o, rest } = opt('readlink', args, 'fe', '', {}); return each(rest, (n) => { const x = st.fs.get(abs(st, n)); if (o.f || o.e) return `${real(st, abs(st, n))}\n`; if (x?.t !== 'l') throw new ShellError(''); return `${x.c}\n`; }); },
    chmod(st, args) {
      // "-x" and similar are modes here, not options.
      const recursive = args.some((a) => /^(-[Rv]+|--recursive)$/.test(a));
      const [mode, ...names] = args.filter((a) => !/^(-[Rv]+|--recursive|--)$/.test(a));
      if (!names.length) return no(mode ? `chmod: missing operand after '${mode}'` : 'chmod: missing operand');
      return each(names, (name) => {
        const p = real(st, need(st, name, 'chmod', 'access'));
        for (const x of recursive ? tree(st, p) : [p]) { const n = st.fs.get(x); if (n.t !== 'l') n.mode = newMode(mode, n.mode, n.t === 'd', st.umask); }
        return '';
      });
    },
    chown: (st, a) => owner(st, 'chown', a), chgrp: (st, a) => owner(st, 'chgrp', a),
    umask(st, args) {
      const sym = args[0] === '-S';
      const v = args[sym ? 1 : 0];
      if (v === undefined) return ok(sym ? `${['u', 'g', 'o'].map((w, i) => `${w}=${['r', 'w', 'x'].filter((x, k) => !(st.umask >> (6 - 3 * i) & (4 >> k))).join('')}`).join(',')}\n` : `${st.umask.toString(8).padStart(4, '0')}\n`);
      if (/^[0-7]{1,4}$/.test(v)) st.umask = parseInt(v, 8);
      else st.umask = 0o777 & ~newMode(v, 0o777 & ~st.umask, false, 0);
      return ok();
    },
    export(st, args) {
      if (!args.length || args[0] === '-p') return ok(lines([...st.exported].sort().filter((v) => st.vars[v] !== undefined).map((v) => `declare -x ${v}="${st.vars[v]}"`)));
      if (args[0] === '-n') { args.slice(1).forEach((n) => st.exported.delete(n)); return ok(); }
      return each(args, (a) => { const [n, ...v] = a.split('='); if (!/^[A-Za-z_]\w*$/.test(n)) throw new ShellError(`bash: export: \`${a}': not a valid identifier`); if (a.includes('=')) st.vars[n] = v.join('='); st.exported.add(n); });
    },
    unset(st, args) { const f = args[0] === '-f'; for (const n of args.filter((a) => !/^-[fv]$/.test(a))) { if (f || !(n in st.vars)) delete st.funcs[n]; if (!f) { delete st.vars[n]; st.exported.delete(n); } } return ok(); },
    env(st, args, input) {
      const inner = fork(st);
      let a = [...args];
      if (a[0] === '-i' || a[0] === '-') { inner.vars = {}; inner.exported = new Set(); a = a.slice(1); }
      while (a[0] === '-u') { delete inner.vars[a[1]]; a = a.slice(2); }
      while (a[0]?.includes('=')) { const [n, ...v] = a.shift().split('='); inner.vars[n] = v.join('='); inner.exported.add(n); }
      return a.length ? invoke(inner, a, input) : ok(lines([...inner.exported].filter((v) => inner.vars[v] !== undefined).map((v) => `${v}=${inner.vars[v]}`)));
    },
    set(st, args) {
      if (!args.length) return ok(lines(Object.keys(st.vars).sort().map((v) => `${v}=${st.vars[v]}`)));
      if (args[0] === '--') st.args = [st.args[0], ...args.slice(1)];
      return ok();
    },
    alias(st, args) {
      if (!args.length) return ok(lines(Object.keys(st.aliases).sort().map((a) => `alias ${a}='${st.aliases[a]}'`)));
      return each(args, (a) => { const at = a.indexOf('='); if (at < 1) { if (!st.aliases[a]) throw new ShellError(`bash: alias: ${a}: not found`); return `alias ${a}='${st.aliases[a]}'\n`; } st.aliases[a.slice(0, at)] = a.slice(at + 1); return ''; });
    },
    unalias(st, args) { if (args[0] === '-a') st.aliases = {}; return each(args.filter((a) => a !== '-a'), (a) => { if (!st.aliases[a]) throw new ShellError(`bash: unalias: ${a}: not found`); delete st.aliases[a]; }); },
    type(st, args) { return each(args, (a) => { if (st.aliases[a]) return `${a} is aliased to \`${st.aliases[a]}'\n`; if (st.funcs[a]) return `${a} is a function\n`; if (BUILTINS.has(a) || ['echo', 'pwd', 'test', '[', 'read', 'type', 'exit'].includes(a)) return `${a} is a shell builtin\n`; if (Object.hasOwn(COMMANDS, a) || st.host?.knows(a)) return `${a} is ${st.host?.where(a) ?? `/usr/bin/${a}`}\n`; throw new ShellError(`bash: type: ${a}: not found`); }); },
    which: (st, args) => each(args, (a) => { if (!(Object.hasOwn(COMMANDS, a) || st.host?.knows(a)) || BUILTINS.has(a)) throw new ShellError(''); return `${st.host?.where(a) ?? `/usr/bin/${a}`}\n`; }),
    test: (st, a) => test(st, a), '[': (st, a) => (a.at(-1) === ']' ? test(st, a.slice(0, -1), '[') : no("bash: [: missing `]'", 2)),
    '[[': (st, a) => (a.at(-1) === ']]' ? test(st, a.slice(0, -1), '[[') : no("bash: [[: missing `]]'", 2)),
    exit(st, [c]) { throw new Flow('exit', c === undefined ? st.status : Number(c) & 255); },
    return(st, [c]) { throw new Flow('return', c === undefined ? st.status : Number(c) & 255); },
    break(st) { if (st.loops) throw new Flow('break'); return { ...ok(), err: "bash: break: only meaningful in a `for', `while', or `until' loop\n" }; },
    continue(st) { if (st.loops) throw new Flow('continue'); return { ...ok(), err: "bash: continue: only meaningful in a `for', `while', or `until' loop\n" }; },
    shift(st, [k = '1']) { st.args.splice(1, Number(k)); return ok(); },
    local: (st, a) => COMMANDS.readonly(st, a),
    readonly(st, args) { for (const a of args) { const [n, ...v] = a.split('='); if (a.includes('=')) st.vars[n] = v.join('='); } return ok(); },
    eval: (st, a, i) => execText(st, a.join(' '), i),
    source(st, [f, ...args], input) { if (!f) return no('bash: source: filename argument required', 2); const t = readFile(st, f, 'bash'); return args.length ? callWith(st, st.args[0], args, () => execText(st, t, input)) : execText(st, t, input); },
    '.': (st, a, i) => COMMANDS.source(st, a, i),
    bash(st, args, input) {
      if (args[0] === '-c') return runScript(st, args[2] ?? 'bash', args.slice(3), args[1] ?? '', input);
      const [f, ...rest] = args.filter((a, i) => i || !/^-[xev]+$/.test(a));
      if (!f) return ok();
      return runScript(st, f, rest, readFile(st, f, 'bash'), input);
    },
    sh: (st, a, i) => COMMANDS.bash(st, a, i),
    exec: (st, a, i) => { const r = invoke(st, a, i); return { ...r, flow: new Flow('exit', r.code) }; },
    seq(st, args) { const n = args.map(Number); if (!n.length || n.some(Number.isNaN)) return no('seq: invalid argument'); const [a, s, b] = n.length === 1 ? [1, 1, n[0]] : n.length === 2 ? [n[0], 1, n[1]] : n; const out = []; for (let x = a; s > 0 ? x <= b : s < 0 && x >= b; x += s) { out.push(x); if (out.length > 2000) break; } return ok(lines(out)); },
    tee(st, args, input) { const { o, rest } = opt('tee', args, 'ai', '', { append: 'a' }); const r = each(rest, (n) => writeFile(st, n, input, o.a, 'tee')); return { ...r, out: input }; },
    xargs(st, args, input) {
      const own = [];
      while (args[0]?.startsWith('-')) { own.push(args[0]); if (/^-[InLdP]$/.test(args[0])) own.push(args[1]); args = args.slice(/^-[InLdP]$/.test(args[0]) ? 2 : 1); }
      const { o } = opt('xargs', own, '0rt', 'InLdP', {});
      const cmd = args.length ? args : ['echo'];
      const words = o.I ? split(input) : (input.match(/'[^']*'|"[^"]*"|[^\s'"]+/g) || []).map((w) => w.replace(/^(['"])(.*)\1$/, '$2'));
      const groups = [];
      if (o.I) words.forEach((w) => groups.push(cmd.map((c) => c.replaceAll(o.I, w))));
      else { const size = Number(o.n ?? o.L ?? (words.length || 1)); for (let i = 0; i < Math.max(words.length, o.r ? 0 : 1); i += size) groups.push([...cmd, ...words.slice(i, i + size)]); }
      const acc = ok();
      for (const g of groups) { const r = invoke(st, g, ''); acc.out += r.out; acc.err += r.err; if (r.code) acc.code = 123; }
      return acc;
    },
    basename: (st, [p = '', ext = '']) => { const b = base(p); return ok(`${ext && b.endsWith(ext) && b !== ext ? b.slice(0, -ext.length) : b}\n`); },
    dirname: (st, [p = '']) => ok(`${p.includes('/') ? parent(p.replace(/\/+$/, '')) : '.'}\n`),
    expr: (st, a) => { const v = arith(st, a.join(' ')); return { out: `${v}\n`, err: '', code: v === '0' ? 1 : 0 }; },
    tar: (st, a, i) => tar(st, [...a], i),
    gzip: compressor('gzip', 'gzip'), gunzip: compressor('gzip', 'gunzip'), zcat: compressor('gzip', 'zcat'),
    bzip2: compressor('bzip2', 'bzip2'), bunzip2: compressor('bzip2', 'bunzip2'), bzcat: compressor('bzip2', 'bzcat'),
    xz: compressor('xz', 'xz'), unxz: compressor('xz', 'unxz'), xzcat: compressor('xz', 'xzcat'),
    file: (st, args) => each(args, (n) => { const p = need(st, n, 'file'); const x = st.fs.get(p); const u = unpack(x.c); return `${n}: ${x.t === 'd' ? 'directory' : x.t === 'l' ? `symbolic link to ${x.c}` : u ? `${u.kind === 'xz' ? 'XZ' : u.kind} compressed data` : x.c.startsWith('\u0000tar') ? 'POSIX tar archive (GNU)' : !x.c ? 'empty' : x.c.startsWith('#!') ? 'Bourne-Again shell script, ASCII text executable' : 'ASCII text'}\n`; }),
    whoami: (st) => ok(`${st.vars.USER}\n`), sleep: () => ok(), clear: () => ok(), sync: () => ok(),
    less: (st, a, i) => COMMANDS.cat(st, a, i), more: (st, a, i) => COMMANDS.cat(st, a, i),
    stat: (st, args) => { const { o, rest } = opt('stat', args, 'L', 'c', { format: 'c' }); return each(rest, (n) => { const p = need(st, n, 'stat', 'statx'); const x = st.fs.get(p); const v = { a: x.mode.toString(8), A: modeText(x), U: x.own, G: x.grp, n, s: String(x.size ?? x.c.length), h: String([...st.fs.values()].filter((y) => y === x).length) }; return o.c ? `${o.c.replace(/%([aAUGnsh])/g, (m, k) => v[k])}\n` : `  File: ${n}\n  Size: ${v.s}  Links: ${v.h}\nAccess: (${v.a.padStart(4, '0')}/${v.A})  Uid: ${v.U}  Gid: ${v.G}\n`; }); },
    history: () => ok('    1  history\n'),
    help: () => ok('Drill shell: files, text filters, pipes, redirection, variables, loops and tests all work. Admin tools do not.\n'),
  };

  function headTail(st, cmd, args, input) {
    args = args.map((a, i) => (/^-\d+$/.test(a) && !/^-[nc]$/.test(args[i - 1]) ? `-n${a.slice(1)}` : a));
    const { o, rest } = opt(cmd, args, 'qvf', 'nc', { lines: 'n', bytes: 'c', quiet: 'q', follow: 'f' });
    const src = sources(st, cmd, rest, input);
    const spec = o.c ?? o.n ?? '10';
    const m = spec.match(/^([-+]?)(\d+)$/);
    if (!m) throw new ShellError(`${cmd}: invalid number of lines: '${spec}'`);
    const k = Number(m[2]);
    const cut = (list) => (cmd === 'head' ? (m[1] === '-' ? list.slice(0, Math.max(list.length - k, 0)) : list.slice(0, k)) : m[1] === '+' ? list.slice(Math.max(k - 1, 0)) : k ? list.slice(-k) : []);
    const show = (t) => cut(o.c ? [...t] : t.split(/(?<=\n)/).filter(Boolean)).join('');
    return { out: src.got.map((g, i) => ((src.got.length > 1 && !o.q) || o.v ? `${i ? '\n' : ''}==> ${g.name} <==\n` : '') + show(g.text)).join(''), err: src.err, code: src.code };
  }

  const KNOWN_USERS = ['root', 'lab', 'ana', 'ben', 'mika'];
  const KNOWN_GROUPS = ['root', 'lab', 'web', 'dba', 'ops'];
  function owner(st, cmd, args) {
    const { o, rest } = opt(cmd, args, 'Rvh', '', { recursive: 'R', verbose: 'v' });
    const [spec, ...names] = rest;
    if (!names.length) return no(spec ? `${cmd}: missing operand after '${spec}'` : `${cmd}: missing operand`);
    const m = cmd === 'chgrp' ? [spec, '', ':', spec] : spec.match(/^([\w-]*)([:.]?)([\w-]*)$/);
    if (!m || (m[1] && !(st.host?.users() ?? KNOWN_USERS).includes(m[1]))) return no(`${cmd}: invalid user: '${spec}'`);
    if (m[3] && !(st.host?.groups() ?? KNOWN_GROUPS).includes(m[3])) return no(`${cmd}: invalid group: '${cmd === 'chgrp' ? m[3] : spec}'`);
    return each(names, (name) => {
      const p = real(st, need(st, name, cmd, 'access'));
      for (const x of o.R ? tree(st, p) : [p]) { const n = st.fs.get(x); if (m[1]) n.own = m[1]; if (m[3] || (m[2] && m[1])) n.grp = m[3] || m[1]; }
      return '';
    });
  }

  // A copy that can be changed freely. Hard links stay links.
  function clone(st) {
    const twin = new Map();
    const copy = (n) => { if (!twin.has(n)) twin.set(n, { ...n }); return twin.get(n); };
    return { ...fork(st), fs: new Map([...st.fs].map(([p, n]) => [p, copy(n)])) };
  }

  // Runs one typed line. Returns stdout, stderr and what a terminal would show.
  function run(st, line) {
    st.steps = 0;
    st.depth = 0;
    st.loops = 0;
    try {
      const r = execText(st, line, '');
      st.status = r.flow?.value ?? r.code;
      return { out: r.out, err: r.err, code: st.status, tty: r.out + r.err };
    } catch (e) {
      const text = e instanceof ShellError ? e.message : e instanceof RangeError ? 'The lab stopped a command that nested too deeply.' : null;
      if (text === null) throw e;
      st.status = /syntax error near|unexpected EOF/.test(text) ? 2 : 1;
      return { out: '', err: `${text}\n`, code: st.status, tty: `${text}\n` };
    }
  }

  // Runs the parts of a typed line one after the other, so that the caller can look at the result between them.
  // after(result) gets { out, err, code } and stops the line by returning true.
  function runItems(st, line, after) {
    Object.assign(st, { steps: 0, depth: 1, loops: 0 });
    try {
      const { items } = parse(line);
      for (const item of items) {
        if ((item.join === '&&' && st.status !== 0) || (item.join === '||' && st.status === 0)) continue;
        const r = exec(st, item.cmd, '');
        st.status = r.flow?.value ?? r.code;
        if (after({ out: r.out, err: r.err, code: st.status }) || r.flow) return;
      }
    } catch (e) {
      const text = e instanceof ShellError ? e.message : e instanceof RangeError ? 'The lab stopped a command that nested too deeply.' : null;
      if (text === null) throw e;
      st.status = /syntax error near|unexpected EOF/.test(text) ? 2 : 1;
      after({ out: '', err: `${text}\n`, code: st.status, lab: /^(The|This) lab/.test(text) });
    }
  }

  window.RackSandbox = { create, clone, run, runItems, invoke, real, isDir, tree, modeText, Flow, has: (name) => Object.hasOwn(COMMANDS, name) || name === 'read', snapshot, toRegex, fillIn, ShellError, abs, get, commands: () => Object.keys(COMMANDS), KNOWN_USERS, KNOWN_GROUPS };
})();
