// The Drills window: choose a topic, solve about ten drills, see what to practise again. Opened from the start screen.
(() => {
  const D = window.RackDrills;
  const P = window.RackProgress;
  const VI = window.RackVi;
  const store = P.shared;
  const dialog = document.getElementById('drills-dialog');
  const view = document.getElementById('drills-view');
  const PER_SESSION = 10;
  const NAMES = new Map(P.OBJECTIVES.map((o) => [o.id, o]));

  let run = null; // { topic, list, at, results: [{ id, outcome }], again: Set }

  const el = (tag, attrs = {}, ...kids) => {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
      else if (v === true) e.setAttribute(k, '');
      else if (v !== false && v !== null && v !== undefined) e.setAttribute(k, v);
    }
    e.append(...kids.filter((x) => x !== null && x !== undefined && x !== false));
    return e;
  };
  const button = (text, onclick, attrs = {}) => el('button', { type: 'button', onclick, ...attrs }, text);
  const show = (...parts) => { view.replaceChildren(...parts.filter(Boolean)); dialog.scrollTop = 0; };

  // ---- Topics ---------------------------------------------------------------------

  function menu() {
    run = null;
    const data = store.load();
    const today = P.dayOf();
    const due = D.ALL.filter((d) => P.isDue(data, d.id, today)).length;
    const tried = D.ALL.filter((d) => data.items[d.id]).length;
    const weak = P.weakest(P.objectiveMap(data, D.CATALOG), 5);
    const select = el('select', { id: 'drill-topic', 'aria-label': 'Exam objective' }, ...['101-500', '102-500'].map((exam) => el('optgroup', { label: `Exam ${exam}` },
      ...P.OBJECTIVES.filter((o) => o.exam === exam).map((o) => el('option', { value: o.id }, `${o.id} ${o.name} (weight ${o.weight})`)))));
    show(
      el('p', {}, `Short tasks for every exam objective, ${PER_SESSION} at a time. Commands, regular expressions and vi keys really run here. Nothing can break.`),
      el('div', { class: 'drill-topics' },
        due > 0 && button(`Review Due (${due})`, () => start('due'), { class: 'is-main' }),
        button('Exam 101-500', () => start('101')),
        button('Exam 102-500', () => start('102')),
        weak.length > 0 && button('Weakest Topics', () => start('weak'))),
      el('div', { class: 'drill-topic-row' }, select, button('Practise This', () => start(select.value))),
      el('p', { class: 'guide-note' }, `${tried} of ${D.ALL.length} drills tried. Missed drills come back tomorrow, solved ones after 1, 3, 7 and 21 days.`),
    );
    view.querySelector('button').focus();
  }

  function start(topic, list) {
    const count = /\./.test(topic) ? 20 : PER_SESSION;
    const ids = list || D.plan(store.load(), { topic, count, today: P.dayOf(), seed: Math.floor(Math.random() * 1e9) });
    if (!ids.length) { menu(); return; }
    run = { topic, list: ids, at: 0, results: [], again: new Set() };
    drill();
  }

  // ---- One drill ------------------------------------------------------------------

  function drill() {
    const d = D.get(run.list[run.at]);
    const o = NAMES.get(D.objectiveOf(d));
    const say = el('p', { class: 'drill-say', role: 'status' });
    const after = el('div', { class: 'drill-after' });
    const hintList = el('ul', { class: 'drill-hints' });
    const task = { d, state: D.begin(d), hints: 0, wrong: 0, over: false };

    const tell = (text, tone = '') => { say.textContent = text; say.dataset.tone = tone; };
    const hintBtn = button(`Hint 1/${d.hints.length}`, () => {
      hintList.append(el('li', {}, d.hints[task.hints]));
      task.hints++;
      if (task.hints < d.hints.length) hintBtn.textContent = `Hint ${task.hints + 1}/${d.hints.length}`;
      else hintBtn.disabled = true;
      work.focus?.();
    });
    const answerBtn = button('Show Answer', () => finish('missed', ''));
    const nextBtn = button(run.at + 1 < run.list.length ? 'Next' : 'See Results', next, { class: 'is-main', hidden: true });

    function finish(outcome, text) {
      if (task.over) return;
      task.over = true;
      work.stop?.();
      store.record({ item: d.id, objectives: [o.id], outcome, hints: task.hints });
      const repeat = run.again.has(d.id);
      if (!repeat) run.results.push({ id: d.id, outcome });
      // A missed drill comes once more at the end, while the lesson is fresh.
      if (outcome === 'missed' && !repeat) { run.again.add(d.id); run.list.push(d.id); }
      nextBtn.textContent = run.at + 1 < run.list.length ? 'Next' : 'See Results';
      tell(text || { unaided: 'Right.', helped: 'Right, with help. It comes back tomorrow.', missed: 'Here is the answer. This drill comes again at the end.' }[outcome], outcome === 'missed' ? 'bad' : 'good');
      if (outcome === 'missed' && repeat) tell(text || 'Here is the answer. It comes back tomorrow.', 'bad');
      const others = (d.also || []).slice(0, 2);
      after.replaceChildren(...[
        d.kind !== 'choice' && el('p', {}, el('strong', {}, 'Answer: '), el('code', {}, D.answerOf(d))),
        others.length > 0 && el('p', {}, el('strong', {}, 'Also right: '), ...others.flatMap((a, i) => [i ? ' or ' : '', el('code', {}, a)])),
        el('p', {}, d.why),
      ].filter(Boolean));
      hintBtn.hidden = true;
      answerBtn.hidden = true;
      nextBtn.hidden = false;
      nextBtn.focus();
    }
    const solved = () => finish(task.hints || (task.wrong && /command|fact/.test(d.kind)) ? 'helped' : 'unaided', '');

    const work = WORK[d.kind]({ d, task, tell, solved, finish });
    show(
      el('progress', { class: 'steps', max: run.list.length, value: run.at + 1, 'aria-hidden': 'true' }),
      el('p', { class: 'drill-where' }, `${run.at + 1} of ${run.list.length}${run.again.has(d.id) ? ' (once more)' : ''}  ·  ${o.id} ${o.name}  ·  weight ${o.weight}`),
      el('p', { class: 'drill-ask', id: 'drill-ask' }, d.ask),
      work.el, say, hintList, after,
      el('div', { class: 'menu-actions' }, nextBtn, hintBtn, d.kind !== 'choice' && answerBtn, button('Stop', summary)),
    );
    work.focus?.();
  }

  function next() {
    run.at++;
    if (run.at < run.list.length) drill();
    else summary();
  }

  // One text field with a prompt. onLine gets the typed text.
  function lineForm(prompt, label, onLine, { keep = true } = {}) {
    const input = el('input', { type: 'text', autocomplete: 'off', autocorrect: 'off', autocapitalize: 'off', spellcheck: 'false', enterkeyhint: 'go', 'aria-label': label });
    const form = el('form', { class: 'drill-line', autocomplete: 'off', onsubmit: (e) => { e.preventDefault(); const v = input.value; if (!keep) input.value = ''; onLine(v); } }, el('span', { 'aria-hidden': 'true' }, prompt), input, el('button', { type: 'submit', class: 'is-main' }, 'Enter'));
    return { form, input, stop: () => { input.disabled = true; form.querySelector('button').disabled = true; } };
  }

  const WORK = {
    choice({ d, task, finish }) {
      const order = d.options.map((o, i) => i).sort(() => Math.random() - 0.5);
      const box = el('div', { class: 'drill-options', role: 'group', 'aria-labelledby': 'drill-ask' }, ...order.map((i) => button(d.options[i][0], () => {
        const r = D.check(d, task.state, i);
        for (const b of box.children) b.disabled = true;
        for (const [k, j] of order.entries()) {
          if (j === 0) box.children[k].dataset.mark = 'right';
          else if (j === i) box.children[k].dataset.mark = 'wrong';
        }
        finish(r.done ? (task.hints ? 'helped' : 'unaided') : 'missed', `${r.done ? 'Right.' : 'Not right.'} ${r.say}`);
      })));
      return { el: box };
    },

    command: (t) => typed(t, '#', 'Command'),
    fact: (t) => typed(t, t.d.line ? 'Line:' : 'Answer:', 'Answer'),

    regex({ d, task, tell, solved }) {
      const rows = [...d.yes, ...d.no].map((l) => el('li', {}, el('code', {}, l || '(empty line)'), el('span')));
      const line = lineForm('grep -E', 'Regular expression', (text) => {
        const r = D.check(d, task.state, text);
        (r.lines || []).forEach((l, i) => {
          rows[i].dataset.mark = l.found === l.want ? 'right' : 'wrong';
          rows[i].lastChild.textContent = l.found ? 'found' : 'not found';
        });
        if (r.done) solved();
        else tell(r.say, 'bad');
      });
      return { el: el('div', { class: 'drill-regex' }, el('div', {}, el('h3', {}, 'Must be found'), el('ul', {}, ...rows.slice(0, d.yes.length))), el('div', {}, el('h3', {}, 'Must not be found'), el('ul', {}, ...rows.slice(d.yes.length))), line.form), focus: () => line.input.focus(), stop: line.stop };
    },

    shell({ d, task, tell, solved }) {
      const out = el('div', { class: 'drill-screen', role: 'log', tabindex: '0', 'aria-label': 'Terminal output' });
      const print = (text, cls) => { if (text) { out.append(el('div', { class: cls }, text.replace(/\n$/, ''))); out.scrollTop = out.scrollHeight; } };
      const history = [];
      let at = 0;
      const where = () => `${task.state.cwd.replace(/^\/home\/lab/, '~')}$`;
      const line = lineForm('~$', 'Shell command', (text) => {
        if (!text.trim()) return;
        history.push(text);
        at = history.length;
        print(`${where()} ${text}`, 'is-typed');
        const r = D.check(d, task.state, text);
        if (text.trim() === 'clear') out.replaceChildren();
        else print(r.result.tty);
        line.form.firstChild.textContent = where();
        if (r.done) solved();
        else if (r.say) tell(r.say, 'bad');
        else tell(r.result.tty || r.result.code || text.trim() === 'clear' ? '' : 'It ran and printed nothing. That is normal on Linux, for example for ls in an empty directory.');
      }, { keep: false });
      line.input.addEventListener('keydown', (e) => {
        if (e.isComposing || e.keyCode === 229) return;
        if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
        e.preventDefault();
        at = Math.max(0, Math.min(history.length, at + (e.key === 'ArrowUp' ? -1 : 1)));
        line.input.value = history[at] ?? '';
      });
      const begin = () => {
        out.replaceChildren();
        task.state = D.begin(d);
        const files = window.RackSandbox.run(window.RackSandbox.clone(task.state), 'ls -A').out;
        if (files) { print('~$ ls -A', 'is-typed'); print(files.trimEnd().split('\n').join('  ')); }
        line.form.firstChild.textContent = where();
      };
      begin();
      const reset = button('Start Over', () => { begin(); tell('The files are as they were at the start.'); line.input.focus(); });
      return { el: el('div', {}, out, line.form, el('div', { class: 'drill-tools' }, reset)), focus: () => line.input.focus(), stop: () => { line.stop(); reset.hidden = true; } };
    },

    vi({ d, task, tell, solved }) {
      const screen = el('div', { class: 'drill-screen drill-vi', 'aria-label': 'vi screen', role: 'img' });
      const status = el('div', { class: 'drill-vi-status' });
      const input = el('input', { type: 'text', class: 'drill-keys', autocomplete: 'off', autocorrect: 'off', autocapitalize: 'off', spellcheck: 'false', 'aria-label': 'Keys for vi' });
      const draw = () => {
        const v = task.state;
        screen.replaceChildren(...v.lines.map((l, r) => {
          const row = el('div', {}, v.numbers && el('span', { class: 'drill-num' }, `${r + 1} `));
          if (r !== v.r || v.mode === 'command') row.append(l || ' ');
          else row.append(l.slice(0, v.c), el('span', { class: v.mode === 'insert' ? 'drill-cursor is-insert' : 'drill-cursor' }, l[v.c] ?? ' '), l.slice(v.c + 1));
          return row;
        }));
        status.textContent = v.mode === 'command' ? v.line : v.msg || { insert: '-- INSERT --', visual: v.visual?.whole ? '-- VISUAL LINE --' : '-- VISUAL --' }[v.mode] || v.keys.join('') || ' ';
      };
      const press = (k) => {
        if (task.over) return;
        VI.press(task.state, k);
        if (task.state.quit) {
          const r = D.check(d, task.state);
          if (r.done) { draw(); solved(); return; }
          tell(r.say, 'bad');
          task.state = D.begin(d);
        }
        draw();
      };
      // Special keys come from keydown, letters from the input event, so phones and input methods work too.
      input.addEventListener('keydown', (e) => {
        if (e.isComposing) return;
        const k = e.ctrlKey && e.key === 'r' ? 'Ctrl-r' : { Escape: 'Esc', Enter: 'Enter', Backspace: 'Backspace' }[e.key];
        if (!k) return;
        e.preventDefault();
        press(k);
      });
      const take = () => { const { value } = input; input.value = ''; for (const c of value) press(c); };
      input.addEventListener('input', (e) => { if (!e.isComposing) take(); });
      input.addEventListener('compositionend', take);
      screen.addEventListener('click', () => input.focus());
      const tap = (label, k) => button(label, () => { press(k); if (!task.over) input.focus(); });
      const reset = button('Start Over', () => { task.state = D.begin(d); draw(); tell('The file is as it was at the start.'); input.focus(); });
      draw();
      const tools = el('div', { class: 'drill-tools' }, tap('Esc', 'Esc'), tap('Enter', 'Enter'), reset);
      return {
        el: el('div', { class: 'drill-vi-wrap' }, el('div', {}, el('h3', {}, 'vi'), screen, status, el('label', { class: 'drill-line' }, el('span', {}, 'Keys:'), input), tools), el('div', {}, el('h3', {}, 'Saved file should be'), el('pre', { class: 'drill-screen' }, d.goal))),
        focus: () => input.focus(),
        stop: () => { input.disabled = true; tools.hidden = true; },
      };
    },
  };

  function typed({ d, task, tell, solved }, prompt, label) {
    const line = lineForm(prompt, label, (text) => {
      const r = D.check(d, task.state, text);
      if (r.done) { solved(); return; }
      if (text.trim()) task.wrong++;
      tell(r.say, 'bad');
      line.input.select();
    });
    return { el: line.form, focus: () => line.input.focus(), stop: line.stop };
  }

  // ---- Results --------------------------------------------------------------------

  function summary() {
    const { results, topic } = run;
    if (!results.length) { menu(); return; }
    const tally = (o) => results.filter((r) => r.outcome === o).length;
    const text = { unaided: 'Solved alone', helped: 'With help', missed: 'Missed' };
    const retry = results.filter((r) => r.outcome !== 'unaided').map((r) => r.id);
    show(
      el('h3', { tabindex: '-1', id: 'drill-results' }, `${tally('unaided')} of ${results.length} solved on your own`),
      el('p', {}, `With help: ${tally('helped')}. Missed: ${tally('missed')}.${retry.length ? ' Those come back tomorrow.' : ''}`),
      el('ul', { class: 'drill-results' }, ...results.map((r) => {
        const d = D.get(r.id);
        const o = NAMES.get(D.objectiveOf(d));
        return el('li', { 'data-outcome': r.outcome }, el('strong', {}, `${text[r.outcome]}: `), `${o.id} ${o.name}. `, el('code', {}, D.answerOf(d)));
      })),
      el('div', { class: 'menu-actions' }, retry.length > 0 && button('Practise These Again', () => start(topic, retry)), button('More of This Topic', () => start(topic)), button('Topics', menu)),
    );
    document.getElementById('drill-results').focus();
  }

  for (const btn of document.querySelectorAll('[data-drills]')) btn.addEventListener('click', () => { menu(); dialog.showModal(); view.querySelector('button').focus(); });
  // Learning Mode links to the drills of one objective, for example ?drills=103.2.
  const wanted = new URLSearchParams(location.search).get('drills');
  if (NAMES.has(wanted)) {
    history.replaceState(null, '', location.pathname);
    dialog.showModal();
    start(wanted);
  }
  // vi needs Esc, so it must not close the window while the keys field is in use.
  dialog.addEventListener('cancel', (e) => { if (document.activeElement?.classList.contains('drill-keys')) e.preventDefault(); });
  document.getElementById('drills-close').addEventListener('click', () => dialog.close());
})();
