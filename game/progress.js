// Learning progress, kept in this browser: what was practised, how it went, and when it should come back.
// Items are single incidents such as "K3/zombie". Objectives are the LPIC-1 objectives they belong to.
(() => {
  const KEY = 'rack-zero:progress';
  const VERSION = 1;
  // Days until the next review after 1, 2, 3, then 4 or more unaided fixes on separate review days.
  const INTERVALS = [1, 3, 7, 21];
  const STRONG = 3;

  // Objective numbers and weights are LPI's (exam version 5.0). The short names are ours.
  const OBJECTIVES = [
    ['101.1', 2, 'Hardware settings'], ['101.2', 3, 'Booting'], ['101.3', 3, 'Boot targets and services'],
    ['102.1', 2, 'Disk layout'], ['102.2', 2, 'Boot loader'], ['102.3', 1, 'Shared libraries'], ['102.4', 3, 'Debian packages'], ['102.5', 3, 'RPM packages'], ['102.6', 1, 'Virtual machines'],
    ['103.1', 4, 'Command line'], ['103.2', 2, 'Text filters'], ['103.3', 4, 'File management'], ['103.4', 4, 'Pipes and redirection'], ['103.5', 4, 'Processes and signals'], ['103.6', 2, 'Process priority'], ['103.7', 3, 'Regular expressions'], ['103.8', 3, 'Editing with vi'],
    ['104.1', 2, 'Partitions and filesystems'], ['104.2', 2, 'Disk space and checks'], ['104.3', 3, 'Mounting'], ['104.5', 3, 'Permissions and ownership'], ['104.6', 2, 'Links'], ['104.7', 2, 'Finding files'],
    ['105.1', 4, 'Shell environment'], ['105.2', 4, 'Shell scripts'],
    ['106.1', 2, 'X11'], ['106.2', 1, 'Desktops'], ['106.3', 1, 'Accessibility'],
    ['107.1', 5, 'Users and groups'], ['107.2', 4, 'Scheduled jobs'], ['107.3', 3, 'Locale and time zone'],
    ['108.1', 3, 'System time'], ['108.2', 4, 'Logging'], ['108.3', 3, 'Mail basics'], ['108.4', 2, 'Printing'],
    ['109.1', 4, 'Internet protocols'], ['109.2', 4, 'Network configuration'], ['109.3', 4, 'Network troubleshooting'], ['109.4', 2, 'DNS client'],
    ['110.1', 3, 'Security checks'], ['110.2', 3, 'Host security'], ['110.3', 4, 'Encryption'],
  ].map(([id, weight, name]) => ({ id, weight, name, exam: Number(id.slice(0, 3)) <= 104 ? '101-500' : '102-500' }));

  const MAX_EXAMS = 20;
  const empty = () => ({ app: 'rack-zero', version: VERSION, items: {}, objectives: {}, exams: [], lessons: {} });

  // Calendar days in the player's own time zone, so "tomorrow" means tomorrow and not 24 hours.
  const dayOf = (date = new Date()) => Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000);

  // outcome: "unaided" (fixed alone), "helped" (fixed after a hint, a button or a harmful command) or "missed".
  function record(data, { item, objectives, outcome, hints = 0 }, today) {
    const next = { ...data, items: { ...data.items }, objectives: { ...data.objectives } };
    const old = next.items[item] || { attempts: 0, unaided: 0, hints: 0, step: 0, due: today };
    let { step, due } = old;
    const early = today < old.due;
    // A retry before the review day cannot hide what went wrong: it still comes back first on that day.
    const last = early && (outcome === 'unaided' || old.last === 'missed') ? old.last : outcome;
    if (outcome !== 'unaided') {
      step = 0;
      due = today + 1;
    } else if (!early) {
      // Only a fix on or after the due day counts as remembering. Repeats on the same day do not.
      step = Math.min(old.step + 1, INTERVALS.length);
      due = today + INTERVALS[step - 1];
    }
    const good = outcome === 'unaided' ? 1 : 0;
    next.items[item] = { attempts: old.attempts + 1, unaided: old.unaided + good, hints: old.hints + hints, seen: today, last, step, due };
    for (const id of objectives) {
      const o = next.objectives[id] || { attempts: 0, unaided: 0, hints: 0 };
      next.objectives[id] = { attempts: o.attempts + 1, unaided: o.unaided + good, hints: o.hints + hints, seen: today };
    }
    return next;
  }

  // Lower comes first: missed, then helped, then due reviews, then new items, then items that are not due yet.
  function urgency(data, item, today) {
    const x = data.items[item];
    if (!x) return 3;
    if (x.due > today) return 4 + Math.min(x.due - today, 99) / 100;
    if (x.last === 'missed') return 0;
    if (x.last === 'helped') return 1;
    return 3 - Math.min(1 + today - x.due, 99) / 100;
  }

  // Finished mock exams, oldest first. One exam is known by the time it ended.
  const joinExams = (...lists) => [...new Map(lists.flat().map((x) => [x.at, x])).values()].sort((a, b) => a.at - b.at).slice(-MAX_EXAMS);
  const addExam = (data, entry) => ({ ...data, exams: joinExams(data.exams, [entry]) });

  // Lessons marked as read, with the day. Un-marking removes the entry.
  function readLesson(data, id, read, today) {
    const { [id]: _, ...lessons } = data.lessons;
    return { ...data, lessons: read ? { ...lessons, [id]: today } : lessons };
  }

  const isDue = (data, item, today) => Boolean(data.items[item]) && data.items[item].due <= today;

  function dueItems(data, items, today) {
    return items.filter((i) => isDue(data, i, today)).sort((a, b) => urgency(data, a, today) - urgency(data, b, today));
  }

  // Exam questions that went wrong at some time. They come back until they were right on four review days.
  const dueQuestions = (data, today) => dueItems(data, Object.keys(data.items).filter((id) => {
    const x = data.items[id];
    return id.startsWith('exam-') && x.unaided < x.attempts && x.step < INTERVALS.length;
  }), today);

  // Every item, most urgent first. The seed decides between equals, so new items still vary.
  function orderFor(data, items, today, seed) {
    const mix = (item) => [...item].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619), seed ^ 0x811c9dc5) >>> 0;
    return [...items].sort((a, b) => urgency(data, a, today) - urgency(data, b, today) || mix(a) - mix(b));
  }

  // One row per objective. `catalog` lists what the game can practise: [{ item, objectives }].
  function objectiveMap(data, catalog) {
    return OBJECTIVES.map((o) => {
      const items = catalog.filter((c) => c.objectives.includes(o.id)).map((c) => data.items[c.item]);
      const tried = data.objectives[o.id];
      const level = items.length && tried ? items.reduce((sum, x) => sum + Math.min(x?.step || 0, STRONG) / STRONG, 0) / items.length : 0;
      const status = !items.length ? 'none' : !tried ? 'new' : level >= 1 ? 'strong' : 'learning';
      return { ...o, items: items.length, level, status, attempts: tried?.attempts || 0, unaided: tried?.unaided || 0, hints: tried?.hints || 0, seen: tried?.seen };
    });
  }

  const weakest = (rows, count = 3) => rows.filter((r) => r.status === 'learning')
    .sort((a, b) => a.level - b.level || a.unaided / a.attempts - b.unaided / b.attempts || b.weight - a.weight).slice(0, count);

  // Imported files and stored data are both untrusted: keep only well-formed entries.
  const count = (v) => Number.isSafeInteger(v) && v >= 0 && v < 1e6;
  function clean(raw) {
    if (!raw || typeof raw !== 'object' || raw.app !== 'rack-zero' || raw.version !== VERSION) return null;
    const out = empty();
    for (const [key, x] of Object.entries(raw.items || {})) {
      if (/^[A-Za-z0-9.-]{1,20}\/[A-Za-z0-9.-]{1,40}$/.test(key) && x && [x.attempts, x.unaided, x.hints, x.seen, x.due].every(count)
        && x.unaided <= x.attempts && count(x.step) && x.step <= INTERVALS.length && ['unaided', 'helped', 'missed'].includes(x.last)) {
        const { attempts, unaided, hints, seen, last, step, due } = x;
        out.items[key] = { attempts, unaided, hints, seen, last, step, due };
      }
    }
    for (const o of OBJECTIVES) {
      const x = raw.objectives?.[o.id];
      if (x && [x.attempts, x.unaided, x.hints, x.seen].every(count) && x.unaided <= x.attempts) {
        out.objectives[o.id] = { attempts: x.attempts, unaided: x.unaided, hints: x.hints, seen: x.seen };
      }
    }
    const exams = Array.isArray(raw.exams) ? raw.exams.filter((x) => x && Number.isSafeInteger(x.at) && x.at > 0 && ['101', '102'].includes(x.exam)
      && ['mock', 'short'].includes(x.kind) && [x.right, x.total, x.minutes].every(count) && x.total > 0 && x.right <= x.total) : [];
    out.exams = joinExams(exams.map(({ at, exam, kind, right, total, minutes }) => ({ at, exam, kind, right, total, minutes })));
    for (const [id, day] of Object.entries(raw.lessons || {})) {
      if (/^1\d\d\.\d-\d$/.test(id) && count(day)) out.lessons[id] = day;
    }
    return out;
  }

  // Joins two copies without counting anything twice: the copy with more attempts wins, entry by entry.
  function merge(a, b) {
    const out = empty();
    for (const part of ['items', 'objectives']) {
      for (const key of new Set([...Object.keys(a[part]), ...Object.keys(b[part])])) {
        const x = a[part][key];
        const y = b[part][key];
        out[part][key] = !x ? y : !y ? x : y.attempts > x.attempts || (y.attempts === x.attempts && y.seen > x.seen) ? y : x;
      }
    }
    out.exams = joinExams(a.exams, b.exams);
    out.lessons = { ...a.lessons, ...b.lessons };
    return out;
  }

  function parse(text) {
    try {
      return clean(JSON.parse(text));
    } catch {
      return null;
    }
  }

  // Reads before every write, so two open tabs do not overwrite each other. Falls back to memory without storage.
  function store(storage) {
    let memory = empty();
    let saving = true;
    const load = () => {
      try {
        const text = storage().getItem(KEY);
        if (text !== null && saving) memory = parse(text) || memory;
      } catch {
        saving = false;
      }
      return memory;
    };
    const save = (data) => {
      memory = data;
      try {
        storage().setItem(KEY, JSON.stringify(data));
        saving = true;
      } catch {
        saving = false;
      }
      return data;
    };
    return {
      load,
      isSaving: () => saving,
      record: (entry, today = dayOf()) => save(record(load(), entry, today)),
      addExam: (entry) => save(addExam(load(), entry)),
      readLesson: (id, read, today = dayOf()) => save(readLesson(load(), id, read, today)),
      importText(text) {
        const data = parse(text);
        if (!data) return false;
        save(merge(load(), data));
        return true;
      },
      exportText: () => JSON.stringify(load(), null, 2),
    };
  }

  window.RackProgress = { OBJECTIVES, INTERVALS, dayOf, empty, record, addExam, readLesson, urgency, isDue, dueItems, dueQuestions, orderFor, objectiveMap, weakest, parse, merge, store, shared: store(() => window.localStorage) };
})();
