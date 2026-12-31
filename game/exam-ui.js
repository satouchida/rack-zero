// The exam page: start screen, one question at a time, result. It shares the saved progress with the game and nothing else.
(() => {
  const X = window.RackExam;
  const P = window.RackProgress;
  const store = P.shared;
  const view = document.getElementById('exam-view');
  const live = document.getElementById('exam-live');
  const dialog = document.getElementById('exam-dialog');
  const RUN_KEY = 'rack-zero:exam';
  const NAMES = new Map(P.OBJECTIVES.map((o) => [o.id, o]));
  const TOPICS = {
    101: 'System architecture', 102: 'Installation and packages', 103: 'GNU and Unix commands', 104: 'Devices and filesystems',
    105: 'Shells and scripts', 106: 'User interfaces and desktops', 107: 'Administrative tasks', 108: 'Essential system services', 109: 'Networking', 110: 'Security',
  };

  let run = null; // the round on the screen
  let exam = '101'; // the exam chosen on the start screen
  let timer = 0;
  let canStore = true;

  const el = (tag, attrs = {}, ...kids) => {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
      else if (v === true) e.setAttribute(k, '');
      else if (v !== false && v !== null && v !== undefined) e.setAttribute(k, v);
    }
    e.append(...kids.flat().filter((x) => x !== null && x !== undefined && x !== false));
    return e;
  };
  const button = (text, onclick, attrs = {}) => el('button', { type: 'button', onclick, ...attrs }, text);
  const big = (name, detail, onclick, attrs) => el('button', { type: 'button', onclick, ...attrs }, el('strong', {}, name), ' ', el('span', {}, detail));
  const steps = () => el('progress', { class: 'steps', max: run.list.length, value: run.at + 1, 'aria-hidden': 'true' });
  const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
  const newSeed = () => Math.floor(Math.random() * 2 ** 31);
  const isExam = () => Boolean(X.KINDS[run.kind]);

  function show(parts, { bar = false, focus } = {}) {
    live.textContent = '';
    view.classList.toggle('has-bar', bar);
    view.replaceChildren(...parts.filter(Boolean));
    window.scrollTo(0, 0);
    (focus || view).focus({ preventScroll: true });
  }

  // Storage can be full or switched off. The exam then goes on, but cannot be resumed after the page closes.
  function saveRun() {
    if (!isExam()) return;
    try { localStorage.setItem(RUN_KEY, JSON.stringify(run)); canStore = true; } catch { canStore = false; }
  }
  function savedRun() {
    try { return X.restore(localStorage.getItem(RUN_KEY)); } catch { return null; }
  }
  function forgetRun() {
    try { localStorage.removeItem(RUN_KEY); } catch { /* nothing stored */ }
  }

  function ask(title, body, ...actions) {
    document.getElementById('exam-dialog-title').textContent = title;
    document.getElementById('exam-dialog-body').replaceChildren(...body, el('div', { class: 'row' }, actions));
    if (!dialog.open) dialog.showModal();
  }
  const close = (then) => () => { dialog.close(); then?.(); };

  // ---- Start screen ---------------------------------------------------------------

  function home() {
    clearInterval(timer);
    run = null;
    const data = store.load();
    const due = X.dueQuestions(data, P.dayOf());
    const open = savedRun();
    const seen = X.ALL.filter((q) => data.items[q.id]).length;
    const heading = el('h1', { tabindex: '-1' }, 'Exam Mode');

    const select = el('select', { 'aria-label': 'Exam objective' });
    const fill = () => select.replaceChildren(...P.OBJECTIVES.filter((o) => o.exam.startsWith(exam)).map((o) => el('option', { value: o.id }, `${o.id} ${o.name}`)));
    fill();
    const pick = (id) => el('label', { class: 'option' }, el('input', { type: 'radio', name: 'exam', value: id, checked: exam === id, onchange: () => { exam = id; fill(); } }), el('span', {}, `Exam ${id}`));

    const start = (kind) => {
      const go = () => {
        const seed = newSeed();
        run = X.begin({ kind, exam, list: X.planExam(store.load(), { exam, kind, seed }), seed, now: Date.now() });
        saveRun();
        question();
      };
      if (!savedRun()) go();
      else ask('Start a new exam?', [el('p', {}, 'The exam that is still open will be deleted without a result.')], button('Start New Exam', close(go), { class: 'is-main' }), button('Cancel', close()));
    };

    const past = [...data.exams].reverse().slice(0, 5);
    // Two pages, side by side on an open foldable and below each other everywhere else.
    show([el('div', { class: 'page' },
      el('div', { class: 'head' }, heading, el('a', { class: 'home', href: 'index.html' }, 'Back to Start')),
      el('p', {}, 'Practise questions like those in the LPIC-1 exams.'),
      open && el('section', { class: 'card' },
        el('h2', {}, `Open: ${X.KINDS[open.kind].name}, exam ${open.exam}`),
        el('p', {}, `${plural(open.list.length - X.unanswered(open).length, 'answer')} of ${open.list.length}, ${X.timeLeft(open, Date.now()) ? `${plural(Math.ceil(X.timeLeft(open, Date.now()) / 60000), 'minute')} left. The clock keeps running.` : 'and the time is over.'}`),
        el('div', { class: 'row' }, button(X.timeLeft(open, Date.now()) ? 'Continue Exam' : 'See Result', () => { run = open; if (X.timeLeft(run, Date.now())) question(); else finish(true); }, { class: 'is-main' }))),
      el('fieldset', { class: 'choice' }, el('legend', {}, 'Which exam?'), el('div', {}, pick('101'), pick('102'))),
      el('section', { class: 'card' },
        el('h2', {}, 'Take an exam'),
        el('p', { class: 'note' }, 'Each objective gets as many questions as its weight, like in the real exam. You see the answers at the end.'),
        el('div', { class: 'row' },
          big('Mock Exam', '60 questions, 90 min', () => start('mock'), { class: open ? '' : 'is-main' }),
          big('Short Exam', '20 questions, 30 min', () => start('short'), {})))),
    el('div', { class: 'page' },
      el('section', { class: 'card' },
        el('h2', {}, 'Practise'),
        el('p', { class: 'note' }, `Up to ${X.SIZE} questions without a clock, with the answer after each one.`),
        el('div', { class: 'row' }, select, button('Practise This', () => practice(X.planPractice(store.load(), { objective: select.value, seed: newSeed() })))),
        due.length > 0 && el('div', { class: 'row' }, button(`Review Missed (${due.length} due)`, () => practice(due.slice(0, 20)))),
        el('p', { class: 'note' }, `${seen} of ${X.ALL.length} questions seen. A question you miss comes back the next day, then after 1, 3 and 7 days.`)),
      past.length > 0 && el('section', {},
        el('h2', {}, 'Your last exams'),
        el('ul', {}, past.map((x) => el('li', {}, `${new Date(x.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}: ${X.KINDS[x.kind].name} ${x.exam}, ${x.right} of ${x.total} right in ${plural(x.minutes, 'minute')}`)))),
      !store.isSaving() && el('p', {}, 'This browser is not saving progress. Reviews and open exams are lost when you close the page.'),
      el('h2', {}, 'About the questions'),
      el('p', { class: 'note' }, 'All questions are our own, written from the public LPIC-1 objectives. None are from the real exam, and nobody who writes the exam has reviewed them. The number of questions and the time follow lpi.org.'))], { focus: heading });
  }

  function practice(list) {
    run = X.begin({ kind: 'practice', list, seed: newSeed(), now: Date.now() });
    question();
  }

  // ---- One question ---------------------------------------------------------------

  const clockText = (ms) => { const s = Math.ceil(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

  function startClock(clock) {
    clearInterval(timer);
    let before = X.timeLeft(run, Date.now());
    const tick = () => {
      const left = X.timeLeft(run, Date.now());
      clock.textContent = clockText(left);
      clock.dataset.low = String(left <= 10 * 60000);
      for (const m of [10, 1]) if (before > m * 60000 && left <= m * 60000) live.textContent = `${plural(m, 'minute')} left.`;
      before = left;
      if (!left) finish(true);
    };
    timer = setInterval(tick, 500);
    tick();
  }

  // Exams: move freely and see nothing until the end. Practice: check each answer, then go on.
  function question() {
    const id = run.list[run.at];
    const q = X.get(id);
    const last = run.at + 1 === run.list.length;
    const inputs = [];
    let field;
    let feedbackShown = false;
    const keep = (value) => { run.answers[id] = value; saveRun(); };

    if (q.kind === 'typed') {
      const input = el('input', { type: 'text', id: 'answer', autocomplete: 'off', autocapitalize: 'none', autocorrect: 'off', spellcheck: 'false', enterkeyhint: isExam() ? 'next' : 'done', 'aria-label': 'Your answer', oninput: () => keep(input.value) });
      input.value = run.answers[id] || '';
      inputs.push(input);
      field = [input];
    } else {
      const chosen = run.answers[id] || [];
      field = [el('div', { class: 'options' }, run.order[id].map((i) => {
        const input = el('input', { type: q.kind === 'many' ? 'checkbox' : 'radio', name: 'answer', value: i, checked: chosen.includes(i), onchange: () => keep(inputs.filter((x) => x.checked).map((x) => Number(x.value))) });
        inputs.push(input);
        return el('label', { class: 'option' }, input, el('span', {}, q.options[i].text));
      }))];
    }

    const after = el('div', { role: 'status' });
    const go = (to) => { run.at = to; saveRun(); question(); };
    const forward = () => (last ? (isExam() ? confirmFinish() : finish()) : go(run.at + 1));

    function check() {
      if (feedbackShown) { forward(); return; }
      if (X.isEmpty(run.answers[id])) { after.replaceChildren(el('p', {}, 'Choose or type an answer first, or press Show Answer.')); return; }
      reveal();
    }
    function reveal() {
      feedbackShown = true;
      run.checked = [...(run.checked || []), id];
      const right = X.isRight(q, run.answers[id]);
      store.record({ item: id, objectives: [q.objective], outcome: right ? 'unaided' : 'missed' });
      for (const x of inputs) {
        x.disabled = true;
        if (q.kind === 'typed') continue;
        const good = q.options[Number(x.value)].right;
        if (good || x.checked) x.parentElement.dataset.mark = good ? 'right' : 'wrong';
        if (good || x.checked) x.parentElement.append(el('b', {}, good ? 'Right' : 'Wrong'));
      }
      after.replaceChildren(el('div', { class: `feedback${right ? ' is-right' : ''}` },
        el('p', {}, el('strong', {}, right ? 'Right.' : 'Not right.')), q.kind === 'typed' && !right && el('p', {}, 'Answer: ', el('code', {}, q.accept[0])), el('p', {}, q.why)));
      skipBtn.hidden = true;
      mainBtn.textContent = last ? 'See Result' : 'Next';
      mainBtn.focus();
      after.scrollIntoView({ block: 'nearest' });
    }

    const form = el('form', { onsubmit: (e) => { e.preventDefault(); if (isExam()) forward(); else check(); } },
      el('fieldset', { class: 'question' }, el('legend', { tabindex: '-1' }, q.text), field), after);
    const legend = form.querySelector('legend');

    let top;
    let buttons;
    let clock;
    let mainBtn;
    let skipBtn;
    if (isExam()) {
      const flagged = () => run.flags.includes(id);
      const flag = button('Flag', () => {
        run.flags = flagged() ? run.flags.filter((x) => x !== id) : [...run.flags, id];
        saveRun();
        flag.setAttribute('aria-pressed', String(flagged()));
      }, { 'aria-pressed': String(flagged()) });
      clock = el('p', { class: 'clock', role: 'timer', 'aria-live': 'off', 'aria-label': 'Time left' });
      top = el('div', { class: 'top' }, el('p', {}, `Question ${run.at + 1} of ${run.list.length}`), clock, steps());
      buttons = [button('Back', () => go(run.at - 1), { disabled: run.at === 0 }), flag, button('All', overview, { 'aria-label': 'All questions' }), button(last ? 'Finish' : 'Next', forward, { class: 'is-main' })];
    } else {
      skipBtn = button('Show Answer', reveal);
      mainBtn = button('Check', check, { class: 'is-main' });
      top = el('div', { class: 'top' }, el('p', {}, `Question ${run.at + 1} of ${run.list.length}`), el('p', { class: 'note' }, `${q.objective} ${NAMES.get(q.objective).name}`), steps());
      buttons = [button('Stop', () => (run.checked ? finish() : home())), skipBtn, mainBtn];
    }
    show([top, form, el('nav', { class: 'bar', 'aria-label': 'Question' }, el('div', {}, buttons))], { bar: true, focus: legend });
    if (clock) startClock(clock);
  }

  // ---- All questions and the end ---------------------------------------------------

  function overview() {
    const left = X.unanswered(run);
    ask('All questions', [
      el('p', {}, `${run.list.length - left.length} answered, ${left.length} open, ${run.flags.length} flagged.`),
      el('ol', { class: 'grid' }, run.list.map((id, i) => {
        const done = !left.includes(id);
        const flag = run.flags.includes(id);
        return el('li', {}, button(String(i + 1), close(() => { run.at = i; saveRun(); question(); }), {
          'data-done': String(done), 'data-flag': String(flag), 'aria-current': i === run.at && 'true', 'aria-label': `Question ${i + 1}, ${done ? 'answered' : 'open'}${flag ? ', flagged' : ''}`,
        }));
      })),
      el('p', { class: 'note' }, 'Filled: answered. Dashed: open. Orange line: flagged.'),
    ], button('Go Back', close(), { class: 'is-main' }), button('Finish Exam', confirmFinish));
  }

  function confirmFinish() {
    const open = X.unanswered(run).length;
    ask('Finish the exam?', [el('p', {}, open ? `${plural(open, 'question')} still open. Open questions count as wrong.` : 'All questions are answered.'), run.flags.length > 0 && el('p', {}, `${plural(run.flags.length, 'question')} flagged.`)].filter(Boolean),
      button('Finish Exam', close(() => finish()), { class: 'is-main' }), button('Go Back', close()));
  }

  function finish(timeUp = false) {
    clearInterval(timer);
    if (dialog.open) dialog.close();
    const done = run;
    const wasExam = isExam();
    const seen = wasExam ? done : { ...done, list: done.checked };
    const g = X.grade(seen);
    // An exam that is no longer stored was already counted in another tab.
    if (wasExam && (!canStore || savedRun()?.started === done.started)) {
      const now = Math.min(Date.now(), done.ends);
      forgetRun();
      for (const r of g.rows) store.record({ item: r.id, objectives: [r.objective], outcome: r.right ? 'unaided' : 'missed' });
      store.addExam({ at: now, exam: done.exam, kind: done.kind, right: g.right, total: g.total, minutes: Math.max(1, Math.round((now - done.started) / 60000)) });
    }
    result(done, g, timeUp);
  }

  function result(done, g, timeUp) {
    const timed = X.KINDS[done.kind];
    const missed = g.rows.filter((r) => !r.right);
    const weak = g.objectives.filter((o) => o.right < o.total).sort((a, b) => (b.total - b.right) - (a.total - a.right)).slice(0, 5);
    const heading = el('h1', { tabindex: '-1' }, timed ? `${timed.name}, exam ${done.exam}` : 'Practice result');
    const answerText = (q, a) => (X.isEmpty(a) ? 'no answer' : q.kind === 'typed' ? a : a.map((i) => q.options[i].text).join('; '));
    show([el('div', { class: 'page' },
      heading,
      timeUp && el('p', {}, 'The time is over. This is what you had answered.'),
      el('p', { class: 'score' }, `${g.percent}% `, el('small', {}, `${g.right} of ${g.total} right`)),
      timed && el('div', { class: 'card' },
        el('h2', {}, 'What this number means'),
        el('p', {}, 'It is an estimate, not a pass or a fail. LPI gives 200 to 800 points and you need 500. How many right answers that takes depends on the questions you get, and LPI does not publish the calculation. Our questions may also be easier or harder than the real ones.'),
        el('p', {}, 'We suggest 80% or more in several mock exams before you book. That is our own margin, not a rule from LPI.')),
      timed && el('h2', {}, 'By topic'),
      timed && el('ul', { class: 'topics' }, g.topics.map((t) => el('li', {}, el('span', {}, `${t.key} ${TOPICS[t.key]}`), el('span', {}, `${t.right} of ${t.total}`), el('meter', { min: 0, max: t.total, value: t.right, 'aria-hidden': 'true' })))),
      timed && weak.length > 0 && el('h2', {}, 'Practise these first'),
      timed && weak.length > 0 && el('ul', {}, weak.map((o) => el('li', {}, `${o.key} ${NAMES.get(o.key).name}: ${o.right} of ${o.total}`)))),
    el('div', { class: 'page' },
      missed.length > 0 && el('h2', {}, `Missed questions (${missed.length})`),
      missed.length > 0 && el('p', { class: 'note' }, 'They come back under Review Missed from tomorrow.'),
      ...missed.map((r) => {
        const q = X.get(r.id);
        return el('details', {}, el('summary', {}, q.text), el('div', {},
          el('p', {}, 'Your answer: ', el('code', {}, answerText(q, done.answers[r.id]))),
          el('p', {}, 'Right answer: ', el('code', {}, q.kind === 'typed' ? q.accept[0] : q.options.filter((o) => o.right).map((o) => o.text).join('; '))),
          el('p', {}, q.why), el('p', { class: 'note' }, `${q.objective} ${NAMES.get(q.objective).name}`)));
      }),
      el('div', { class: 'row' },
        missed.length > 0 && button('Practise Missed Now', () => practice(missed.map((r) => r.id))),
        button('Back to Exam Mode', home, { class: 'is-main' })))], { focus: heading });
  }

  // Learning Mode links to the questions of one objective, for example ?practise=103.2. Back and reload lead to the start screen.
  const wanted = new URLSearchParams(location.search).get('practise');
  if (NAMES.has(wanted)) {
    history.replaceState(null, '', location.pathname);
    exam = wanted.slice(0, 3) <= '104' ? '101' : '102';
    practice(X.planPractice(store.load(), { objective: wanted, seed: newSeed() }));
  } else home();
})();
