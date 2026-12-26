// Exam mode without the screens: reads the questions, builds an exam by LPI's weights, checks answers and adds up the result.
//
// Question format in game/exam/questions-*.js, one block per question under its objective ("# 103.1"):
//   ? name | question        + right option        - wrong option
//   > accepted typed answer || another one          = why, shown after the answer
// Two or more + lines make a "choose two" question. It counts only when exactly the right options are chosen.
(() => {
  const P = window.RackProgress;
  const VERSION = 1;
  const MINUTE = 60000;
  const KINDS = {
    mock: { name: 'Mock Exam', every: 1, minutes: 90 },
    short: { name: 'Short Exam', every: 3, minutes: 30 },
  };
  const SIZE = 10; // questions in one round of practice

  function parse(text) {
    const out = [];
    let objective = '';
    let q = null;
    for (const [n, line] of text.split('\n').entries()) {
      if (!line.trim()) continue;
      const mark = line[0];
      const rest = line.slice(2).trim();
      if (line[1] !== ' ' || !rest) throw new Error(`Exam question line ${n}: ${line}`);
      if (mark === '#') objective = rest;
      else if (mark === '?') {
        const cut = rest.indexOf(' | ');
        q = { id: `exam-${objective}/${rest.slice(0, cut)}`, objective, exam: Number(objective.slice(0, 3)) <= 104 ? '101' : '102', text: rest.slice(cut + 3), options: [], accept: [], why: '' };
        out.push(q);
      } else if (mark === '+' || mark === '-') q.options.push({ text: rest, right: mark === '+' });
      else if (mark === '>') q.accept = rest.split(' || ').map((x) => x.trim());
      else if (mark === '=') q.why = rest;
      else throw new Error(`Exam question line ${n}: ${line}`);
    }
    for (const x of out) x.kind = x.accept.length ? 'typed' : x.options.filter((o) => o.right).length > 1 ? 'many' : 'one';
    return out;
  }

  const ALL = (window.RACK_EXAM_TEXT || []).flatMap(parse);
  const BY_ID = new Map(ALL.map((q) => [q.id, q]));
  const get = (id) => BY_ID.get(id);

  // ---- Answers --------------------------------------------------------------------

  // An answer is a list of option numbers, or the typed text. Extra spaces and a leading sudo do not matter, upper and lower case do.
  const tidy = (text) => String(text).trim().replace(/\s+/g, ' ').replace(/^sudo /, '');
  const isEmpty = (answer) => answer === undefined || answer === null || (typeof answer === 'string' ? !answer.trim() : !answer.length);
  function isRight(q, answer) {
    if (isEmpty(answer)) return false;
    if (q.kind === 'typed') return typeof answer === 'string' && q.accept.some((a) => tidy(a) === tidy(answer));
    return Array.isArray(answer) && q.options.every((o, i) => o.right === answer.includes(i));
  }

  // ---- Choosing questions ---------------------------------------------------------

  function random(seed) {
    let s = seed >>> 0;
    return () => {
      s = (s + 0x6d2b79f5) >>> 0;
      let t = Math.imul(s ^ (s >>> 15), s | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function shuffle(list, rand) {
    const a = [...list];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  // New questions first, then missed ones, then those seen longest ago.
  function freshest(data, list, rand) {
    const rank = (q) => {
      const x = data.items[q.id];
      return !x ? -2 : x.last === 'missed' ? -1 : x.seen;
    };
    return shuffle(list, rand).map((q) => [rank(q), q]).sort((a, b) => a[0] - b[0]).map(([, q]) => q);
  }

  // LPI: one question for each weight point. The short exam takes every third point, starting at a random one.
  function planExam(data, { exam, kind, seed }) {
    const rand = random(seed);
    const points = P.OBJECTIVES.filter((o) => o.exam.startsWith(exam)).flatMap((o) => Array(o.weight).fill(o.id));
    const { every } = KINDS[kind];
    const from = Math.floor(rand() * every);
    const wanted = new Map();
    points.forEach((id, i) => { if (i % every === from) wanted.set(id, (wanted.get(id) || 0) + 1); });
    const picked = [...wanted].flatMap(([id, count]) => freshest(data, ALL.filter((q) => q.objective === id), rand).slice(0, count));
    return shuffle(picked, rand).map((q) => q.id);
  }

  const planPractice = (data, { objective, seed }) => freshest(data, ALL.filter((q) => q.objective === objective), random(seed)).slice(0, SIZE).map((q) => q.id);

  const dueQuestions = (data, today) => P.dueQuestions(data, today).filter((id) => BY_ID.has(id));

  // ---- One round ------------------------------------------------------------------

  // `ends` is a time on the clock, so a closed page does not stop the exam.
  function begin({ kind, exam = '', list, seed, now }) {
    const rand = random(seed ^ 0x5bd1e995);
    const order = {};
    for (const id of list) order[id] = shuffle(get(id).options.map((_, i) => i), rand);
    const timed = KINDS[kind];
    return { version: VERSION, kind, exam, list, order, answers: {}, flags: [], at: 0, started: now, ends: timed ? now + timed.minutes * MINUTE : 0 };
  }

  const timeLeft = (run, now) => Math.max(0, run.ends - now);
  const unanswered = (run) => run.list.filter((id) => isEmpty(run.answers[id]));

  function grade(run) {
    const rows = run.list.map((id) => ({ id, objective: get(id).objective, right: isRight(get(id), run.answers[id]), empty: isEmpty(run.answers[id]) }));
    const group = (keyOf) => {
      const groups = new Map();
      for (const r of rows) {
        const g = groups.get(keyOf(r)) || { key: keyOf(r), right: 0, total: 0 };
        g.total++;
        if (r.right) g.right++;
        groups.set(keyOf(r), g);
      }
      return [...groups.values()].sort((a, b) => a.key.localeCompare(b.key));
    };
    const right = rows.filter((r) => r.right).length;
    return { rows, right, total: rows.length, percent: Math.round(100 * right / rows.length), topics: group((r) => r.objective.slice(0, 3)), objectives: group((r) => r.objective) };
  }

  // A stored exam may be old or damaged. Anything that does not fit is thrown away.
  function restore(text) {
    try {
      const r = JSON.parse(text);
      const ok = r && r.version === VERSION && KINDS[r.kind] && ['101', '102'].includes(r.exam)
        && Array.isArray(r.list) && r.list.length > 0 && new Set(r.list).size === r.list.length && r.list.every((id) => BY_ID.has(id))
        && r.list.every((id) => Array.isArray(r.order?.[id]) && [...r.order[id]].sort((a, b) => a - b).join() === get(id).options.map((_, i) => i).join())
        && [r.started, r.ends].every(Number.isSafeInteger) && r.ends - r.started === KINDS[r.kind].minutes * MINUTE
        && Number.isInteger(r.at) && r.at >= 0 && r.at < r.list.length && r.answers && typeof r.answers === 'object' && Array.isArray(r.flags);
      if (!ok) return null;
      const answers = {};
      for (const id of r.list) {
        const a = r.answers[id];
        const fits = get(id).kind === 'typed' ? typeof a === 'string' : Array.isArray(a) && a.every((i) => get(id).options[i]);
        if (fits) answers[id] = a;
      }
      return { version: VERSION, kind: r.kind, exam: r.exam, list: r.list, order: r.order, answers, flags: r.flags.filter((id) => r.list.includes(id)), at: r.at, started: r.started, ends: r.ends };
    } catch {
      return null;
    }
  }

  window.RackExam = { KINDS, SIZE, ALL, parse, get, isEmpty, isRight, planExam, planPractice, dueQuestions, begin, timeLeft, unanswered, grade, restore };
})();
