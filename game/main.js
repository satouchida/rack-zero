// Rack Zero: Night Shift — 2D Canvas Rack Renderer, Spatial Hotspots, Live SSH Terminal & Game API.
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
  const g = canvas.getContext('2d', { alpha: false, desynchronized: true });
  const hotspots = document.getElementById('hotspots');
  const stageBadge = document.getElementById('stage-badge');
  const clockBadge = document.getElementById('clock-badge');
  const slaBadge = document.getElementById('sla-badge');
  const secBadge = document.getElementById('sec-badge');
  const goalEl = document.getElementById('goal');
  const muteBtn = document.getElementById('mute');
  const resultBanner = document.getElementById('result-banner');
  const resultTitle = document.getElementById('result-title');
  const lossCauseEl = document.getElementById('loss-cause');
  const lossCauseText = document.getElementById('loss-cause-text');
  const resultSummary = document.getElementById('result-summary');
  const debriefList = document.getElementById('debrief-list');
  const retryBtn = document.getElementById('retry');
  const retryMissedBtn = document.getElementById('retry-missed');
  const reviewBtn = document.querySelector('[data-ga-review]');
  const progressNote = document.getElementById('progress-note');
  const progressDialog = document.getElementById('progress-dialog');
  const progressStatus = document.getElementById('progress-status');
  const consoleEl = document.getElementById('console');
  const ticketText = document.getElementById('ticket-text');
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
  const hudEl = document.getElementById('hud');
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
  let cachedBox = null;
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
    const li = el('li', el('strong', `${x.resolved ? '✓' : '✗'} ${lesson.title} (${x.blade}, objective ${META.objectivesOf(x.rule, x.incident, x.family).join(' and ')})`));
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
    p.className = `term-line ${cls}`.trim();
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

  // The rack is a strip under the HUD. The console (ticket, coaching, terminal) takes the rest of the screen.
  // On an open foldable it stays left of the crease, and the terminal is on the right.
  function computeRackBox() {
    const fold = window.RackFold.now();
    const W = fold?.mode === 'book' ? fold.start : innerWidth;
    const H = innerHeight;
    const top = Math.ceil(hudEl.getBoundingClientRect().bottom) + 6;
    const phone = W < 760;
    const tall = fold?.mode === 'book' && H >= 700;
    const bladeH = tall ? 108 : phone ? 52 : 84;
    const rackBottom = top + (phone ? bladeH * 2 + 6 : bladeH);
    const rows = Math.ceil(fixActions().length / (phone ? 2 : 4));
    const buttonRows = !suggestsFixes() ? 0 : phone ? rows : 1;
    // With the keyboard open there is no room for the rack: the console covers it.
    const bottom = document.documentElement.dataset.typing ? top - 12 : rackBottom + buttonRows * 52;
    cachedBox = { W, H, top, tall, bladeH, rackBottom, bottom };
    consoleEl.style.top = `${bottom + 6}px`;
    consoleEl.style.maxHeight = fold?.mode === 'table' ? `${fold.start - bottom - 6}px` : '';
    return cachedBox;
  }

  const fixActions = () => (suggestsFixes() ? K.api.legalActions().filter((a) => a.id.startsWith('act-')) : []);

  function safeRackBox() {
    return cachedBox || computeRackBox();
  }

  function resize() {
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(innerWidth * dpr);
    canvas.height = Math.round(innerHeight * dpr);
    canvas.style.width = `${innerWidth}px`;
    canvas.style.height = `${innerHeight}px`;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    computeRackBox();
  }

  const SSH_BUTTON_W = 68;

  function roundBox(r, pad = 0) {
    g.beginPath();
    if (g.roundRect) g.roundRect(r.x - pad, r.y - pad, r.w + pad * 2, r.h + pad * 2, 8 + pad);
    else g.rect(r.x - pad, r.y - pad, r.w + pad * 2, r.h + pad * 2);
  }

  function bladeRects(box) {
    const phone = box.W < 760;
    const padX = phone ? 8 : 12;
    const gap = phone ? 6 : 10;
    const cols = phone ? 2 : 4;
    const w = Math.floor((box.W - padX * 2 - gap * (cols - 1)) / cols);
    return [0, 1, 2, 3].map((i) => ({
      x: padX + (i % cols) * (w + gap),
      y: box.top + Math.floor(i / cols) * (box.bladeH + gap),
      w,
      h: box.bladeH,
    }));
  }

  function drawWorld(now) {
    const S = K.S;
    const st = K.api.status();
    const box = safeRackBox();
    const W = box.W;
    const H = box.H;
    const phone = W < 760;
    const rects = bladeRects(box);
    const motion = !reducedMotion.matches;
    const playClipBottom = box.bottom + 4;

    g.fillStyle = '#000000';
    g.fillRect(0, 0, W, H);

    // Rack strip: fans, packets, alerts and reaction flashes stay above the console.
    g.save();
    g.beginPath();
    g.rect(0, 0, W, playClipBottom);
    g.clip();

    if (st === 'won') {
      const grad = g.createLinearGradient(0, 0, 0, playClipBottom);
      grad.addColorStop(0, '#062c22');
      grad.addColorStop(1, '#071426');
      g.fillStyle = grad;
      g.fillRect(0, 0, W, playClipBottom);
    } else if (st === 'lost') {
      const grad = g.createLinearGradient(0, 0, 0, playClipBottom);
      grad.addColorStop(0, '#2b090e');
      grad.addColorStop(1, '#090910');
      g.fillStyle = grad;
      g.fillRect(0, 0, W, playClipBottom);
    }

    g.strokeStyle = 'rgba(51, 201, 255, 0.08)';
    g.lineWidth = 1;
    for (let gx = 0; gx < W; gx += 48) {
      g.beginPath(); g.moveTo(gx, box.top); g.lineTo(gx, playClipBottom); g.stroke();
    }

    // Inter-blade fiber links & moving telemetry packets
    const linkPairs = W < 760 ? [[0, 1], [1, 3], [2, 3]] : [[0, 1], [1, 2], [2, 3]];
    linkPairs.forEach(([i, j], idx) => {
      const a = rects[i];
      const b = rects[j];
      const ax = a.x + a.w / 2;
      const ay = a.y + a.h / 2;
      const bx = b.x + b.w / 2;
      const by = b.y + b.h / 2;
      const faulted = Boolean(S.blades[i].fault || S.blades[j].fault);
      g.strokeStyle = st === 'lost' ? '#ff5252' : faulted ? '#ffa81a' : '#2eff8b';
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(ax, ay);
      g.lineTo(bx, by);
      g.stroke();

      const t = motion ? ((now / (faulted ? 900 : 1400) + idx * 0.27) % 1) : 0.5;
      const px = ax + (bx - ax) * t;
      const py = ay + (by - ay) * t;
      g.fillStyle = st === 'lost' ? '#ffc9c9' : faulted ? '#ffe62e' : '#5cffa5';
      g.beginPath();
      g.arc(px, py, 4.5, 0, Math.PI * 2);
      g.fill();
    });

    // Server blades
    S.blades.forEach((blade, idx) => {
      const r = rects[idx];
      const selected = idx === S.selectedBlade;
      const faulted = Boolean(blade.fault);

      g.fillStyle = selected ? '#0b3575' : '#0a1222';
      g.strokeStyle = st === 'lost' ? '#ff5252' : selected ? '#66e0ff' : faulted ? '#ffa81a' : '#9db2d4';
      g.lineWidth = selected ? 4 : 2;
      roundBox(r);
      g.fill();
      g.stroke();

      const pulse = motion ? 0.8 + 0.2 * Math.sin(now / (faulted ? 180 : 620) + idx) : 0.9;
      g.fillStyle = st === 'lost'
        ? `rgba(255, 82, 82, ${pulse})`
        : faulted
          ? `rgba(255, 168, 26, ${pulse})`
          : `rgba(46, 255, 139, ${pulse})`;
      g.fillRect(r.x + 8, r.y + 8, r.w - 16, 4);

      // Text on the left, fan and activity bars in the middle, and room for the SSH button on the right.
      const textX = r.x + 10;
      g.fillStyle = '#ffffff';
      g.font = `700 ${phone ? 15 : 17}px ui-monospace, monospace`;
      g.fillText(blade.label, textX, r.y + (phone ? 27 : 32));
      g.font = `600 ${phone ? 14 : 15}px ui-monospace, monospace`;
      if (!phone || box.tall) {
        g.fillStyle = blade.osProbed ? '#66e0ff' : '#bccade';
        g.fillText(blade.osProbed ? blade.distroShort : 'OS UNKNOWN', textX, r.y + (phone ? 47 : 52));
      }
      g.fillStyle = faulted ? '#ffe62e' : '#5cffa5';
      g.fillText(faulted ? (blade.diagProbed ? `TICKET ${blade.fault}` : 'TICKET') : 'OK', textX, r.y + (box.tall ? 84 : phone ? 43 : 72));

      const midX = textX + (phone ? 78 : 124);
      const barAreaW = r.x + r.w - SSH_BUTTON_W - 10 - midX;
      if (barAreaW >= 30 && !phone) {
        const fanCx = midX + barAreaW / 2;
        const fanCy = r.y + 30;
        const fanR = 9;
        g.strokeStyle = faulted ? '#ffc21a' : '#33c9ff';
        g.lineWidth = 2;
        g.beginPath();
        g.arc(fanCx, fanCy, fanR, 0, Math.PI * 2);
        g.stroke();
        const angle = motion ? (now / (faulted ? 110 : 280) + idx) : idx;
        for (let b = 0; b < 3; b++) {
          const a = angle + (b * Math.PI * 2) / 3;
          g.beginPath();
          g.moveTo(fanCx, fanCy);
          g.lineTo(fanCx + Math.cos(a) * fanR, fanCy + Math.sin(a) * fanR);
          g.stroke();
        }
        const barCount = 6;
        const barStep = Math.floor(barAreaW / barCount);
        const barMaxH = 22;
        const barBaseY = r.y + r.h - 10;
        for (let bi = 0; bi < barCount; bi++) {
          const wave = motion
            ? 0.5 + 0.5 * Math.sin(now / 159 + idx * 1.15 + bi * (Math.PI / 4))
            : 0.45 + 0.2 * ((bi + idx) % 2);
          const barH = Math.max(3, Math.round(barMaxH * wave));
          const barX = midX + bi * barStep;
          const barW = Math.max(3, barStep - 3);
          g.fillStyle = '#000000';
          g.fillRect(barX, barBaseY - barMaxH, barW, barMaxH);
          g.fillStyle = wave > 0.52
            ? (st === 'lost' ? '#ff6b6b' : faulted ? '#ffe62e' : '#33c9ff')
            : '#10203f';
          g.fillRect(barX, barBaseY - barH, barW, barH);
        }
      }

      // Action reaction flash (expanding animated halo under normal motion, sharp static mark in reduced motion)
      if (reactionFlash && reactionFlash.blade === blade.id) {
        const elapsed = Math.max(0, now - reactionFlash.at);
        const age = motion ? elapsed / 900 : 0;
        if (age < 1) {
          g.save();
          g.strokeStyle = reactionFlash.ok ? '#2eff8b' : '#ff6b6b';
          g.lineWidth = 5;
          const pad = 4 + 14 * age;
          roundBox(r, pad);
          g.stroke();
          g.fillStyle = reactionFlash.ok ? 'rgba(46, 255, 139, 0.12)' : 'rgba(255, 107, 107, 0.12)';
          g.fillRect(r.x + 4, r.y + 4, r.w - 8, r.h - 8);
          g.restore();
        }
      }
    });

    g.restore();
  }

  let suppressNextHotspotClick = false;
  let usingPointer = false;
  window.addEventListener('pointerdown', () => {
    suppressNextHotspotClick = false;
    usingPointer = true;
  }, true);
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Tab') usingPointer = false;
  }, true);

  function bindHotspotAction(btn, actionId) {
    btn.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'touch' || e.button > 0) return;
      suppressNextHotspotClick = true;
      triggerAction(actionId, true);
    });
    btn.addEventListener('click', () => {
      if (suppressNextHotspotClick) {
        suppressNextHotspotClick = false;
        return;
      }
      triggerAction(actionId, false);
    });
  }

  function bladeActionAtPoint(clientX, clientY) {
    if (document.documentElement.dataset.gaState !== 'playing' || K.api.status() !== 'playing') return null;
    const rects = bladeRects(safeRackBox());
    const idx = rects.findIndex((r) => clientX >= r.x && clientX <= r.x + r.w && clientY >= r.y && clientY <= r.y + r.h);
    if (idx < 0) return null;
    const legal = K.api.legalActions();
    if (idx !== K.S.selectedBlade) {
      const sshId = `ssh-${idx}`;
      return legal.some((a) => a.id === sshId) ? sshId : null;
    }
    return legal.some((a) => a.id === 'probe-host') ? 'probe-host' : null;
  }

  canvas.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'touch' || e.button > 0) return;
    const act = bladeActionAtPoint(e.clientX, e.clientY);
    if (!act) return;
    suppressNextHotspotClick = true;
    triggerAction(act, true);
  });
  canvas.addEventListener('click', (e) => {
    if (suppressNextHotspotClick) {
      suppressNextHotspotClick = false;
      return;
    }
    const act = bladeActionAtPoint(e.clientX, e.clientY);
    if (act) triggerAction(act, false);
  });
  canvas.addEventListener('mousemove', (e) => {
    canvas.style.cursor = bladeActionAtPoint(e.clientX, e.clientY) ? 'pointer' : 'default';
  });

  function layoutHotspots() {
    const S = K.S;
    const legal = K.api.legalActions();
    const bladeSig = S.blades.map((b) => `${b.fault || '-'}:${b.osProbed ? 1 : 0}:${b.diagProbed ? 1 : 0}`).join('|');
    const key = `${S.seed}:${S.turn}:${S.tick}:${S.selectedBlade}:${S.freeOpsLeft}:${K.api.status()}:${hintsHidden}:${probeConfirmed}:${bladeSig}:${innerWidth}x${innerHeight}:${safeRackBox().W}:${safeRackBox().top}:${legal.map((a) => a.id).join(',')}`;
    if (key === lastActionKey) return;
    lastActionKey = key;

    const wasFocused = hotspots.contains(document.activeElement) || ticketActions.contains(document.activeElement);
    const prevAction = document.activeElement?.dataset?.gaAction;

    const box = computeRackBox();
    const rects = bladeRects(box);
    const phone = box.W < 760;
    hotspots.replaceChildren();
    ticketActions.replaceChildren();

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
      if (place) Object.assign(b.style, place);
      bindHotspotAction(b, a.id);
      (place ? hotspots : ticketActions).append(b);
      return b;
    };
    const px = (left, top, width, height) => ({ left: `${left}px`, top: `${top}px`, width: `${width}px`, height: `${height}px` });

    // 1) One button per blade: SSH to the others, probe the current one.
    for (const a of legal.filter((x) => x.id.startsWith('ssh-') || x.id === 'probe-host')) {
      const r = rects[a.id === 'probe-host' ? S.selectedBlade : a.targetIndex];
      // On the open Fold the whole system name stands above the button.
      const place = box.tall
        ? px(r.x + r.w - 66, r.y + r.h - 50, 60, 44)
        : px(r.x + r.w - SSH_BUTTON_W - 4, r.y + Math.round((r.h - 44) / 2) + (phone ? 2 : 4), SSH_BUTTON_W, 44);
      const b = addButton(a, a.id === 'probe-host' ? 'Probe' : 'SSH', 'ga-card is-compact', place);
      if (a.id === 'probe-host' && !probeConfirmed) b.dataset.gaPrompt = a.id;
    }

    // 2) Level 1 only: fixes and shortcuts for the current blade.
    const fixes = fixActions();
    const cols = phone ? 2 : Math.max(1, fixes.length);
    const gap = 8;
    const btnW = Math.min(250, Math.floor((box.W - 16 - gap * (cols - 1)) / cols));
    fixes.forEach((a, idx) => {
      const row = Math.floor(idx / cols);
      const inRow = Math.min(cols, fixes.length - row * cols);
      const left = Math.round((box.W - inRow * btnW - (inRow - 1) * gap) / 2) + (idx % cols) * (btnW + gap);
      const cls = `ga-card ${a.type === 'shortcut' ? 'is-shortcut' : 'is-follow'}${hintsHidden ? ' hints-hidden' : ''}`;
      const b = addButton(a, a.label, cls, px(left, box.rackBottom + 8 + row * 52, btnW, 44));
      if (probeConfirmed && idx === 0) b.dataset.gaPrompt = a.id;
    });

    // 3) The clock lives in the ticket bar.
    const wait = legal.find((a) => a.id === 'wait');
    if (wait) addButton(wait, 'Wait', 'is-idle');

    if (wasFocused) {
      const nextFocus = (prevAction && hotspots.querySelector(`[data-ga-action="${prevAction}"]`))
        || hotspots.querySelector('[data-ga-action]:not([data-ga-action="wait"])')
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
    if (syncKey === lastSyncKey && lastActionKey !== '') {
      drawWorld(lastFrameNow);
      return;
    }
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
    slaBadge.className = `badge ${S.sla <= 30 ? 'is-danger' : S.sla <= 60 ? 'is-warn' : ''}`.trim();
    secBadge.className = `badge ${S.security <= 30 ? 'is-danger' : S.security <= 60 ? 'is-warn' : ''}`.trim();

    slaBadge.style.setProperty('--level', `${S.sla}%`);
    secBadge.style.setProperty('--level', `${S.security}%`);

    goalEl.textContent = probeConfirmed
      ? 'Find the cause of each ticket, then fix it.'
      : 'Check which Linux this is, then read the ticket.';
    ticketText.textContent = ticketLine(S, active);
    ticketText.classList.toggle('is-open', Boolean(active.fault));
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
      const bannerTop = computeRackBox().rackBottom + 8;
      resultBanner.style.top = `${bannerTop}px`;
      resultBanner.style.maxHeight = `${innerHeight - bannerTop - 12}px`;
      resultBanner.hidden = false;
      const planned = META.plannedFaults(S);
      const certified = st === 'won' && S.faultsResolved >= planned;
      resultBanner.dataset.outcome = st === 'lost' ? 'lost' : certified ? 'certified' : 'survived';
      resultTitle.textContent = st === 'lost' ? 'RACK TRIPPED — POSTMORTEM' : certified ? 'RACK CERTIFIED' : 'SHIFT SURVIVED — NOT CERTIFIED';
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
      resultSummary.textContent = `${stageBadge.textContent} · Fixed ${S.faultsResolved} of ${planned}, ${unaided} without hints · SLA ${S.sla}% · SEC ${S.security}%${st === 'won' && !certified ? ' · Fix every ticket to certify the rack.' : ''}`;
      debriefList.replaceChildren(...S.incidents.map((x, i) => debriefItem(S, x, i)));
      const again = retryItems(S).length;
      retryMissedBtn.hidden = !again;
      retryMissedBtn.textContent = `Retry Missed (${again})`;
    }

    layoutHotspots();
    renderTutorial();
    renderLearnPanel();
    drawWorld(lastFrameNow);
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
    document.getElementById('btn-drills').textContent = drills ? `Drills (${drills} due)` : 'Drills';
    const questions = PROGRESS.dueQuestions(data, PROGRESS.dayOf()).length;
    document.getElementById('btn-exam').textContent = questions ? `Exam Mode (${questions} due)` : 'Exam Mode';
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
    if (active.fault) return `${host} · Ticket: ${META.symptomOf(active)}.`;
    const others = S.blades.filter((b) => b.fault).map((b) => b.id);
    return `${host} · No open ticket. ${others.length ? `Needs you: ${others.join(', ')}.` : 'All clear for now. Wait for the next ticket.'}`;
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

  terminalInput.addEventListener('keydown', (e) => {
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

  muteBtn.addEventListener('click', () => {
    AUDIO.unlock();
    const next = AUDIO.toggleMute();
    muteBtn.setAttribute('aria-pressed', String(next));
    muteBtn.textContent = next ? 'Sound: Off' : 'Sound: On';
  });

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
  // The Pause button and longer goals can give the header another line.
  let hudHeight = 0;
  new ResizeObserver(() => {
    if (hudEl.offsetHeight === hudHeight) return;
    hudHeight = hudEl.offsetHeight;
    relayout();
  }).observe(hudEl);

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
    drawWorld(now);
    requestAnimationFrame(loop);
  }

  window.__GA_LIFE__ = () => {
    const S = K.S;
    const rects = bladeRects(safeRackBox());
    return {
      actors: S.blades.map((blade, idx) => ({
        id: blade.id,
        x: Math.round(rects[idx].x + 28),
        y: Math.round(rects[idx].y + (innerHeight < 660 ? 1 : 6)),
        height: innerHeight < 660 ? 24 : 32,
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
