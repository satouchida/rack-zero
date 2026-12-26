// Drills: short practice for one exam objective each. The data is in game/drills/, the shell in sandbox.js, the editor in vi.js.
//
// Every drill has: id ("objective/name"), kind, ask, hints (idea, then syntax with blanks), why (the lesson), and
// traps: [pattern, message] for common mistakes. The kinds:
//   shell    start (files), setup, solve and also (right answers), check: "out" (output), "sorted" (output in any order),
//            "files", "both", or { probe } (a command whose output must match). The typed line really runs.
//   command  accept: admin commands that cannot run here. "a|b" are alternatives, "?x" may be left out.
//   fact     accept: a short typed answer or, with line: true, one line of a configuration file.
//   regex    yes / no: lines the pattern must and must not find. vi: text, goal, solve (keys).
//   choice   options: [text, reason]. The first one is right. The screen shuffles them.
(() => {
  const BOX = window.RackSandbox;
  const VI = window.RackVi;
  const ALL = window.RACK_DRILLS;
  const byId = new Map(ALL.map((d) => [d.id, d]));
  const objectiveOf = (d) => d.id.split('/')[0];
  const CATALOG = ALL.map((d) => ({ item: d.id, objectives: [objectiveOf(d)] }));

  // ---- Typed commands -------------------------------------------------------------

  // Options that take a value, and long names for short options. Other commands are compared word by word.
  const SYNTAX = {
    useradd: ['scdgGuek', { 'create-home': 'm', shell: 's', comment: 'c', 'home-dir': 'd', home: 'd', gid: 'g', groups: 'G', uid: 'u' }],
    usermod: ['scdgGuel', { append: 'a', groups: 'G', gid: 'g', lock: 'L', unlock: 'U', login: 'l', shell: 's' }],
    userdel: ['', { remove: 'r', force: 'f' }],
    groupadd: ['g', { gid: 'g' }], gpasswd: ['adM', { add: 'a', delete: 'd' }], passwd: ['nxwi', { lock: 'l', unlock: 'u', delete: 'd', expire: 'e' }],
    chage: ['dEImMW', { lastday: 'd', expiredate: 'E', inactive: 'I', mindays: 'm', maxdays: 'M', warndays: 'W', list: 'l' }],
    journalctl: ['upb', { unit: 'u', priority: 'p', boot: 'b', follow: 'f' }],
    lspci: ['s', {}], modprobe: ['', { remove: 'r' }], ldconfig: ['', {}], lpr: ['P#', {}], lprm: ['P', {}],
    dpkg: ['', { search: 'S', listfiles: 'L', status: 's', install: 'i', purge: 'P' }], 'dpkg-query': ['', { search: 'S' }],
    rpm: ['', { query: 'q', file: 'f', verify: 'V', package: 'p', list: 'l' }],
    mount: ['ot', { types: 't', options: 'o', 'read-only': 'r' }], du: ['d', { summarize: 's', 'human-readable': 'h', 'max-depth': 'd' }],
    'mkfs.ext4': ['L', {}], mkfs: ['tL', { type: 't' }], mke2fs: ['tL', {}], tune2fs: ['cCiL', {}], fuser: ['kn', { mount: 'm', user: 'u', verbose: 'v' }],
    ss: ['f', { tcp: 't', listening: 'l', numeric: 'n', processes: 'p', udp: 'u' }], logger: ['pt', { priority: 'p', tag: 't' }],
    gpg: ['ruo', { encrypt: 'e', recipient: 'r', sign: 's', decrypt: 'd', symmetric: 'c' }], sha256sum: ['', { check: 'c' }],
    'grub-mkconfig': ['o', { output: 'o' }], systemctl: ['', { all: 'a' }], 'ssh-keygen': ['tfC', {}], at: ['f', {}], hwclock: ['', {}], 'apt-get': ['', {}], ln: ['', { symbolic: 's', force: 'f' }],
  };

  // Words of a command line without quotes. Operators such as | and > are words of their own.
  function words(text) {
    const out = [];
    let cur = null;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (c === '"' || c === "'") {
        const end = text.indexOf(c, i + 1);
        if (end < 0) return null;
        cur = (cur ?? '') + text.slice(i + 1, end);
        i = end;
      } else if (/\s/.test(c)) { if (cur !== null) out.push(cur); cur = null; } else if (/[|&;<>]/.test(c)) {
        if (cur !== null) out.push(cur);
        cur = null;
        const op = text.slice(i).match(/^(\|\||&&|>>|<<<|<<|[|&;<>])/)[0];
        out.push({ op });
        i += op.length - 1;
      } else if (c === '\\' && i + 1 < text.length) cur = (cur ?? '') + text[++i];
      else cur = (cur ?? '') + c;
    }
    if (cur !== null) out.push(cur);
    return out;
  }

  // Accepted forms use | inside a word for alternatives, so they are split at spaces first.
  const pattern = (text) => (text.match(/(?:"[^"]*"|[^\s"])+/g) || []).map((w) => (/^(\|\||&&|>>|[|&;<>])$/.test(w) ? { op: w } : w.replace(/"/g, '')));

  const plainName = (w) => (typeof w === 'string' ? w.replace(/^\/(usr\/)?s?bin\//, '') : w);

  function tidy(list) {
    let l = [...list];
    if (l[0] === 'sudo') l = l.slice(1);
    l[0] = plainName(l[0]);
    if (/^(systemctl|journalctl)$/.test(l[0])) l = l.map((w) => (typeof w === 'string' ? w.replace(/\.service$/, '') : w));
    return l;
  }

  function split(list) {
    const [name, ...rest] = list;
    const [vals, long] = SYNTAX[name];
    const opts = [];
    const args = [];
    for (let i = 0; i < rest.length; i++) {
      const w = rest[i];
      if (typeof w !== 'string') return null;
      if (w.startsWith('--') && w.length > 2) {
        const [n, ...v] = w.slice(2).split('=');
        const k = long[n];
        if (k && vals.includes(k)) opts.push(`${k}=${v.length ? v.join('=') : rest[++i] ?? ''}`);
        else opts.push(k && !v.length ? k : w.slice(1));
      } else if (/^-[^-]/.test(w) && !/^-\d/.test(w)) {
        for (let j = 1; j < w.length; j++) {
          if (vals.includes(w[j])) { opts.push(`${w[j]}=${w.slice(j + 1) || (rest[++i] ?? '')}`); break; }
          opts.push(w[j]);
        }
      } else args.push(w);
    }
    return { opts: [...new Set(opts)].sort(), args };
  }

  const wordFits = (want, got, fold) => (typeof want !== 'string' || typeof got !== 'string' ? want?.op !== undefined && want.op === got?.op
    : want.split('|').some((w) => (fold ? w.toLowerCase() === got.toLowerCase() : w === got)));

  function listFits(want, got, fold) {
    if (!want.length) return !got.length;
    const [w, ...rest] = want;
    if (typeof w === 'string' && w.startsWith('?')) return (got.length > 0 && wordFits(w.slice(1), got[0], fold) && listFits(rest, got.slice(1), fold)) || listFits(rest, got, fold);
    return got.length > 0 && wordFits(w, got[0], fold) && listFits(rest, got.slice(1), fold);
  }

  function commandFits(d, form, typed) {
    const want = tidy(pattern(form));
    const got = tidy(typed);
    const known = Object.hasOwn(SYNTAX, want[0]) && !d.raw && [...want, ...got].every((w) => typeof w === 'string');
    if (!known) return d.anyOrder ? want.length === got.length && want[0] === got[0] && want.every((w) => got.some((g) => wordFits(w, g))) : listFits(want, got, d.anyCase);
    if (want[0] !== got[0]) return false;
    const [a, b] = [split(want), split(got)];
    return Boolean(a && b) && listFits(a.opts, b.opts) && listFits(a.args, b.args);
  }

  // ---- Shell drills ---------------------------------------------------------------

  function begin(d) {
    if (d.kind === 'vi') { const v = VI.create(d.text); if (d.begin) VI.type(v, d.begin); return v; }
    if (d.kind !== 'shell') return {};
    return { ...boxFor(d), typed: [] };
  }

  function boxFor(d, files = d.start || {}) {
    const st = BOX.create({ files });
    if (d.setup) BOX.run(st, d.setup);
    return st;
  }

  // The same task with other data, so that an answer that only prints the expected text does not pass.
  function otherFiles(d) {
    const files = {};
    for (const [name, v] of Object.entries(d.start || {})) {
      const text = typeof v === 'string' ? v : v.text;
      if (!text || text.startsWith('#!') || v.size) { files[name] = v; continue; }
      const lines = text.replace(/\n$/, '').split('\n').reverse();
      const next = `${[...lines, lines[0]].join('\n')}\n`;
      files[name] = typeof v === 'string' ? next : { ...v, text: next };
    }
    return { ...files, ...d.variant };
  }

  function outcome(d, st, result) {
    const sort = (t) => t.split('\n').map((l) => l.trimEnd()).sort().join('\n');
    const files = () => JSON.stringify([...BOX.snapshot(st)].sort());
    if (d.check === 'out') return result.out;
    if (d.check === 'sorted') return sort(result.out);
    if (d.check === 'files') return files();
    if (d.check === 'both') return result.out + files();
    const r = BOX.run(BOX.clone(st), d.check.probe);
    return r.out + (r.err ? '!' : '');
  }

  function wanted(d, files) {
    const st = boxFor(d, files);
    return outcome(d, st, BOX.run(st, d.solve));
  }

  function runShell(d, st, line) {
    const result = BOX.run(st, line);
    st.typed.push(line);
    if (outcome(d, st, result) !== wanted(d)) return { done: false, result };
    if (d.check === 'out' || d.check === 'sorted' || d.check.probe) {
      const files = otherFiles(d);
      const twin = boxFor(d, files);
      const last = st.typed.map((l) => BOX.run(twin, l)).at(-1);
      if (outcome(d, twin, last) !== wanted(d, files)) return { done: false, result, say: 'The result is right for these files, but your command gives a wrong answer when their content changes. Let the tools find the answer.' };
    }
    return { done: true, result };
  }

  // ---- Checking -------------------------------------------------------------------

  const trapFor = (d, text) => (d.traps || []).find(([re]) => re.test(text))?.[1];

  // input: a typed line, a regular expression, or the number of a choice. For vi the editor state itself is checked.
  function check(d, state, input = '') {
    const text = String(input).trim();
    if (d.kind === 'choice') {
      const [, why] = d.options[input];
      return { done: input === 0, say: why, final: true };
    }
    if (d.kind === 'shell') {
      const r = runShell(d, state, text);
      return { ...r, say: r.done ? '' : trapFor(d, text) || r.say || '' };
    }
    if (d.kind === 'vi') {
      if (!state.quit) return { done: false, say: '' };
      return state.file === d.goal ? { done: true, say: '' } : { done: false, again: true, say: state.file === d.text ? 'vi closed, but nothing was saved. The file is open again.' : 'The saved file is not right yet. It is open again as it was at the start.' };
    }
    if (d.kind === 'regex') return checkRegex(d, text);
    if (!text) return { done: false, say: 'Type an answer first.' };
    if (d.kind === 'command') {
      const typed = words(text);
      if (!typed) return { done: false, say: 'A quote is not closed.' };
      if (d.accept.some((f) => commandFits(d, f, typed))) return { done: true, say: '' };
      const own = text.replace(/^sudo\s+/, '').replace(/\s+/g, ' ');
      const names = new Set(d.accept.map((f) => tidy(pattern(f))[0]).flatMap((n) => n.split('|')));
      return { done: false, say: trapFor(d, own) || (names.has(tidy(typed)[0]) ? 'The command is right. Look again at the options and arguments.' : 'Another command does this job.') };
    }
    const clean = (t) => { const s = t.trim().replace(/\s+/g, ' '); const c = d.tight ? s.replace(/\s*:\s*/g, ':') : s; return d.anyCase ? c.toLowerCase() : c; };
    if (d.accept.some((a) => clean(a) === clean(text))) return { done: true, say: '' };
    return { done: false, say: trapFor(d, text.replace(/\s+/g, ' ')) || 'That is not it. Try again, or ask for a hint.' };
  }

  function checkRegex(d, text) {
    // "grep -E 'x'" is fine too: only the pattern counts.
    const src = text.replace(/^(?:e?grep)(?:\s+-E)?\s+/, '').replace(/^(['"])([\s\S]*)\1$/, '$2');
    let re;
    try {
      re = BOX.toRegex(src, { ere: d.ere });
    } catch (e) {
      return { done: false, say: `grep: ${e.message}` };
    }
    const lines = [...d.yes.map((l) => [l, true]), ...d.no.map((l) => [l, false])].map(([l, want]) => ({ line: l, want, found: Boolean(src) && re.test(l) }));
    const done = lines.every((l) => l.found === l.want);
    const missed = lines.filter((l) => l.want && !l.found).length;
    const extra = lines.filter((l) => !l.want && l.found).length;
    return { done, lines, say: done ? '' : trapFor(d, src) || [missed && `It misses ${missed} of the lines it should find.`, extra && `It also finds ${extra} it should not.`].filter(Boolean).join(' ') };
  }

  const answerOf = (d) => (d.kind === 'choice' ? d.options[0][0] : d.kind === 'command' ? d.accept[0].replace(/ \?\S+/g, '').replace(/([^\s"'|]+)(?:\|[^\s"'|]+)+/g, '$1') : d.solve ?? d.accept[0]);

  // ---- Choosing what to practise ---------------------------------------------------

  // topic: "due", "101", "102", "weak" or an objective such as "103.7". Most urgent first, objectives mixed.
  function plan(data, { topic, count = 10, today, seed }) {
    const P = window.RackProgress;
    const map = () => P.objectiveMap(data, CATALOG);
    const weak = topic === 'weak' ? P.weakest(map(), 5).map((o) => o.id) : [];
    const fits = {
      due: (d) => P.isDue(data, d.id, today), weak: (d) => weak.includes(objectiveOf(d)),
      101: (d) => Number(objectiveOf(d)) < 105, 102: (d) => Number(objectiveOf(d)) >= 105,
    }[topic] || ((d) => objectiveOf(d) === topic);
    const pool = P.orderFor(data, ALL.filter(fits).map((d) => d.id), today, seed);
    const list = [];
    // Take the first drill of an objective that did not come just before, so that topics alternate.
    while (pool.length && list.length < count) {
      const near = list.slice(-2).map((id) => id.split('/')[0]);
      const i = pool.findIndex((id) => !near.includes(id.split('/')[0]) && P.urgency(data, id, today) - P.urgency(data, pool[0], today) < 1);
      list.push(...pool.splice(Math.max(i, 0), 1));
    }
    return list;
  }

  window.RackDrills = { ALL, CATALOG, get: (id) => byId.get(id), objectiveOf, begin, check, answerOf, plan, words };
})();
