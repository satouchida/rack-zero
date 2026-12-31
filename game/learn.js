// Learning Mode: LPI's official Learning Materials, lesson by lesson. tools/lpi-lessons.py makes the files in learn/.
// Their licence does not allow changed versions, so this page shows them as they are. What it adds stands around them:
// the answers start closed, the empty boxes can be written in, and buttons lead to our own drills and questions.
(() => {
  const L = window.RackLessons;
  const P = window.RackProgress;
  const store = P.shared;
  const view = document.getElementById('learn-view');
  const contents = document.getElementById('contents');
  const KEY = 'rack-zero:learn'; // the place in the last lesson, and what was typed into the boxes
  const TITLE = document.title;

  const examOf = (id) => (Number(id.slice(0, 3)) <= 104 ? '101' : '102');
  const objectiveOf = (id) => id.split('-')[0];
  const WEIGHT = new Map(P.OBJECTIVES.map((o) => [o.id, o.weight]));
  const objectives = L.lessons.filter((l) => !l.id.includes('-'));
  const lessons = L.lessons.filter((l) => l.id.includes('-'));
  const titleOf = new Map(objectives.map((o) => [o.id, o.title]));

  let exam = '101';
  let open = null; // { id, blocks } while a lesson is on the screen
  let turn = 0; // counts page changes, so that a slow file cannot replace a newer page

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

  // ---- What this device remembers ---------------------------------------------------

  let memory = { last: null, notes: {} };
  function load() {
    try {
      const x = JSON.parse(localStorage.getItem(KEY));
      if (x && typeof x === 'object') memory = { last: lessons.some((l) => l.id === x.last?.id) ? x.last : null, notes: x.notes && typeof x.notes === 'object' ? x.notes : {} };
    } catch { /* nothing stored, or storage is off: keep what is in memory */ }
    return memory;
  }
  function save(change) {
    memory = { ...load(), ...change };
    try { localStorage.setItem(KEY, JSON.stringify(memory)); } catch { /* it lasts until the page closes */ }
  }

  // ---- Contents -----------------------------------------------------------------------

  function home() {
    open = null;
    document.title = TITLE;
    const read = store.load().lessons;
    const { last } = load();
    if (last) exam = examOf(last.id);
    const heading = el('h1', { tabindex: '-1' }, 'Learning Mode');
    const list = el('div', { class: 'topics' });

    const row = (l) => {
      const o = objectiveOf(l.id);
      const all = lessons.filter((x) => objectiveOf(x.id) === o).length;
      return el('li', {}, el('a', { href: `#${l.id}` },
        el('span', {}, titleOf.get(o)),
        el('small', {}, [all > 1 && `Lesson ${l.id.split('-')[1]} of ${all}`, `weight ${WEIGHT.get(o)}`].filter(Boolean).join(', ')),
        l.id in read && el('b', {}, 'Read')));
    };
    const fill = () => {
      const mine = lessons.filter((l) => examOf(l.id) === exam);
      list.replaceChildren(
        el('p', { class: 'note', role: 'status' }, `${mine.filter((l) => l.id in read).length} of ${mine.length} lessons read.`),
        ...L.topics.filter((t) => examOf(t.id) === exam).map((t) => el('section', {}, el('h2', {}, t.title), el('ul', {}, mine.filter((l) => l.id.startsWith(t.id)).map(row)))));
    };
    const pick = (id) => el('label', { class: 'option' }, el('input', { type: 'radio', name: 'exam', value: id, checked: exam === id, onchange: () => { exam = id; fill(); } }), el('span', {}, `Exam ${id}`));
    fill();

    const next = last && !(last.id in read) ? last.id : lessons.find((l) => !(l.id in read) && (!last || l.id !== last.id) && examOf(l.id) === exam)?.id;
    view.className = 'home-view';
    view.replaceChildren(
      el('div', { class: 'page' },
        el('div', { class: 'head' }, heading, el('a', { class: 'home', href: 'index.html' }, 'Back to Start')),
        el('p', {}, 'The official LPI Learning Materials for LPIC-1, complete and in their original words.'),
        next && el('section', { class: 'card' },
          el('h2', {}, next === last?.id ? 'Go on reading' : last ? 'Next lesson' : 'Start here'),
          el('p', {}, titleOf.get(objectiveOf(next))),
          el('a', { class: 'home is-main', href: `#${next}` }, next === last?.id ? `Continue ${lessons.find((l) => l.id === next).title}` : `Open ${lessons.find((l) => l.id === next).title}`)),
        el('details', {}, el('summary', {}, 'About the materials'), el('div', {},
          el('p', {}, 'Linux Professional Institute wrote these lessons. It did not make this app and does not endorse it.'),
          el('p', {}, 'They have their own licence, CC BY-NC-ND 4.0. You may pass them on for free with this notice, but you may not sell them or pass on changed versions.'),
          el('p', {}, 'We turned the PDF files into this format. The text is complete and unchanged. Only page headers, page numbers, covers, logos and the table of contents are left out.'),
          el('p', {}, 'Around the text we added a few things of our own: the answers start closed, you can write in the empty boxes, and buttons lead to our drills and exam questions.'),
          el('h3', {}, 'LPI’s own notices'),
          ...Object.values(L.sources).map((lines) => el('div', { class: 'notice' }, lines.map((t) => el('p', {}, linked(t))))),
          el('h3', {}, 'The rest of Rack Zero'),
          el('p', {}, 'The app itself, with its drills and exam questions, is open source under the MIT License. ', el('a', { href: 'LICENSE.txt' }, 'Read the licences'))))),
      el('div', { class: 'page' }, el('fieldset', { class: 'choice' }, el('legend', {}, 'Which exam?'), el('div', {}, pick('101'), pick('102'))), list));
    outside(view);
    window.scrollTo(0, 0);
    heading.focus({ preventScroll: true });
  }

  // Web addresses in a notice become links.
  const linked = (text) => text.split(/(https:\/\/[\w./-]*[\w/])/).map((t) => (t.startsWith('https://') ? el('a', { href: t }, t) : t));

  // Links to other sites open outside the game.
  function outside(root) {
    for (const a of root.querySelectorAll('a[href^="http"]')) { a.target = '_blank'; a.rel = 'noopener'; }
  }

  // ---- A lesson ------------------------------------------------------------------------

  async function file(id) {
    const response = await fetch(`learn/${examOf(id)}/${id}.html`);
    if (!response.ok) throw new Error(`${id}: ${response.status}`);
    return response.text();
  }

  async function lesson(id) {
    const mine = turn;
    const objective = objectiveOf(id);
    const first = id.endsWith('-1');
    let html;
    try {
      html = await Promise.all([file(id), first ? file(objective) : '']);
    } catch {
      if (mine !== turn) return;
      open = null;
      view.className = '';
      view.replaceChildren(el('h1', {}, 'This lesson did not load'), el('p', {}, 'Check the connection and try again.'),
        el('div', { class: 'row' }, button('Try Again', route, { class: 'is-main' }), el('a', { class: 'home', href: '#' }, 'All Lessons')));
      return;
    }
    if (mine !== turn) return;

    const { title } = lessons.find((l) => l.id === id);
    const article = el('article', { class: 'lpi', lang: 'en' });
    article.innerHTML = html[0]; // our own file, made from LPI's PDF
    const heading = article.querySelector('h1');
    heading.tabIndex = -1;
    const by = el('p', { class: 'by' }, 'From the official LPI Learning Materials, © 2026 by Linux Professional Institute, ',
      el('a', { href: 'https://creativecommons.org/licenses/by-nc-nd/4.0/' }, 'CC BY-NC-ND 4.0'), '.');
    heading.after(by);
    if (first) {
      const goals = el('div', {});
      goals.innerHTML = html[1];
      by.after(el('details', {}, el('summary', {}, 'Objective, weight and key knowledge areas'), goals));
    }
    closeAnswers(article);
    boxes(article, id);
    outside(article);
    document.title = `${title} - Rack Zero`;

    const links = () => [...article.querySelectorAll('h2, h3')].filter((h) => !h.closest('details:not(.answers)')).map((h) => button(h.textContent, () => {
      contents.close();
      const answers = h.closest('details');
      if (answers) answers.open = true;
      h.tabIndex = -1;
      h.scrollIntoView();
      h.focus({ preventScroll: true });
    }, { 'data-level': h.tagName === 'H3' && !h.closest('.exercise') ? 3 : 2 }));
    document.getElementById('contents-list').replaceChildren(...links());

    view.className = 'lesson-view';
    view.replaceChildren(
      el('header', { class: 'top' },
        el('a', { class: 'home', href: '#' }, 'All Lessons'),
        el('p', {}, titleOf.get(objective)),
        button('Contents', () => contents.showModal(), { class: 'contents-button' })),
      el('nav', { class: 'side scrolls', 'aria-label': 'In this lesson' }, links()),
      el('div', { class: 'text' }, article, credit(id), after(id, objective)));

    open = { id, blocks: [...article.querySelectorAll('h1, h2, h3, h4, p, pre, li, tr, dt')] };
    const { last } = load();
    const place = last?.id === id ? open.blocks[last.at] : null;
    if (place && last.at > 3) {
      const closed = place.closest('details:not([open])');
      if (closed) closed.open = true;
      place.scrollIntoView();
    } else window.scrollTo(0, 0);
    heading.focus({ preventScroll: true });
    save({ last: { id, at: last?.id === id ? last.at : 0 } });
  }

  // The answers follow the exercises in the materials. They stay closed until the reader wants them.
  function closeAnswers(article) {
    for (const section of article.querySelectorAll('section')) {
      const h = section.firstElementChild;
      if (/^(Guided|Explorational) /.test(h.textContent)) section.classList.add('exercise');
      if (!h.textContent.startsWith('Answers')) continue;
      const box = el('details', { class: 'answers exercise' }, el('summary', {}, h));
      box.append(...section.childNodes);
      section.append(box);
    }
  }

  // The empty boxes under the questions, as on paper.
  function boxes(article, id) {
    const notes = load().notes[id] || {};
    article.querySelectorAll('.blank').forEach((blank, n) => {
      const field = el('textarea', { rows: 1, maxlength: 2000, 'aria-label': 'Your answer', placeholder: 'Your answer', spellcheck: 'false', autocapitalize: 'off' });
      field.value = typeof notes[n] === 'string' ? notes[n] : '';
      field.addEventListener('input', () => {
        const all = load().notes;
        const next = { ...all[id], [n]: field.value };
        if (!field.value) delete next[n];
        save({ notes: { ...all, [id]: next } });
      });
      blank.replaceWith(field);
    });
  }

  const credit = (id) => el('footer', { class: 'credit' },
    el('p', {}, `${L.sources[examOf(id)][0]} `, 'Licence: ', el('a', { href: 'https://creativecommons.org/licenses/by-nc-nd/4.0/', target: '_blank', rel: 'noopener' }, 'CC BY-NC-ND 4.0'), '. Source: ',
      el('a', { href: 'https://learning.lpi.org', target: '_blank', rel: 'noopener' }, 'learning.lpi.org'), '. The text is unchanged. LPI does not endorse this app and gives no warranty for the text.'));

  function after(id, objective) {
    const next = lessons[lessons.findIndex((l) => l.id === id) + 1];
    const row = el('div', { class: 'row' });
    const draw = () => {
      const done = id in store.load().lessons;
      row.replaceChildren(...[
        button(done ? 'Mark as Unread' : 'Mark as Read', () => { store.readLesson(id, !done); draw(); row.querySelector('.is-main')?.focus(); }, { class: done ? '' : 'is-main' }),
        next && el('a', { class: `home${done ? ' is-main' : ''}`, href: `#${next.id}` }, `Next: ${next.title}`),
      ].filter(Boolean));
    };
    draw();
    return el('section', { class: 'card' },
      el('h2', {}, `Practise ${objective}`),
      el('p', { class: 'note' }, 'Our own tasks and questions on this objective.'),
      el('div', { class: 'row' }, el('a', { class: 'home', href: `index.html?drills=${objective}` }, 'Drills'), el('a', { class: 'home', href: `exam.html?practise=${objective}` }, 'Exam Questions')),
      row);
  }

  // Remembers the paragraph at the top of the screen. Unlike a scroll position, it survives another text size or folding.
  let waiting = 0;
  function remember() {
    waiting = 0;
    if (!open) return;
    const top = view.querySelector('.top').getBoundingClientRect().bottom;
    const at = open.blocks.findIndex((b) => b.getClientRects().length && b.getBoundingClientRect().bottom > top + 4);
    if (at >= 0) save({ last: { id: open.id, at } });
  }
  window.addEventListener('scroll', () => { waiting ||= setTimeout(remember, 400); }, { passive: true });
  window.addEventListener('pagehide', () => { if (waiting) remember(); });

  function route() {
    if (waiting) { clearTimeout(waiting); waiting = 0; }
    turn++;
    if (contents.open) contents.close();
    const id = location.hash.slice(1);
    if (lessons.some((l) => l.id === id)) lesson(id);
    else home();
  }
  window.addEventListener('hashchange', route);
  history.scrollRestoration = 'manual';
  route();
})();
