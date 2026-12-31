// The My Progress window, and what the start screen says about saved progress.
// The game and the start page of the Android app share it. Only the game has shifts, so only it passes `faults`:
// the faults a shift can bring, as [{ item, objectives }].
window.RackProgressUI = ({ faults = [], onImport = () => {}, onDrillsClosed = () => {} } = {}) => {
  const P = window.RackProgress;
  const store = P.shared;
  const DRILLS = window.RackDrills.CATALOG;
  const CATALOG = [...faults, ...DRILLS];
  const PLACE = window.RackZeroApp ? 'app' : 'browser';
  const $ = (id) => document.getElementById(id);
  const dialog = $('progress-dialog');
  const message = $('progress-status');
  const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
  const dueIn = (data, catalog) => P.dueItems(data, catalog.map((c) => c.item), P.dayOf()).length;

  // The counts on the Exam Mode and Drills buttons, and the note about what is due and weak.
  function sync() {
    const data = store.load();
    const drills = dueIn(data, DRILLS);
    document.querySelector('#btn-drills strong').textContent = drills ? `Drills (${drills} due)` : 'Drills';
    const questions = P.dueQuestions(data, P.dayOf()).length;
    document.querySelector('#btn-exam strong').textContent = questions ? `Exam Mode (${questions} due)` : 'Exam Mode';
    const weak = P.weakest(P.objectiveMap(data, CATALOG)).map((o) => `${o.id} ${o.name}`);
    const due = dueIn(data, faults);
    const waiting = [due && plural(due, 'fault'), drills && plural(drills, 'drill')].filter(Boolean).join(' and ');
    $('progress-note').hidden = !weak.length;
    $('progress-note').textContent = `${waiting ? `Due for review: ${waiting}.` : 'Nothing is due for review today.'} Weakest: ${weak.join(', ')}.`;
  }

  function render() {
    const el = (tag, text, attrs = {}) => { const e = document.createElement(tag); e.textContent = text; for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); return e; };
    const data = store.load();
    const today = P.dayOf();
    const rows = P.objectiveMap(data, CATALOG);
    const covered = rows.filter((o) => o.items);
    const weight = (list) => list.reduce((sum, o) => sum + o.weight, 0);
    const due = faults.length ? `${dueIn(data, faults)} faults and ${dueIn(data, DRILLS)} drills` : plural(dueIn(data, DRILLS), 'drill');
    $('progress-summary').textContent = `Due for review: ${due}. The ${faults.length ? 'game has' : 'app has'} practice for ${covered.length} of ${rows.length} objectives, ${weight(covered)} of ${weight(rows)} exam weight points.${store.isSaving() ? '' : ` This ${PLACE} is not saving progress. Export a file before you close the ${PLACE === 'app' ? 'app' : 'page'}.`}`;
    // The table below says the same in words.
    document.getElementById('readiness').replaceChildren(...['101-500', '102-500'].map((exam) => {
      const line = el('div', '', { class: 'ready-exam' });
      const bar = el('div', '', { class: 'ready-bar' });
      bar.append(...rows.filter((o) => o.exam === exam).map((o) => el('i', '', { 'data-status': o.status, style: `--w:${o.weight};--level:${Math.round((o.level || 0) * 100)}%`, title: `${o.id} ${o.name}` })));
      line.append(el('b', exam), bar);
      return line;
    }));
    const weak = P.weakest(rows, 5);
    document.getElementById('weakest-list').replaceChildren(...(weak.length
      ? weak.map((o) => el('li', `${o.id} ${o.name} (weight ${o.weight}): ${o.unaided} of ${o.attempts} solved on your own.`))
      : [el('li', covered.some((o) => o.status !== 'new') ? 'None. Everything you have tried is strong.' : faults.length ? 'Play a shift or do some drills to find out.' : 'Do some drills to find out.')]));
    const seen = (o) => { const ago = today - o.seen; return ago <= 0 ? 'today' : ago === 1 ? 'yesterday' : `${ago} days ago`; };
    const status = { none: () => 'Not in the game yet', new: () => 'Not tried', strong: (o) => `Strong, seen ${seen(o)}`, learning: (o) => `Learning, seen ${seen(o)}` };
    document.getElementById('objective-map').replaceChildren(...['101-500', '102-500'].map((exam) => {
      const table = el('table', '', { class: 'guide-table' });
      const head = el('tr', '');
      head.append(...['Objective', 'Weight', 'Solved alone', 'Mastery'].map((h) => el('th', h, { scope: 'col' })));
      const body = el('tbody', '');
      body.append(...rows.filter((o) => o.exam === exam).map((o) => {
        const tr = el('tr', '', { 'data-status': o.status });
        const mastery = el('td', status[o.status](o));
        if (o.items) mastery.append(el('meter', '', { min: 0, max: 1, value: o.level, 'aria-label': `Mastery of ${o.id}` }));
        tr.append(el('th', `${o.id} ${o.name}`, { scope: 'row' }), el('td', o.weight), el('td', o.attempts ? `${o.unaided} of ${o.attempts}` : '–'), mastery);
        return tr;
      }));
      const thead = el('thead', '');
      thead.append(head);
      table.append(el('caption', `Exam ${exam}`), thead, body);
      return table;
    }));
  }

  $('btn-exam').addEventListener('click', () => { window.location.href = 'exam.html'; });
  $('btn-lessons').addEventListener('click', () => { window.location.href = 'learn.html'; });
  $('drills-dialog').addEventListener('close', () => { sync(); onDrillsClosed(); });
  for (const btn of document.querySelectorAll('[data-ga-progress]')) {
    btn.addEventListener('click', () => {
      message.textContent = '';
      render();
      dialog.showModal();
    });
  }

  $('export-progress').addEventListener('click', () => {
    // The Android app saves files itself, because its web view cannot download them.
    if (window.RackZeroApp) {
      window.RackZeroApp.saveFile('rack-zero-progress.json', store.exportText());
      message.textContent = 'Choose where to save rack-zero-progress.json.';
      return;
    }
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([store.exportText()], { type: 'application/json' }));
    link.download = 'rack-zero-progress.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 10000);
    message.textContent = 'Saved as rack-zero-progress.json in your downloads.';
  });

  const file = $('import-file');
  $('import-progress').addEventListener('click', () => file.click());
  file.addEventListener('change', async () => {
    const [picked] = file.files;
    file.value = '';
    if (!picked) return;
    const ok = picked.size < 1e6 && store.importText(await picked.text().catch(() => ''));
    render();
    sync();
    if (ok) onImport();
    message.textContent = ok ? `Imported and joined with the progress in this ${PLACE}.` : 'That file is not a Rack Zero progress file. Nothing changed.';
  });

  return { sync };
};
