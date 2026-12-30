// Rack Zero: Night Shift — rack, ticket, terminal, start and result screens & Game API.
(async function () {
  window.__GA_READY__ = false;

  const params = new URLSearchParams(location.search);
  const FAST = params.has('fast');
  const pinnedSeed = params.has('seed') ? (Number(params.get('seed')) >>> 0) || 1 : null;
  const queryExam = params.get('exam');
  function rollRandomSeed() {
    if (window.crypto?.getRandomValues) {
      const buf = new Uint32Array(1);
      window.crypto.getRandomValues(buf);
      return (buf[0] >>> 0) || 1;
    }
    return ((Date.now() ^ 0x9e3779b9) >>> 0) || 1;
  }

  let selectedStage = queryExam === '101' ? 'exam-101' : queryExam === '102' ? 'exam-102' : 'full';
  let selectedLevel = [1, 2, 3, 4].includes(Number(params.get('level'))) ? Number(params.get('level')) : 1;
  // Without the clock nothing runs out or gets worse on its own. The choice is remembered on this device.
  const CLOCK_KEY = 'rack-zero:clock';
  let untimed = (() => {
    if (params.has('clock')) return params.get('clock') === 'off';
    try { return localStorage.getItem(CLOCK_KEY) === 'off'; } catch { return false; }
  })();
  let currentSeed = pinnedSeed ?? rollRandomSeed();
  let hintsHidden = false;
  let occurrenceSeq = 0;

  const K = window.GAKernel(window.GAME_RULES);
  const META = window.RACK_ZERO_META;
  const HOST = window.RackHost;
  const SHELL = window.RackShell;
  // In the desktop app the blades are real Linux machines. Everywhere else they are simulated, and REAL stays null.
  let REAL = null;
  const AUDIO = window.RackAudio;

  // From Level 2 up, the player has to work out and type the fix: no fix buttons, no fix commands.
  const suggestsFixes = () => (K.S.difficulty || 1) === 1;

  const PROGRESS = window.RackProgress;
  const store = PROGRESS.shared;
  const DRILLS = window.RackDrills;
  const CATALOG = [...META.CATALOG, ...DRILLS.CATALOG];
  const drillsDue = (data) => PROGRESS.dueItems(data, DRILLS.CATALOG.map((c) => c.item), PROGRESS.dayOf()).length;
  const ITEMS = META.CATALOG.map((c) => c.item);
  let plannedDay = PROGRESS.dayOf();
  // The incidents of a review shift. Empty for a normal shift.
  let reviewItems = [];

  // Saved progress decides what comes first. A pinned ?seed= link stays the same shift for everyone.
  function shiftPlan() {
    plannedDay = PROGRESS.dayOf();
    if (reviewItems.length) return { items: reviewItems };
    const data = store.load();
    if (pinnedSeed || !Object.keys(data.items).length) return undefined;
    return { order: PROGRESS.orderFor(data, ITEMS, plannedDay, currentSeed) };
  }

  const applySessionReset = () => K.api.reset({ seed: currentSeed, split: 'showcase', difficulty: selectedLevel, scenario: selectedStage, plan: shiftPlan(), untimed });

  // The kernel must see this first reset, because Restart Shift repeats the last one it saw.
  window.__GA__ = K.api;
  applySessionReset();

  const canvas = document.getElementById('stage');
  const g = canvas.getContext('2d', { alpha: false });
  const hotspots = document.getElementById('hotspots');
  const stageBadge = document.getElementById('stage-badge');
  const clockBadge = document.getElementById('clock-badge');
  const slaBadge = document.getElementById('sla-badge');
  const secBadge = document.getElementById('sec-badge');
  const goalEl = document.getElementById('goal');
  const readyArt = document.querySelector('.ready-art');
  const muteBtns = [document.getElementById('mute'), document.getElementById('sound')];
  const resultBanner = document.getElementById('result-banner');
  const resultTitle = document.getElementById('result-title');
  const lossCauseEl = document.getElementById('loss-cause');
  const lossCauseText = document.getElementById('loss-cause-text');
  const resultSummary = document.getElementById('result-summary');
  const resultFigures = document.getElementById('result-figures');
  const debriefList = document.getElementById('debrief-list');
  const retryBtn = document.getElementById('retry');
  const retryMissedBtn = document.getElementById('retry-missed');
  const reviewBtn = document.querySelector('[data-ga-review]');
  const progressNote = document.getElementById('progress-note');
  const progressDialog = document.getElementById('progress-dialog');
  const progressStatus = document.getElementById('progress-status');
  const consoleEl = document.getElementById('console');
  const ticketHost = document.getElementById('ticket-host');
  const ticketSymptom = document.getElementById('ticket-symptom');
  const ticketFixes = document.getElementById('ticket-fixes');
  const ticketActions = document.getElementById('ticket-actions');
  const hintBtn = document.getElementById('btn-hint');
  const terminalStatus = document.getElementById('terminal-status');
  const terminalOutput = document.getElementById('terminal-output');
  const terminalForm = document.getElementById('terminal-form');
  const terminalPrompt = document.getElementById('terminal-prompt');
  const terminalInput = document.getElementById('terminal-input');
  const tabBtn = document.getElementById('btn-tab');
  const clockNote = document.getElementById('clock-note');
  const levelNote = document.getElementById('level-note');
  const toggleHintsBtn = document.getElementById('toggle-hints');
  const hudTutBtn = document.getElementById('btn-tutorial');
  const readyTutBtn = document.getElementById('btn-ready-tutorial');
  const tutCoach = document.getElementById('tutorial-coach');
  const tutStepBadge = document.getElementById('tut-step');
  const tutTitleEl = document.getElementById('tut-title');
  const tutBodyEl = document.getElementById('tut-body');
  const tutTryBtn = document.getElementById('tut-try-cmd');
  const tutFeedbackEl = document.getElementById('tut-feedback');
  const tutPrevBtn = document.getElementById('tut-prev');
  const tutNextBtn = document.getElementById('tut-next');
  const tutGuideBtn = document.getElementById('tut-guide-btn');
  const tutCloseBtn = document.getElementById('tut-close');
  const tutGuideDialog = document.getElementById('tutorial-guide');
  const tutGuideCloseBtn = document.getElementById('tut-guide-close');
  const hudLearnBtn = document.getElementById('btn-learn');
  const readyLearnBtn = document.getElementById('btn-ready-learn');
  const menuLearnBtn = document.getElementById('btn-menu-learn');
  const learnPanel = document.getElementById('learn-panel');
  const learnTopicEl = document.getElementById('learn-topic');
  const learnDistroRefEl = document.getElementById('learn-distro-ref');
  const learnShieldBtn = document.getElementById('learn-shield-btn');
  const learnGuideBtn = document.getElementById('learn-guide-btn');
  const learnCollapseBtn = document.getElementById('learn-collapse-btn');
  const learnOffBtn = document.getElementById('learn-off-btn');
  const learnBodyEl = document.getElementById('learn-body');
  const learnConceptEl = document.getElementById('learn-concept');
  const learnInspectBtn = document.getElementById('learn-inspect-btn');
  const learnInspectNoteEl = document.getElementById('learn-inspect-note');
  const learnInspectGroup = document.getElementById('learn-inspect-group');
  const learnExplainEl = document.getElementById('learn-explain');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

  const cmdHistory = [];
  let histPos = -1;
  let lastActionKey = '';
  let lastSyncKey = '';
  let lastFrameNow = 0;
  let reactionFlash = null;
  let probeConfirmed = false;
  let tutActive = false;
  let tutStep = 0;
  let tutStartResolved = 0;
  let tutFeedbackMsg = '';
  let tutFeedbackWarn = false;
  let tutSuggestedCmd = 'cat /etc/os-release';
  let learnMode = params.get('learn') === '1';
  let learnCollapsed = false;
  let learnShieldOn = true;
  let learnShieldArmedKey = '';
  let learnExplainMsg = '';
  let learnExplainWarn = false;
  let learnInspectCmd = 'cat /etc/os-release';
  // Hints shown so far, by the ticket's place in the shift. Kept outside the rules: hints cost nothing.
  const hintsShown = new Map();
  // What the player typed that did not work, by ticket: [{ typed, why, harmful }].
  const failedTries = new Map();
  const savedTickets = new Set();

  function noteFailure(index, typed, why, harmful = false) {
    if (index < 0 || !typed) return;
    const tries = failedTries.get(index) || [];
    const same = tries.find((t) => t.typed === typed);
    if (same) same.harmful ||= harmful;
    else tries.push({ typed, why, harmful });
    failedTries.set(index, tries);
  }

  const itemOf = (x) => META.itemId(x.rule, x.incident, x.family);
  const neededHelp = (i) => Boolean(hintsShown.get(i) || failedTries.get(i)?.some((t) => t.harmful));

  // Level 1 shows the fix on a button, so a fix there is practice, not proof.
  function outcomeOf(S, i) {
    if (!S.incidents[i].resolved) return 'missed';
    return neededHelp(i) || suggestsFixes() ? 'helped' : 'unaided';
  }

  // A closed ticket is saved at once. Tickets still open when the shift ends count as missed.
  function saveTickets() {
    const S = K.S;
    const ended = K.api.status() !== 'playing';
    S.incidents.forEach((x, i) => {
      if (savedTickets.has(i) || !(x.resolved || ended)) return;
      savedTickets.add(i);
      store.record({ item: itemOf(x), objectives: META.objectivesOf(x.rule, x.incident, x.family), outcome: outcomeOf(S, i), hints: hintsShown.get(i) || 0 });
    });
  }

  function backWhen(item) {
    const days = (store.load().items[item]?.due ?? 0) - PROGRESS.dayOf();
    return days <= 0 ? 'today' : days === 1 ? 'tomorrow' : `in ${days} days`;
  }

  function debriefItem(S, x, i) {
    const lesson = HOST.lessonById(x.rule, x.incident);
    const el = (tag, ...parts) => { const e = document.createElement(tag); e.append(...parts); return e; };
    const outcome = outcomeOf(S, i);
    const result = outcome === 'missed' ? 'Not fixed.' : outcome === 'unaided' ? 'Fixed on your own.' : 'Fixed with help.';
    const mark = el('span', x.resolved ? '✓' : '✗');
    mark.className = 'mark';
    const li = el('li', el('strong', mark, ` ${lesson.title} (${x.blade}, objective ${META.objectivesOf(x.rule, x.incident, x.family).join(' and ')})`));
    li.className = x.resolved ? 'is-fixed' : 'is-open';
    li.append(el('p', `${result} Next review: ${backWhen(itemOf(x))}.`));
    const tries = failedTries.get(i) || [];
    if (tries.length) {
      li.append(el('p', 'What did not work:'), el('ul', ...tries.slice(-5).map((t) => {
        const typed = el('code', t.typed);
        typed.className = 'typed';
        return el('li', typed, `: ${t.why}`);
      })));
    }
    li.append(el('p', `${lesson.why} One way that works: `, el('code', x.cmd)));
    return li;
  }

  const retryItems = (S) => [...new Set(S.incidents.filter((x, i) => !x.resolved || neededHelp(i)).map(itemOf))].slice(0, META.REVIEW_SIZE);

  function nextOcc(tag) {
    occurrenceSeq += 1;
    return `s${K.S.seed}-t${K.S.tick}-${tag}-${occurrenceSeq}`;
  }

  function appendLine(text, cls = '') {
    if (!text) return;
    const p = document.createElement('p');
    p.className = `term-line ${text.startsWith('[OK]') ? 'is-good' : cls}`.trim();
    p.textContent = text;
    terminalOutput.append(p);
    while (terminalOutput.children.length > 200) {
      terminalOutput.firstElementChild.remove();
    }
    terminalOutput.scrollTop = terminalOutput.scrollHeight;
  }

  function iconSvg(type) {
    if (type === 'ssh') return '<svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M4 5h16v14H4V5zm3 4v2h3v2H7v2l4-3-4-3zm5 5h5v-2h-5v2z"/></svg>';
    if (type === 'probe') return '<svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M10 2a8 8 0 105.3 14l4.4 4.3 1.4-1.4-4.3-4.4A8 8 0 0010 2zm0 2a6 6 0 110 12 6 6 0 010-12z"/></svg>';
    if (type === 'wait') return '<svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2a10 10 0 1010 10A10 10 0 0012 2zm1 11h5v-2h-4V6h-2v7z"/></svg>';
    if (type === 'shortcut') return '<svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M13 2L4 14h7l-1 8 10-12h-7l0-8z"/></svg>';
    return '<svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M21 7l-9-5-9 5v10l9 5 9-5V7zm-9 2l5.5-3.1L12 12 6.5 8.9 12 9z"/></svg>';
  }

  const fixActions = () => (suggestsFixes() ? K.api.legalActions().filter((a) => a.id.startsWith('act-')) : []);

  function resize() {
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(innerWidth * dpr);
    canvas.height = Math.round(innerHeight * dpr);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    artDrawn = -1;
  }

  // The picture on the start screen: a cabinet of servers whose drive lights form a slashed zero.
  let artDrawn = -1;
  let artSince = 0;
  function drawArt(now) {
    if (document.documentElement.dataset.gaState !== 'ready') { artSince = 0; return; }
    artSince ||= now;
    const motion = !reducedMotion.matches;
    // The lights flicker for less than five seconds and then rest, so nothing moves beside the text for long.
    now = Math.min(now, artSince + 4800);
    // They change slowly, so a few pictures a second are enough.
    const frame = motion ? Math.floor(now / 90) : 0;
    if (frame === artDrawn) return;
    artDrawn = frame;
    g.fillStyle = '#000000';
    g.fillRect(0, 0, innerWidth, innerHeight);
    const box = readyArt.getBoundingClientRect();
    if (!box.width) return;
    const units = 7;
    const rowsPerUnit = 4;
    const pitch = Math.min(box.height / (units * (rowsPerUnit + 1)), box.width / 34);
    const cols = Math.floor(box.width / pitch);
    const rows = units * (rowsPerUnit + 1) - 1;
    const top = box.top + (box.height - rows * pitch) / 2;
    const dot = pitch * 0.62;
    const mid = cols / 2;
    for (let row = 0; row < rows; row++) {
      // An empty row is the gap between two servers.
      if (row % (rowsPerUnit + 1) === rowsPerUnit) continue;
      for (let col = 0; col < cols; col++) {
        const x = (col + 0.5 - mid) / 11;
        const y = (row + 0.5 - rows / 2) / (rows / 2);
        const r = Math.abs(x) ** 2.6 + Math.abs(y) ** 2.6;
        const inner = Math.abs(x / 0.62) ** 2.6 + Math.abs(y / 0.76) ** 2.6;
        const lit = (r <= 1 && inner >= 1) || (inner < 1 && Math.abs(x + y * 0.62) < 0.13);
        const seed = Math.abs(Math.sin(row * 91.7 + col * 47.3) * 43758.5) % 1;
        if (lit) {
          const wave = motion ? Math.sin(now / 700 + seed * 40) : seed * 2 - 1;
          g.fillStyle = wave > 0.985 ? '#ffd9b8' : wave < -0.86 ? '#b3540d' : '#ff7a14';
        } else {
          g.fillStyle = seed > 0.985 ? '#35e07f' : '#242422';
        }
        g.fillRect(box.left + col * pitch, top + row * pitch, dot, dot);
      }
    }
  }

  // Shows on the blade itself whether the last action helped or did harm.
  function showReaction() {
    if (!reactionFlash) return;
    const { blade, ok } = reactionFlash;
    reactionFlash = null;
    const color = ok ? '#35e07f' : '#ff8078';
    hotspots.querySelector(`[data-ga-world-object="${blade}"]`)?.animate(
      reducedMotion.matches ? [{ outline: `3px solid ${color}` }, { outline: `3px solid ${color}` }] : [{ outline: `3px solid ${color}`, outlineOffset: '0px' }, { outline: '3px solid transparent', outlineOffset: '8px' }],
      { duration: 900, easing: 'ease-out' },
    );
  }

  let usingPointer = false;
  window.addEventListener('pointerdown', () => { usingPointer = true; }, true);
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Tab') usingPointer = false;
  }, true);

  // The blades, the fix buttons of Level 1 and the clock.
  function layoutHotspots() {
    const S = K.S;
    const legal = K.api.legalActions();
    const bladeSig = S.blades.map((b) => `${b.fault || '-'}:${b.osProbed ? 1 : 0}:${b.diagProbed ? 1 : 0}`).join('|');
    const key = `${S.seed}:${S.turn}:${S.tick}:${S.selectedBlade}:${S.freeOpsLeft}:${K.api.status()}:${hintsHidden}:${probeConfirmed}:${bladeSig}:${legal.map((a) => a.id).join(',')}`;
    if (key === lastActionKey) return;
    lastActionKey = key;

    const inRack = hotspots.contains(document.activeElement);
    const wasFocused = inRack || ticketActions.contains(document.activeElement) || ticketFixes.contains(document.activeElement);
    const prevAction = document.activeElement?.dataset?.gaAction;
    const span = (cls, text) => { const e = document.createElement('span'); e.className = cls; e.textContent = text; return e; };

    // 1) The whole blade is the button: SSH to the others, probe the current one.
    hotspots.replaceChildren(...S.blades.map((blade, idx) => {
      const current = idx === S.selectedBlade;
      const act = legal.find((a) => a.id === (current ? 'probe-host' : `ssh-${idx}`));
      const el = document.createElement(act ? 'button' : 'div');
      el.className = 'blade';
      el.dataset.gaWorldObject = blade.id;
      if (blade.fault) el.dataset.fault = blade.fault;
      if (current) el.setAttribute('aria-current', 'true');
      const os = blade.osProbed ? blade.distroName : 'OS unknown';
      const state = blade.fault ? (blade.diagProbed ? `Ticket ${blade.fault}` : 'Ticket open') : 'Healthy';
      el.append(span('blade-led', ''), span('blade-name', blade.id), span('blade-os', os), span('blade-state', state));
      if (act) {
        el.type = 'button';
        el.dataset.gaCard = act.id;
        el.dataset.gaAction = act.id;
        el.setAttribute('aria-label', `${act.label}. ${blade.id}, ${os}, ${state}`);
        if (current && !probeConfirmed) el.dataset.gaPrompt = act.id;
        el.append(span('blade-go', current ? 'Probe' : 'SSH'));
        el.addEventListener('click', () => triggerAction(act.id));
      }
      return el;
    }));
    showReaction();
    ticketActions.replaceChildren();
    ticketFixes.replaceChildren();

    if (K.api.status() !== 'playing') return;

    const addButton = (a, label, cls, place) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `hotspot ${cls}`;
      if (!a.idle) b.dataset.gaCard = a.id;
      b.dataset.gaAction = a.id;
      b.dataset.gaWorldObject = a.at || 'noc-clock';
      b.setAttribute('aria-label', a.label);
      b.innerHTML = `${iconSvg(a.type)}<span class="hs-label">${label}</span>`;
      b.addEventListener('click', () => triggerAction(a.id));
      place.append(b);
      return b;
    };

    // 2) Level 1 only: fixes and shortcuts for the current blade.
    fixActions().forEach((a, idx) => {
      const b = addButton(a, a.label, `ga-card ${a.type === 'shortcut' ? 'is-shortcut' : 'is-follow'}${hintsHidden ? ' hints-hidden' : ''}`, ticketFixes);
      if (probeConfirmed && idx === 0) b.dataset.gaPrompt = a.id;
    });

    // 3) The clock.
    const wait = legal.find((a) => a.id === 'wait');
    if (wait) addButton(wait, 'Wait', 'is-idle', ticketActions);

    if (wasFocused) {
      const nextFocus = (prevAction && document.querySelector(`#rack [data-ga-action="${prevAction}"], #ticket-bar [data-ga-action="${prevAction}"]`))
        || hotspots.querySelector('[data-ga-action]');
      nextFocus?.focus({ preventScroll: true });
    }
  }

  function syncUI() {
    const S = K.S;
    const st = K.api.status();
    const bladeSig = S.blades.map((b) => `${b.fault || '-'}:${b.osProbed ? 1 : 0}:${b.diagProbed ? 1 : 0}`).join('|');
    const gaState = document.documentElement.dataset.gaState || '';
    const syncKey = `${S.seed}:${S.turn}:${S.tick}:${S.selectedBlade}:${S.freeOpsLeft}:${st}:${gaState}:${tutActive ? 1 : 0}:${tutStep}:${learnMode ? 1 : 0}:${learnCollapsed ? 1 : 0}:${learnShieldOn ? 1 : 0}:${learnExplainMsg}:${hintsUsedFor(S)}:${probeConfirmed}:${selectedStage}:${selectedLevel}:${untimed}:${bladeSig}:${terminalStatus.textContent}`;
    if (syncKey === lastSyncKey && lastActionKey !== '') return;
    lastSyncKey = syncKey;
    REAL?.sync(S, st === 'playing' && gaState === 'playing');
    const active = S.blades[S.selectedBlade];

    toggleHintsBtn.hidden = !suggestsFixes();
    stageBadge.textContent = `L${S.difficulty || 1} · ${S.plan.items.length ? 'Review' : S.examMode === 'exam-101'
      ? '101-500'
      : S.examMode === 'exam-102'
        ? '102-500'
        : 'Full Shift'}`;
    clockBadge.textContent = S.untimed ? `Fixed ${S.faultsResolved}/${META.plannedFaults(S)}` : `Tick ${Math.min(S.tick, S.maxTicks)}/${S.maxTicks}`;
    document.documentElement.dataset.clock = S.untimed ? 'off' : 'on';
    slaBadge.textContent = `SLA ${S.sla}%`;
    secBadge.textContent = `SEC ${S.security}%`;
    slaBadge.className = `badge is-meter ${S.sla <= 30 ? 'is-danger' : S.sla <= 60 ? 'is-warn' : ''}`.trim();
    secBadge.className = `badge is-meter ${S.security <= 30 ? 'is-danger' : S.security <= 60 ? 'is-warn' : ''}`.trim();

    slaBadge.style.setProperty('--level', `${S.sla}%`);
    secBadge.style.setProperty('--level', `${S.security}%`);

    goalEl.textContent = probeConfirmed
      ? 'Find the cause of each ticket, then fix it.'
      : 'Check which Linux this is, then read the ticket.';
    const ticket = ticketLine(S, active);
    ticketHost.textContent = ticket.host;
    ticketSymptom.textContent = ticket.text;
    hintBtn.hidden = !active.fault || st !== 'playing';
    hintBtn.textContent = hintLabel(active);
    consoleEl.hidden = st !== 'playing';
    terminalPrompt.textContent = SHELL.promptFor(active);

    if (hudLearnBtn) {
      hudLearnBtn.textContent = learnMode ? 'Learn: On' : 'Learn: Off';
      hudLearnBtn.setAttribute('aria-pressed', String(learnMode));
    }
    if (readyLearnBtn) {
      readyLearnBtn.textContent = learnMode ? 'Learning Mode: On' : 'Learning Mode: Off';
      readyLearnBtn.setAttribute('aria-pressed', String(learnMode));
    }
    if (menuLearnBtn) {
      menuLearnBtn.textContent = learnMode ? 'Learning Mode: On' : 'Learning Mode: Off';
      menuLearnBtn.setAttribute('aria-pressed', String(learnMode));
    }

    for (const btn of document.querySelectorAll('[data-stage-mode]')) {
      btn.setAttribute('aria-pressed', String(btn.dataset.stageMode === selectedStage && !S.plan.items.length));
    }
    if (document.documentElement.dataset.gaState !== 'playing') syncReadyProgress(S);

    for (const btn of document.querySelectorAll('[data-level]')) {
      btn.setAttribute('aria-pressed', String(Number(btn.dataset.level) === selectedLevel));
    }
    levelNote.textContent = selectedLevel === 1
      ? 'Level 1 shows fix buttons beside the shortcuts to avoid, so its fixes count as practice with help.'
      : `Level ${selectedLevel}${selectedLevel === 4 ? ' (Pro)' : ''} has no fix buttons: type the repair yourself. ${{
        2: untimed ? 'You can recover from two wrong commands.' : 'You can recover from one wrong command.',
        3: untimed ? 'You can recover from two wrong commands, but a third can end the shift.' : 'You can usually recover from one wrong command, but rarely from two.',
        4: untimed ? 'One wrong command can end the shift.' : 'One wrong command ends most shifts, and so can fixing faults in the wrong order.',
      }[selectedLevel]}`;
    for (const btn of document.querySelectorAll('button[data-clock]')) {
      btn.setAttribute('aria-pressed', String((btn.dataset.clock === 'off') === untimed));
    }
    clockNote.textContent = untimed
      ? 'Take your time. Only harmful commands cost SLA and Security.'
      : 'Each fix uses up time, and open tickets cost SLA and Security.';

    if (st === 'playing') {
      resultBanner.hidden = true;
      lossCauseEl.hidden = true;
    } else {
      resultBanner.hidden = false;
      const planned = META.plannedFaults(S);
      const certified = st === 'won' && S.faultsResolved >= planned;
      resultBanner.dataset.outcome = st === 'lost' ? 'lost' : certified ? 'certified' : 'survived';
      resultTitle.textContent = st === 'lost' ? 'Rack tripped' : certified ? 'Rack certified' : 'Shift survived, not certified';
      if (st === 'lost') {
        const cause = S.lossCause || (S.sla <= 0 ? 'sla-breach' : 'security-compromise');
        lossCauseEl.dataset.gaCause = cause;
        lossCauseText.textContent = cause === 'sla-breach'
          ? 'SLA Uptime dropped to 0%.'
          : 'Security Integrity dropped to 0%.';
        lossCauseEl.hidden = false;
      } else {
        lossCauseEl.hidden = true;
      }
      const unaided = S.incidents.filter((x, i) => x.resolved && !hintsShown.get(i)).length;
      resultSummary.textContent = `${stageBadge.textContent}.${st === 'won' && !certified ? ' Fix every ticket to certify the rack.' : ''}`;
      resultFigures.replaceChildren(...[['Tickets fixed', `${S.faultsResolved} of ${planned}`], ['Without hints', unaided], ['SLA', `${S.sla}%`], ['Security', `${S.security}%`]].map(([name, value]) => {
        const row = document.createElement('div');
        row.append(Object.assign(document.createElement('dt'), { textContent: name }), Object.assign(document.createElement('dd'), { textContent: value }));
        return row;
      }));
      debriefList.replaceChildren(...S.incidents.map((x, i) => debriefItem(S, x, i)));
      const again = retryItems(S).length;
      retryMissedBtn.hidden = !again;
      retryMissedBtn.textContent = `Retry Missed (${again})`;
    }

    layoutHotspots();
    renderTutorial();
    renderLearnPanel();
  }

  // Which ticket of the shift is open on this blade.
  const ticketIndex = (S, blade) => S.incidents.findLastIndex((x) => x.blade === blade.id && !x.resolved);
  document.getElementById('btn-exam').addEventListener('click', () => { window.location.href = 'exam.html'; });
  function syncReadyProgress(S) {
    const data = store.load();
    const due = PROGRESS.dueItems(data, ITEMS, PROGRESS.dayOf()).length;
    const inReview = S.plan.items.length > 0;
    reviewBtn.hidden = !due && !inReview;
    reviewBtn.textContent = inReview ? `Review (${S.plan.items.length})` : `Review Due (${Math.min(due, META.REVIEW_SIZE)})`;
    reviewBtn.setAttribute('aria-pressed', String(inReview));
    const weak = PROGRESS.weakest(PROGRESS.objectiveMap(data, CATALOG)).map((o) => `${o.id} ${o.name}`);
    const drills = drillsDue(data);
    document.querySelector('#btn-drills strong').textContent = drills ? `Drills (${drills} due)` : 'Drills';
    const questions = PROGRESS.dueQuestions(data, PROGRESS.dayOf()).length;
    document.querySelector('#btn-exam strong').textContent = questions ? `Exam Mode (${questions} due)` : 'Exam Mode';
    progressNote.hidden = !weak.length;
    const waiting = [due && `${due} ${due === 1 ? 'fault' : 'faults'}`, drills && `${drills} ${drills === 1 ? 'drill' : 'drills'}`].filter(Boolean).join(' and ');
    progressNote.textContent = `${waiting ? `Due for review: ${waiting}.` : 'Nothing is due for review today.'} Weakest: ${weak.join(', ')}.`;
  }

  function renderProgress() {
    const el = (tag, text, attrs = {}) => { const e = document.createElement(tag); e.textContent = text; for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); return e; };
    const data = store.load();
    const today = PROGRESS.dayOf();
    const rows = PROGRESS.objectiveMap(data, CATALOG);
    const covered = rows.filter((o) => o.items);
    const weight = (list) => list.reduce((sum, o) => sum + o.weight, 0);
    document.getElementById('progress-summary').textContent = `Due for review: ${PROGRESS.dueItems(data, ITEMS, today).length} faults and ${drillsDue(data)} drills. The game has practice for ${covered.length} of ${rows.length} objectives, ${weight(covered)} of ${weight(rows)} exam weight points.${store.isSaving() ? '' : ' This browser is not saving progress. Export a file before you close the page.'}`;
    // The table below says the same in words.
    document.getElementById('readiness').replaceChildren(...['101-500', '102-500'].map((exam) => {
      const line = el('div', '', { class: 'ready-exam' });
      const bar = el('div', '', { class: 'ready-bar' });
      bar.append(...rows.filter((o) => o.exam === exam).map((o) => el('i', '', { 'data-status': o.status, style: `--w:${o.weight};--level:${Math.round((o.level || 0) * 100)}%`, title: `${o.id} ${o.name}` })));
      line.append(el('b', exam), bar);
      return line;
    }));
    const weak = PROGRESS.weakest(rows, 5);
    document.getElementById('weakest-list').replaceChildren(...(weak.length
      ? weak.map((o) => el('li', `${o.id} ${o.name} (weight ${o.weight}): ${o.unaided} of ${o.attempts} solved on your own.`))
      : [el('li', covered.some((o) => o.status !== 'new') ? 'None. Everything you have tried is strong.' : 'Play a shift or do some drills to find out.')]));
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

  const hintsUsedFor = (S) => hintsShown.get(ticketIndex(S, S.blades[S.selectedBlade])) || 0;

  // From Level 2 up the ladder stops at the syntax with blanks. Only Level 1 ends with the whole command.
  function hintLadder(blade) {
    const lesson = HOST.lessonOf(blade);
    if (!lesson) return [];
    return suggestsFixes() ? [...lesson.hints, `Type: ${lesson.answer}`] : lesson.hints;
  }

  function hintLabel(blade) {
    const total = hintLadder(blade).length;
    const used = Math.min(hintsUsedFor(K.S), total);
    return used < total ? `Hint ${used + 1}/${total}` : 'Repeat Hint';
  }

  function giveHint() {
    const S = K.S;
    const active = S.blades[S.selectedBlade];
    if (!active.fault) {
      appendLine(`[HINT] ${active.id} has no open ticket. ssh to a blade that has one.`, 'is-warn');
      return;
    }
    const ladder = hintLadder(active);
    const next = Math.min(hintsUsedFor(S) + 1, ladder.length);
    hintsShown.set(ticketIndex(S, active), next);
    appendLine(`[HINT ${next}/${ladder.length}] ${ladder[next - 1]}`, 'is-warn');
    terminalStatus.textContent = next < ladder.length ? 'Hint shown. Type hint for more help.' : 'Last hint shown.';
    terminalStatus.dataset.gaAudioOccurrence = nextOcc('hint');
    syncUI();
  }

  function ticketLine(S, active) {
    const host = `${active.id} · ${active.osProbed ? active.distroName : 'OS unknown'}`;
    if (active.fault) return { host, text: `${META.symptomOf(active)}.` };
    const others = S.blades.filter((b) => b.fault).map((b) => b.id);
    return { host, text: `No open ticket. ${others.length ? `Needs you: ${others.join(', ')}.` : 'All clear for now. Wait for the next ticket.'}` };
  }

  // A first place to look, used by the tutorial.
  function diagCmdFor(blade) {
    const n = META.namesOf(blade);
    const verify = blade.distroFamily === 'deb' ? 'dpkg -V' : 'rpm -V';
    return ({
      K1: `systemctl status ${n.unit}`, K2: `${verify} ${n.pkg}`, K3: 'ps aux', K4: 'df -h', K5: `id ${n.user}`, K6: 'timedatectl', K7: 'ip route', K8: 'journalctl',
    })[blade.fault] || 'hostnamectl';
  }

  function pickOtherBlade(S) {
    const faulted = S.blades.find((b, i) => i !== S.selectedBlade && b.fault);
    if (faulted) return faulted;
    return S.blades.find((b, i) => i !== S.selectedBlade) || S.blades[0];
  }

  function pkgToolFor(blade) {
    const d = META.DISTROS.find((x) => x.id === blade.distroId);
    if (d) return d.pkgTool;
    return blade.distroFamily === 'deb' ? 'apt / dpkg' : blade.distroFamily === 'suse' ? 'zypper / rpm' : 'dnf / rpm';
  }

  // Without the clock, what a step costs in ticks means nothing.
  const ticks = (text) => (K.S.untimed ? text.replace(/ \((?:0 ticks|1 tick)\)|^0 ticks(?: \(free hop\))?\. /, '') : text);

  function renderLearnPanel() {
    if (!learnPanel) return;
    const S = K.S;
    const playing = document.documentElement.dataset.gaState === 'playing' && K.api.status() === 'playing';
    const visible = learnMode && playing;
    learnPanel.hidden = !visible;
    if (!visible) return;

    const active = S.blades[S.selectedBlade];
    if (learnShieldBtn) {
      learnShieldBtn.textContent = learnShieldOn ? 'Safety Net: On' : 'Safety Net: Off';
      learnShieldBtn.setAttribute('aria-pressed', String(learnShieldOn));
    }
    if (learnCollapseBtn) {
      learnCollapseBtn.textContent = learnCollapsed ? 'Show' : 'Hide';
      learnCollapseBtn.setAttribute('aria-expanded', String(!learnCollapsed));
    }
    if (learnBodyEl) {
      learnBodyEl.hidden = learnCollapsed;
    }

    if (active.osProbed) {
      learnDistroRefEl.textContent = `${active.distroShort} · pkg: ${pkgToolFor(active)} · admin: ${active.adminGroup} · log: ${active.authLog}`;
    } else {
      learnDistroRefEl.textContent = ticks(`Host ${active.id}: OS unknown. Probe first (0 ticks).`);
    }

    if (!active.osProbed) {
      learnTopicEl.textContent = 'Step 1 · OS Discovery';
      learnConceptEl.textContent = ticks(`Linux commands depend on the distro. Check /etc/os-release on ${active.id} first (0 ticks).`);
      learnInspectCmd = 'cat /etc/os-release';
      learnInspectBtn.textContent = `Inspect: ${learnInspectCmd}`;
      learnInspectNoteEl.textContent = ticks('0 ticks. Shows the distro and its family.');
      learnInspectGroup.hidden = false;
    } else if (active.fault) {
      const lesson = HOST.lessonOf(active);
      const used = hintsUsedFor(S);
      learnTopicEl.textContent = used ? `${active.fault} · ${lesson.title}` : `Ticket ${active.fault}`;
      learnConceptEl.textContent = used
        ? hintLadder(active).slice(0, used).join('\n')
        : 'Read the ticket. Which part of the system could cause it, and which command shows the state of that part?';
      learnInspectCmd = '';
      learnInspectGroup.hidden = true;
    } else {
      const otherFaulted = S.blades.find((b, i) => i !== S.selectedBlade && b.fault);
      learnTopicEl.textContent = 'Blade Healthy';
      if (otherFaulted) {
        learnConceptEl.textContent = `${active.id} (${active.distroShort}) is healthy! Switch to ${otherFaulted.id} to inspect the next alert.`;
        learnInspectCmd = `ssh ${otherFaulted.id}`;
        learnInspectBtn.textContent = `Switch: ${learnInspectCmd}`;
        learnInspectNoteEl.textContent = ticks('0 ticks (free hop). Connects your terminal to the alerting blade.');
      } else {
        learnConceptEl.textContent = 'All blades are clean. More tickets are on their way: pass the time until they arrive.';
        learnInspectCmd = 'wait';
        learnInspectBtn.textContent = 'Advance: wait';
        learnInspectNoteEl.textContent = '1 tick. Monitors the healthy rack and checks for new incidents.';
      }
      learnInspectGroup.hidden = false;
    }

    if (learnExplainMsg) {
      learnExplainEl.textContent = learnExplainMsg;
      learnExplainEl.className = learnExplainWarn ? 'is-warn' : '';
      learnExplainEl.hidden = false;
    } else {
      learnExplainEl.hidden = true;
    }
  }

  function setLearnMode(next, msg = '') {
    learnMode = Boolean(next);
    learnShieldArmedKey = '';
    if (learnMode) {
      learnCollapsed = false;
      if (tutActive) closeTutorial();
      learnExplainMsg = msg || 'Learning Mode on: live Linux tips and Safety Net active.';
      learnExplainWarn = false;
    } else {
      learnExplainMsg = '';
      learnExplainWarn = false;
    }
    syncUI();
  }

  function openQuickGuide() {
    if (!tutGuideDialog || tutGuideDialog.open) return;
    if (typeof tutGuideDialog.showModal === 'function') tutGuideDialog.showModal();
    else tutGuideDialog.setAttribute('open', '');
  }

  function closeQuickGuide() {
    if (!tutGuideDialog || !tutGuideDialog.open) return;
    if (typeof tutGuideDialog.close === 'function') tutGuideDialog.close();
    else tutGuideDialog.removeAttribute('open');
  }

  function renderTutorial() {
    if (!tutCoach) return;
    const S = K.S;
    const playing = document.documentElement.dataset.gaState === 'playing' && K.api.status() === 'playing';
    const visible = tutActive && playing;
    tutCoach.hidden = !visible;
    if (hudTutBtn) hudTutBtn.setAttribute('aria-expanded', String(visible));
    if (!visible) {
      if (tutGuideDialog?.open && (!playing || (!tutActive && !learnMode))) {
        closeQuickGuide();
      }
      return;
    }

    const active = S.blades[S.selectedBlade];
    tutCoach.classList.toggle('is-done', tutStep >= 4);
    tutPrevBtn.hidden = tutStep === 0;
    tutNextBtn.textContent = tutStep >= 4 ? 'Done' : (tutStep === 3 ? 'Finish' : 'Next');

    if (tutStep === 0) {
      tutStepBadge.textContent = 'Step 1/4';
      tutTitleEl.textContent = ticks('Discover the Blade OS (0 ticks)');
      tutBodyEl.textContent = `Check which Linux ${active.id} runs. Type cat /etc/os-release or click Probe.`;
      tutSuggestedCmd = 'cat /etc/os-release';
      tutTryBtn.textContent = `Try: ${tutSuggestedCmd}`;
      tutTryBtn.hidden = false;
    } else if (tutStep === 1) {
      const dCmd = diagCmdFor(active);
      tutStepBadge.textContent = 'Step 2/4';
      tutTitleEl.textContent = ticks('Diagnose Before Fixing (0 ticks)');
      tutBodyEl.textContent = active.fault
        ? `Looking around is free. The ticket above the terminal says: ${META.symptomOf(active)}.`
        : 'Looking around is free. Run a quick host check in the shell.';
      tutSuggestedCmd = dCmd;
      tutTryBtn.textContent = `Try: ${tutSuggestedCmd}`;
      tutTryBtn.hidden = false;
    } else if (tutStep === 2) {
      tutStepBadge.textContent = 'Step 3/4';
      tutTitleEl.textContent = ticks('Fix the Cause (1 tick)');
      if (active.fault) {
        tutBodyEl.textContent = `Type the command that fixes ${active.id}${suggestsFixes() ? ', or click a fix button' : ''}. Stuck? Type hint, and again for the next hint.`;
        tutSuggestedCmd = 'hint';
        tutTryBtn.textContent = `Try: ${tutSuggestedCmd}`;
        tutTryBtn.hidden = false;
      } else {
        const target = pickOtherBlade(S);
        tutBodyEl.textContent = `${active.id} is healthy. Switch to ${target.id} to practice a fix.`;
        tutSuggestedCmd = `ssh ${target.id}`;
        tutTryBtn.textContent = `Try: ${tutSuggestedCmd}`;
        tutTryBtn.hidden = false;
      }
    } else if (tutStep === 3) {
      const target = pickOtherBlade(S);
      tutStepBadge.textContent = 'Step 4/4';
      tutTitleEl.textContent = 'Switch Blades';
      tutBodyEl.textContent = `Type ssh ${target.id} or click ${target.label} to work on another blade. Fix every ticket to certify the rack.`;
      tutSuggestedCmd = `ssh ${target.id}`;
      tutTryBtn.textContent = `Try: ${tutSuggestedCmd}`;
      tutTryBtn.hidden = false;
    } else {
      tutStepBadge.textContent = 'Complete';
      tutTitleEl.textContent = 'Ready for the Night Shift';
      tutBodyEl.textContent = `Keep SLA and Security above 0% until ${S.untimed ? 'every ticket is fixed' : 'dawn'}. Type tutorial anytime to reopen.`;
      tutTryBtn.hidden = true;
    }

    if (tutFeedbackMsg) {
      tutFeedbackEl.textContent = tutFeedbackMsg;
      tutFeedbackEl.className = tutFeedbackWarn ? 'is-warn' : '';
      tutFeedbackEl.hidden = false;
    } else {
      tutFeedbackEl.hidden = true;
    }
  }

  function openTutorial(fromReady = false) {
    if (learnMode) {
      learnMode = false;
      learnShieldArmedKey = '';
    }
    if (fromReady && document.documentElement.dataset.gaState === 'ready') {
      document.querySelector('[data-ga-ui="start"]')?.click();
    }
    tutActive = true;
    if (tutStep >= 4 || fromReady) {
      tutStep = 0;
    }
    tutStartResolved = K.S.faultsResolved;
    tutFeedbackMsg = '';
    tutFeedbackWarn = false;
    syncUI();
  }

  function closeTutorial() {
    tutActive = false;
    tutFeedbackMsg = '';
    tutFeedbackWarn = false;
    if (!learnMode) closeQuickGuide();
    syncUI();
  }

  function triggerAction(actionId, deferAudio = false, preLog = null, typedReason = null, typed = null) {
    const blade0 = K.S.blades[K.S.selectedBlade];
    const button = REAL && typed === null && META.FAULT_CATALOG[blade0.fault]?.actions.find((a) => a.id === actionId);
    if (button) {
      // On a real machine a fix button types its command. The machine then shows what came of it.
      REAL.run(META.describeAction(blade0, button).cmd);
      return true;
    }
    const isViolate = K.api.actionTags(actionId).some((t) => t.endsWith(':violate'));
    if (isViolate) {
      const blade = K.S.blades[K.S.selectedBlade];
      const label = typed ?? K.api.legalActions().find((a) => a.id === actionId)?.label;
      noteFailure(ticketIndex(K.S, blade), label, typedReason || HOST.lessonOf(blade)?.harm || '', true);
    }
    if (learnMode && learnShieldOn && !REAL && isViolate && K.api.status() === 'playing') {
      const guardKey = `${K.S.tick}:${K.S.selectedBlade}:${actionId}:${typedReason || ''}`;
      if (learnShieldArmedKey !== guardKey) {
        learnShieldArmedKey = guardKey;
        const active = K.S.blades[K.S.selectedBlade];
        const reason = typedReason || `${HOST.lessonOf(active)?.harm ?? 'That command causes a penalty on this blade.'}`;
        const hint = ' Type hint for help, or repeat the command to take the penalty.';
        learnExplainMsg = `Safety Net paused risky fix: ${reason}${hint}`;
        learnExplainWarn = true;
        learnCollapsed = false;
        appendLine(`[LEARN SAFETY NET] 0 SLA/SEC lost. ${reason}${hint}`, 'is-warn');
        const occ = nextOcc('learn-guard');
        terminalStatus.textContent = 'Safety Net paused risky command. See Learning Mode tip.';
        terminalStatus.dataset.gaAudioOccurrence = occ;
        syncUI();
        const playCue = () => {
          AUDIO.unlock();
          AUDIO.playTick(occ);
        };
        if (deferAudio) setTimeout(playCue, 0);
        else playCue();
        return false;
      }
    }

    const before = K.S.blades[K.S.selectedBlade];
    const lesson = HOST.lessonOf(before);
    const ok = K.api.step(actionId);
    if (!ok) return false;
    learnShieldArmedKey = '';
    if (preLog) appendLine(preLog.text, preLog.cls);
    const S = K.S;
    const ev = S.lastEvent;
    const st = K.api.status();

    let statusMsg = `Executed ${actionId}.`;
    let soundType = 'tick';

    if (ev?.kind === 'probe') {
      probeConfirmed = true;
      terminalStatus.dataset.gaConfirmed = 'probe-host';
      const active = S.blades[S.selectedBlade];
      const f = active.fault ? META.FAULT_CATALOG[active.fault] : null;
      statusMsg = `Probed ${active.id}: ${active.distroShort}${f ? ` · ${f.ruleId}` : ' · OK'}`;
      reactionFlash = { blade: active.id, ok: true, at: lastFrameNow };
      appendLine(`$ hostnamectl\nOS: ${active.distroName} (${active.distroFamily.toUpperCase()})${f ? `\nTICKET [${f.ruleId}]: ${META.symptomOf(active)}` : '\nSystem healthy.'}`, 'is-ok');
      if (tutActive && tutStep === 0) {
        tutStep = 1;
        tutFeedbackMsg = `Detected ${active.distroShort} on ${active.id}.`;
        tutFeedbackWarn = false;
      }
      if (learnMode) {
        learnExplainMsg = f
          ? `This is ${active.distroShort}. Find the cause of the ticket before you change anything.`
          : `Found ${active.distroShort}. This blade is healthy — switch to an alerting blade.`;
        learnExplainWarn = false;
      }
    } else if (ev?.kind === 'ssh') {
      statusMsg = `SSH switched to ${ev.blade}.`;
      reactionFlash = { blade: ev.blade, ok: true, at: lastFrameNow };
      appendLine(`$ ssh root@${ev.blade}\nConnected to ${ev.blade}.`, 'is-cmd');
      if (tutActive && tutStep === 3) {
        tutStep = 4;
        tutFeedbackMsg = `Switched to ${ev.blade}. Tutorial complete!`;
        tutFeedbackWarn = false;
      }
      if (learnMode) {
        const active = S.blades[S.selectedBlade];
        learnExplainMsg = active.osProbed
          ? `Connected to ${ev.blade} (${active.distroShort}).`
          : `Connected to ${ev.blade}. Probe /etc/os-release first to see its Linux distro.`;
        learnExplainWarn = false;
      }
    } else if (ev?.kind === 'remediate' && ev.outcome === 'success') {
      statusMsg = `${ev.blade}: ticket ${ev.rule} closed.`;
      soundType = 'success';
      reactionFlash = { blade: ev.blade, ok: true, at: lastFrameNow };
      appendLine(`[OK] ${ev.blade}: ticket ${ev.rule} closed. ${lesson.why}`, 'is-ok');
      if (tutActive && tutStep <= 2 && S.faultsResolved > tutStartResolved) {
        tutStep = 3;
        tutFeedbackMsg = `Ticket ${ev.rule} closed on ${ev.blade}.`;
        tutFeedbackWarn = false;
      }
      if (learnMode) {
        learnExplainMsg = `Fixed. ${lesson.why}`;
        learnExplainWarn = false;
      }
    } else if (ev?.kind === 'remediate' && ev.outcome === 'violate') {
      statusMsg = `${ev.blade}: ticket ${ev.rule} is still open.`;
      soundType = 'costly';
      reactionFlash = { blade: ev.blade, ok: false, at: lastFrameNow };
      appendLine(`[ERR] ${ev.blade}: that cost SLA and security. ${typedReason ? '' : lesson.harm}`.trim(), 'is-err');
      if (tutActive && tutStep <= 2) {
        tutFeedbackMsg = 'That shortcut drained SLA/Security. Look for the cause, or type hint.';
        tutFeedbackWarn = true;
      }
      if (learnMode) {
        learnExplainMsg = `Penalty applied: ${typedReason || lesson.harm}`;
        learnExplainWarn = true;
      }
    } else if (ev?.kind === 'wait') {
      statusMsg = `Shift tick ${S.tick}/${S.maxTicks}.`;
      reactionFlash = { blade: S.blades[S.selectedBlade].id, ok: true, at: lastFrameNow };
      appendLine(`[TICK ${S.tick}/${S.maxTicks}] Monitored rack.`, 'is-warn');
      if (learnMode) {
        learnExplainMsg = `Clock advanced to Tick ${S.tick}/${S.maxTicks}. Check for any yellow blade alerts.`;
        learnExplainWarn = false;
      }
    }

    const occ = nextOcc(st === 'playing' ? soundType : st);
    terminalStatus.textContent = statusMsg;
    terminalStatus.dataset.gaAudioOccurrence = occ;
    if (st !== 'playing') {
      resultBanner.dataset.gaAudioOccurrence = occ;
    }

    syncUI();

    const playCue = () => {
      AUDIO.unlock();
      if (st === 'won') AUDIO.playWin(occ);
      else if (st === 'lost') AUDIO.playLoss(occ);
      else if (soundType === 'success') AUDIO.playSuccess(occ);
      else if (soundType === 'costly') AUDIO.playCostly(occ);
      else AUDIO.playTick(occ);
    };
    if (deferAudio) setTimeout(playCue, 0);
    else playCue();
    return true;
  }

  // A command ended on a real blade. The game looks at the machine itself, so any repair that works counts.
  async function afterRealCommand(index, exitCode, raw) {
    const S = K.S;
    const blade = S.blades[index];
    if (K.api.status() !== 'playing' || index !== S.selectedBlade) return;
    const fault = blade.fault;
    const incident = blade.incident;
    if (/os-release|hostnamectl|lsb_release/.test(raw) && exitCode === 0 && K.api.legalActions().some((a) => a.id === 'probe-host')) {
      K.api.step('probe-host');
      probeConfirmed = true;
      if (tutActive && tutStep === 0) tutStep = 1;
      syncUI();
    } else if (tutActive && tutStep === 1 && raw && exitCode === 0) {
      tutStep = 2;
      tutStartResolved = S.faultsResolved;
      syncUI();
    }
    if (!fault || !raw) return;
    const { fixed, harm } = await REAL.check(index);
    // The learner may have moved on while the machine was being looked at.
    if (K.S !== S || S.selectedBlade !== index || blade.fault !== fault || blade.incident !== incident || K.api.status() !== 'playing') return;
    const pick = (kind) => K.api.legalActions().find((a) => K.api.actionTags(a.id).some((t) => t.endsWith(`:${kind}`)))?.id;
    if (harm.length && pick('violate')) {
      const reason = REAL_HARM[harm[0]] ?? HOST.lessonOf(blade).harm;
      appendLine(`$ ${raw}\n${reason}`, 'is-err');
      triggerAction(pick('violate'), false, null, reason, raw);
    }
    if (fixed && K.api.status() === 'playing') triggerAction(pick('follow'), false, null, null, raw);
    else if (exitCode !== 0) noteFailure(ticketIndex(S, blade), raw, `It ended with exit code ${exitCode}.`);
  }

  const REAL_HARM = {
    logs: 'That deleted the logs of the whole blade.',
    sshd: 'That turned off SSH, so nobody can log in to this blade.',
    etc: 'That changed the modes of files in /etc that every program must read.',
    sudo: 'That took the SUID bit from sudo, so sudo no longer works.',
  };

  function runTerminalLine(raw) {
    AUDIO.unlock();
    const S = K.S;
    const active = S.blades[S.selectedBlade];
    appendLine(`${SHELL.promptFor(active)}${raw}`, 'is-cmd');
    if (raw.trim()) {
      cmdHistory.push(raw);
      histPos = cmdHistory.length;
    }
    const parsed = SHELL.parseCommand(raw, S);
    terminalPrompt.textContent = SHELL.promptFor(active);
    if (parsed.kind === 'noop') return;
    if (parsed.kind === 'clear') {
      terminalOutput.replaceChildren();
      return;
    }
    if (parsed.kind === 'hint') {
      giveHint();
      return;
    }
    if (parsed.kind === 'tutorial') {
      appendLine(parsed.out, 'is-ok');
      openTutorial(false);
      terminalStatus.textContent = 'Interactive LPIC-1 tutorial opened.';
      return;
    }
    if (parsed.kind === 'learn') {
      const next = parsed.mode === 'on' ? true : parsed.mode === 'off' ? false : !learnMode;
      appendLine(next ? 'Learning Mode enabled. Tips and Safety Net active.' : 'Learning Mode disabled.', 'is-ok');
      setLearnMode(next);
      terminalStatus.textContent = next ? 'Learning Mode enabled.' : 'Learning Mode disabled.';
      return;
    }
    if (parsed.kind === 'diag') {
      appendLine(parsed.out, parsed.exitCode === 0 ? 'is-ok' : 'is-err');
      let probedNow = false;
      if (parsed.probe && K.api.legalActions().some((a) => a.id === 'probe-host')) {
        K.api.step('probe-host');
        probeConfirmed = true;
        probedNow = true;
        terminalStatus.dataset.gaConfirmed = 'probe-host';
        reactionFlash = { blade: active.id, ok: true, at: lastFrameNow };
      }
      if (tutActive) {
        if (tutStep === 0 && (probedNow || active.osProbed)) {
          tutStep = 1;
          tutFeedbackMsg = `Detected ${active.distroShort} on ${active.id}.`;
          tutFeedbackWarn = false;
        } else if (tutStep === 1 && parsed.exitCode === 0) {
          tutStep = 2;
          tutStartResolved = K.S.faultsResolved;
          tutFeedbackMsg = 'Looking around is free.';
          tutFeedbackWarn = false;
        }
      }
      if (learnMode) {
        if (parsed.exitCode !== 0) {
          learnExplainMsg = `That command reported a problem on ${active.id}. The output says why, and the Chart button lists each distro's tools.`;
          learnExplainWarn = true;
        } else if (probedNow) {
          learnExplainMsg = `Detected ${active.distroShort}! Now find the cause of the ticket.`;
          learnExplainWarn = false;
        } else {
          learnExplainMsg = 'Looking around is free. Review the output, then fix the fault.';
          learnExplainWarn = false;
        }
      }
      const occ = nextOcc('diag');
      // Silence looks like a fault to a beginner, so the line above the terminal explains it.
      terminalStatus.textContent = parsed.exitCode === 0
        ? (parsed.out ? `Inspected ${active.id}.` : 'Done. No output is normal here.')
        : (parsed.out ? `Command error (exit ${parsed.exitCode}).` : `Nothing found (exit ${parsed.exitCode}).`);
      terminalStatus.dataset.gaAudioOccurrence = occ;
      syncUI();
      AUDIO.playTick(occ);
      return;
    }
    if (parsed.kind === 'action' && parsed.actionId === 'wait' && S.untimed) {
      appendLine('This shift has no clock, so there is nothing to wait for. Fix the open tickets to get new ones.', 'is-warn');
      terminalStatus.textContent = 'No clock in this shift.';
      terminalStatus.dataset.gaAudioOccurrence = nextOcc('no-clock');
      return;
    }
    if (parsed.kind === 'action') {
      // The parser already changed the simulated host. A fix closes the ticket; anything else leaves it open.
      const preLog = parsed.text ? { text: parsed.text, cls: parsed.bad ? 'is-err' : 'is-ok' } : null;
      triggerAction(parsed.actionId, false, preLog, parsed.reason, raw.trim());
      return;
    }
    const ticket = ticketIndex(S, active);
    if (parsed.kind === 'unsupported') {
      noteFailure(ticket, raw.trim(), 'This lab does not simulate that command, so it may still be right on a real server.');
      if (parsed.text) appendLine(parsed.text, 'is-ok');
      appendLine(`[LAB] ${parsed.out}`, 'is-warn');
      if (learnMode) {
        learnExplainMsg = 'That command is not simulated in this lab. No penalty.';
        learnExplainWarn = false;
        syncUI();
      }
      const occ = nextOcc('cli-unsupported');
      terminalStatus.textContent = 'Not simulated in this lab. No penalty.';
      terminalStatus.dataset.gaAudioOccurrence = occ;
      AUDIO.playTick(occ);
      return;
    }
    if (parsed.kind === 'info') {
      const note = parsed.still ? '[LAB] Something changed, but the ticket is still open.' : parsed.out.split('\n')[0];
      appendLine(parsed.out);
      if (parsed.still) {
        appendLine(note, 'is-warn');
        noteFailure(ticket, raw.trim(), 'It changed something, but the ticket stayed open.');
      }
      if (learnMode) {
        learnExplainMsg = note.replace('[LAB] ', '');
        learnExplainWarn = false;
        syncUI();
      }
      const occ = nextOcc('cli-info');
      terminalStatus.textContent = note.replace('[LAB] ', '') || 'Done.';
      terminalStatus.dataset.gaAudioOccurrence = occ;
      AUDIO.playTick(occ);
      return;
    }
    appendLine(parsed.out, parsed.exitCode === 0 ? 'is-ok' : 'is-err');
    if (parsed.exitCode !== 0) noteFailure(ticket, raw.trim(), parsed.out.split('\n')[0]);
    if (learnMode) {
      learnExplainMsg = `${parsed.out.split('\n')[0]} Try man <command> for help.`;
      learnExplainWarn = true;
      syncUI();
    }
    const occ = nextOcc('cli-err');
    terminalStatus.textContent = parsed.out.split('\n')[0];
    terminalStatus.dataset.gaAudioOccurrence = occ;
    AUDIO.playCostly(occ);
  }

  terminalForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const raw = terminalInput.value;
    terminalInput.value = '';
    runTerminalLine(raw);
  });

  // When a tip or the keyboard takes room from the terminal, the newest line stays in view.
  let atEnd = true;
  let shownHeight = 0;
  terminalOutput.addEventListener('scroll', () => {
    // A change of size also moves the end away. Only the player's own scrolling counts.
    if (terminalOutput.clientHeight !== shownHeight) return;
    atEnd = terminalOutput.scrollHeight - terminalOutput.scrollTop - shownHeight < 24;
  }, { passive: true });
  new ResizeObserver(() => {
    shownHeight = terminalOutput.clientHeight;
    if (atEnd) terminalOutput.scrollTop = terminalOutput.scrollHeight;
  }).observe(terminalOutput);

  terminalInput.addEventListener('keydown', (e) => {
    // The arrow and Tab keys belong to the input method while it converts text.
    if (e.isComposing || e.keyCode === 229) return;
    if (e.key === 'Tab') {
      if (!e.shiftKey && terminalInput.value.trim().length > 0) {
        e.preventDefault();
        const comp = SHELL.completeLine(terminalInput.value, K.S);
        terminalInput.value = comp.text;
        if (comp.options.length > 1) appendLine(`Completions: ${comp.options.join('  ')}`, 'is-warn');
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (histPos > 0) {
        histPos -= 1;
        terminalInput.value = cmdHistory[histPos] || '';
      }
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (histPos < cmdHistory.length - 1) {
        histPos += 1;
        terminalInput.value = cmdHistory[histPos] || '';
      } else {
        histPos = cmdHistory.length;
        terminalInput.value = '';
      }
    }
  });

  tabBtn.addEventListener('click', () => {
    const comp = SHELL.completeLine(terminalInput.value, K.S);
    terminalInput.value = comp.text;
    if (comp.options.length > 1) appendLine(`Completions: ${comp.options.join('  ')}`, 'is-warn');
    terminalInput.focus();
  });

  for (const btn of document.querySelectorAll('.tok-btn')) {
    btn.addEventListener('click', () => {
      terminalInput.value = btn.dataset.cmd;
      terminalInput.focus();
    });
  }

  toggleHintsBtn.addEventListener('click', () => {
    hintsHidden = !hintsHidden;
    toggleHintsBtn.setAttribute('aria-pressed', String(hintsHidden));
    toggleHintsBtn.textContent = hintsHidden ? 'Show Labels' : 'Hide Labels';
    lastActionKey = '';
    layoutHotspots();
  });

  for (const btn of muteBtns) {
    btn.addEventListener('click', () => {
      AUDIO.unlock();
      const next = AUDIO.toggleMute();
      for (const b of muteBtns) {
        b.setAttribute('aria-pressed', String(next));
        b.textContent = next ? 'Sound: Off' : 'Sound: On';
      }
    });
  }

  function startAgain(items) {
    AUDIO.unlock();
    reviewItems = items;
    if (!pinnedSeed) currentSeed = rollRandomSeed();
    probeConfirmed = false;
    delete terminalStatus.dataset.gaConfirmed;
    reactionFlash = null;
    tutStep = 0;
    tutFeedbackMsg = '';
    tutFeedbackWarn = false;
    learnShieldArmedKey = '';
    learnExplainMsg = learnMode ? 'New shift started in Learning Mode. Check /etc/os-release first.' : '';
    learnExplainWarn = false;
    applySessionReset();
    tutStartResolved = K.S.faultsResolved;
    terminalOutput.replaceChildren();
    appendLine(items.length ? `Review shift: ${items.length} ${items.length === 1 ? 'fault' : 'faults'} to fix again. Inspect blade OS first.` : `New shift #${currentSeed}. Inspect blade OS first.`, 'is-ok');
    const occ = nextOcc('retry');
    terminalStatus.textContent = 'New shift ready. Inspect OS via cat /etc/os-release.';
    terminalStatus.dataset.gaAudioOccurrence = occ;
    syncUI();
    AUDIO.playRetry(occ);
  }

  retryBtn.addEventListener('click', () => startAgain([]));
  retryMissedBtn.addEventListener('click', () => startAgain(retryItems(K.S)));

  // From the Ready screen: a fresh shift with the current choices.
  function prepareShift(items = [], reroll = true) {
    reviewItems = items;
    if (reroll && !pinnedSeed) currentSeed = rollRandomSeed();
    probeConfirmed = false;
    delete terminalStatus.dataset.gaConfirmed;
    applySessionReset();
    syncUI();
  }

  const isReady = () => document.documentElement.dataset.gaState === 'ready';
  document.getElementById('end-reset').addEventListener('click', () => prepareShift());
  // A page left open overnight plans again, so what is due today comes first.
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && isReady() && plannedDay !== PROGRESS.dayOf()) prepareShift();
  });
  reviewBtn.addEventListener('click', () => {
    prepareShift(K.S.plan.items.length ? [] : PROGRESS.dueItems(store.load(), ITEMS, PROGRESS.dayOf()).slice(0, META.REVIEW_SIZE));
  });

  for (const btn of document.querySelectorAll('[data-ga-progress]')) {
    btn.addEventListener('click', () => {
      progressStatus.textContent = '';
      renderProgress();
      progressDialog.showModal();
    });
  }

  document.getElementById('drills-dialog').addEventListener('close', () => syncReadyProgress(K.S));

  document.getElementById('export-progress').addEventListener('click', () => {
    // The Android app saves files itself, because its web view cannot download them.
    if (window.RackZeroApp) {
      window.RackZeroApp.saveFile('rack-zero-progress.json', store.exportText());
      progressStatus.textContent = 'Choose where to save rack-zero-progress.json.';
      return;
    }
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([store.exportText()], { type: 'application/json' }));
    link.download = 'rack-zero-progress.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 10000);
    progressStatus.textContent = 'Saved as rack-zero-progress.json in your downloads.';
  });

  const importFile = document.getElementById('import-file');
  document.getElementById('import-progress').addEventListener('click', () => importFile.click());
  importFile.addEventListener('change', async () => {
    const file = importFile.files[0];
    importFile.value = '';
    if (!file) return;
    const ok = file.size < 1e6 && store.importText(await file.text().catch(() => ''));
    renderProgress();
    if (ok && isReady()) prepareShift(reviewItems, false);
    progressStatus.textContent = ok ? 'Imported and joined with the progress in this browser.' : 'That file is not a Rack Zero progress file. Nothing changed.';
  });

  for (const btn of document.querySelectorAll('[data-stage-mode]')) {
    btn.addEventListener('click', () => {
      selectedStage = btn.dataset.stageMode;
      prepareShift();
    });
  }

  for (const btn of document.querySelectorAll('[data-level]')) {
    btn.addEventListener('click', () => {
      selectedLevel = Number(btn.dataset.level);
      prepareShift(reviewItems, false);
    });
  }

  for (const btn of document.querySelectorAll('button[data-clock]')) {
    btn.addEventListener('click', () => {
      untimed = btn.dataset.clock === 'off';
      try { localStorage.setItem(CLOCK_KEY, btn.dataset.clock); } catch { /* The choice lasts until the page closes. */ }
      prepareShift(reviewItems, false);
    });
  }

  document.querySelector('[data-new-seed]')?.addEventListener('click', () => {
    currentSeed = rollRandomSeed();
    prepareShift(reviewItems, false);
  });

  document.querySelector('[data-ga-ui="start"]')?.addEventListener('click', () => {
    AUDIO.unlock();
    const occ = nextOcc('start');
    terminalStatus.textContent = `Shift started on ${K.S.blades[K.S.selectedBlade].id}.`;
    terminalStatus.dataset.gaAudioOccurrence = occ;
    appendLine('SSH online. Type cat /etc/os-release or help.', 'is-ok');
    AUDIO.playStart(occ);
    setTimeout(() => {
      if (document.documentElement.dataset.gaState === 'playing') syncUI();
    }, 0);
  });

  readyTutBtn?.addEventListener('click', () => {
    openTutorial(true);
  });

  hudTutBtn?.addEventListener('click', () => {
    if (document.documentElement.dataset.gaState === 'ready') {
      openTutorial(true);
    } else if (tutActive) {
      closeTutorial();
    } else {
      openTutorial(false);
    }
  });

  tutTryBtn?.addEventListener('click', () => {
    if (!tutSuggestedCmd) return;
    if (REAL) { REAL.put(tutSuggestedCmd); return; }
    terminalInput.value = tutSuggestedCmd;
    terminalInput.focus();
  });

  tutPrevBtn?.addEventListener('click', () => {
    tutStep = Math.max(0, tutStep - 1);
    tutFeedbackMsg = '';
    tutFeedbackWarn = false;
    renderTutorial();
  });

  tutNextBtn?.addEventListener('click', () => {
    if (tutStep >= 4) {
      closeTutorial();
      return;
    }
    tutStep = Math.min(4, tutStep + 1);
    tutStartResolved = K.S.faultsResolved;
    tutFeedbackMsg = '';
    tutFeedbackWarn = false;
    renderTutorial();
  });

  tutCloseBtn?.addEventListener('click', closeTutorial);

  tutGuideBtn?.addEventListener('click', openQuickGuide);
  learnGuideBtn?.addEventListener('click', openQuickGuide);

  tutGuideDialog?.addEventListener('close', () => {
    tutGuideDialog.returnValue = '';
  });

  if (tutGuideDialog && !('closedBy' in HTMLDialogElement.prototype)) {
    const outside = (e) => {
      const r = tutGuideDialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    let pressedOutside = false;
    tutGuideDialog.addEventListener('pointerdown', (e) => { pressedOutside = outside(e); });
    tutGuideDialog.addEventListener('pointerup', (e) => {
      if (pressedOutside && outside(e)) closeQuickGuide();
    });
  }

  for (const btn of document.querySelectorAll('[data-ga-learn="toggle"]')) {
    btn.addEventListener('click', () => {
      setLearnMode(!learnMode);
    });
  }

  learnShieldBtn?.addEventListener('click', () => {
    learnShieldOn = !learnShieldOn;
    learnShieldArmedKey = '';
    learnExplainMsg = learnShieldOn
      ? 'Safety Net on: risky commands pause with an explanation before draining SLA.'
      : 'Safety Net off: commands run directly so you can test real exam penalties.';
    learnExplainWarn = false;
    syncUI();
  });

  learnCollapseBtn?.addEventListener('click', () => {
    learnCollapsed = !learnCollapsed;
    syncUI();
  });

  learnOffBtn?.addEventListener('click', () => {
    setLearnMode(false);
  });

  learnInspectBtn?.addEventListener('click', () => {
    if (!learnInspectCmd) return;
    if (REAL) { REAL.put(learnInspectCmd); return; }
    terminalInput.value = learnInspectCmd;
    terminalInput.focus();
  });

  hintBtn.addEventListener('click', giveHint);

  let lifeRevision = 0;
  let lifeLastAction = null;

  K.on((ev, act) => {
    if (ev === 'reset' || ev === 'restore') {
      lifeRevision = 0;
      lifeLastAction = null;
      lastSyncKey = '';
      lastActionKey = '';
      if (ev === 'reset') {
        hintsShown.clear();
        failedTries.clear();
        savedTickets.clear();
      }
      learnShieldArmedKey = '';
      learnExplainMsg = '';
      learnExplainWarn = false;
      probeConfirmed = Boolean(K.S.turn > 0 || K.S.blades[K.S.selectedBlade]?.osProbed);
      if (probeConfirmed) terminalStatus.dataset.gaConfirmed = 'probe-host';
      else delete terminalStatus.dataset.gaConfirmed;
      reactionFlash = null;
      syncUI();
    } else if (ev === 'step') {
      lifeRevision += 1;
      lifeLastAction = act?.id ?? null;
      saveTickets();
      syncUI();
    }
  });

  window.addEventListener('ga:run-state', syncUI);
  // A phone's keyboard makes the page short. It stays in this layout until the keyboard is gone,
  // so that a button does not move away under the finger that takes the focus from the input.
  function watchKeyboard() {
    const root = document.documentElement;
    const short = matchMedia('(pointer: coarse)').matches && innerHeight < 640 && window.RackFold.now()?.mode !== 'book';
    if (!short) delete root.dataset.typing;
    else if (document.activeElement === terminalInput) root.dataset.typing = 'true';
  }
  const relayout = () => {
    watchKeyboard();
    resize();
    lastActionKey = '';
    syncUI();
  };
  window.addEventListener('resize', relayout);
  window.addEventListener('rackfold', relayout);
  window.addEventListener('keydown', (e) => {
    if (document.documentElement.dataset.gaState !== 'playing') return;
    if (document.querySelector('dialog:modal')) return;
    if (document.activeElement === terminalInput || document.activeElement?.closest('#real-terminals')) return;
    if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      terminalInput.focus();
      return;
    }
    if (e.code === 'Space' && !e.repeat) {
      // Space belongs to the focused control. After a mouse click on the rack it still means "wait".
      const control = document.activeElement?.closest('button, a, input, select, textarea, [tabindex]');
      if (control && (!hotspots.contains(control) || !usingPointer)) return;
      e.preventDefault();
      triggerAction('wait');
    }
  });

  function loop(now) {
    lastFrameNow = now;
    drawArt(now);
    requestAnimationFrame(loop);
  }

  window.__GA_LIFE__ = () => {
    const S = K.S;
    return {
      actors: S.blades.map((blade, idx) => ({
        id: blade.id,
        ...(({ x, y, height }) => ({ x: Math.round(x), y: Math.round(y), height: Math.round(height) }))(hotspots.children[idx].getBoundingClientRect()),
        revision: idx === S.selectedBlade ? lifeRevision : 0,
        action: idx === S.selectedBlade ? lifeLastAction : null,
        state: idx === S.selectedBlade && lifeLastAction ? 'reacting' : (blade.fault ? 'alert' : 'idle'),
      })),
    };
  };

  if (window.RackMachines) {
    const { openRealRack } = await import('/desktop/real-rack.js');
    REAL = await openRealRack({
      dock: document.getElementById('terminal-dock'),
      onCommand: afterRealCommand,
      onHint: giveHint,
      onSsh: (id) => {
        const go = K.api.legalActions().find((a) => a.type === 'ssh' && a.at === id);
        if (go) { triggerAction(go.id); REAL.focus(); }
      },
      onState: (index, state) => {
        if (index !== K.S.selectedBlade) return;
        terminalStatus.textContent = { starting: `Starting ${K.S.blades[index].id}...`, up: `Connected to ${K.S.blades[index].id}.` }[state] ?? `${K.S.blades[index].id} is off.`;
        if (state === 'up') { lastSyncKey = ''; syncUI(); REAL.focus(); }
      },
    });
  }

  resize();
  syncUI();
  requestAnimationFrame(loop);
  window.__GA_READY__ = true;
})();
