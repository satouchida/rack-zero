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
  let currentSeed = pinnedSeed ?? rollRandomSeed();
  let hintsHidden = false;
  let occurrenceSeq = 0;

  const K = window.GAKernel(window.GAME_RULES);
  const META = window.RACK_ZERO_META;
  const SHELL = window.RackShell;
  const AUDIO = window.RackAudio;

  // From Level 2 up, the player has to work out and type the fix: no fix buttons, no fix commands.
  const suggestsFixes = () => (K.S.difficulty || 1) === 1;

  function applySessionReset(seedToUse, stageToUse) {
    // A pinned Full Shift at Level 1 keeps the plain reset, so existing ?seed= links replay the same shift.
    if (stageToUse !== 'full' || selectedLevel > 1 || !pinnedSeed) {
      K.api.reset({ seed: seedToUse, split: 'showcase', difficulty: selectedLevel, scenario: stageToUse });
    } else {
      K.api.reset(seedToUse);
    }
  }

  applySessionReset(currentSeed, selectedStage);
  window.__GA__ = K.api;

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
  const activeHostBadge = document.getElementById('active-host-badge');
  const activeDistroBadge = document.getElementById('active-distro-badge');
  const terminalStatus = document.getElementById('terminal-status');
  const terminalOutput = document.getElementById('terminal-output');
  const terminalForm = document.getElementById('terminal-form');
  const terminalPrompt = document.getElementById('terminal-prompt');
  const terminalInput = document.getElementById('terminal-input');
  const tabBtn = document.getElementById('btn-tab');
  const levelNote = document.getElementById('level-note');
  const toggleHintsBtn = document.getElementById('toggle-hints');
  const hudEl = document.getElementById('hud');
  const dockEl = document.getElementById('terminal-dock');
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
  const learnFixGroup = document.getElementById('learn-fix-group');
  const learnFixBtn = document.getElementById('learn-fix-btn');
  const learnFixNoteEl = document.getElementById('learn-fix-note');
  const learnPitfallEl = document.getElementById('learn-pitfall');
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
  let learnFixCmd = '';

  function nextOcc(tag) {
    occurrenceSeq += 1;
    return `s${K.S.seed}-t${K.S.tick}-${tag}-${occurrenceSeq}`;
  }

  function appendLine(text, cls = '') {
    const p = document.createElement('p');
    p.className = `term-line ${cls}`.trim();
    p.textContent = text;
    terminalOutput.append(p);
    while (terminalOutput.children.length > 40) {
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

  function computeRackBox() {
    const W = innerWidth;
    const H = innerHeight;
    const hudRect = hudEl.getBoundingClientRect();
    const dockRect = dockEl.getBoundingClientRect();
    const top = Math.max(54, Math.ceil(hudRect.bottom) + 6);
    const bottom = Math.max(top + 160, Math.floor(dockRect.top) - 6);
    cachedBox = { W, H, top, bottom };
    return cachedBox;
  }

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

  function bladeRects(box) {
    const phone = box.W < 760;
    const ceilY = Math.floor(box.H * 0.645);
    if (phone) {
      const compact = box.H < 660;
      const padX = 8;
      const gapX = 8;
      const gapY = compact ? 8 : 6;
      const bladeW = Math.floor((box.W - padX * 2 - gapX) / 2);
      const bladeH = compact
        ? 58
        : Math.max(74, Math.min(92, Math.floor((ceilY - box.top - 166) / 2)));
      return [0, 1, 2, 3].map((i) => ({
        x: Math.round(padX + (i % 2) * (bladeW + gapX)),
        y: Math.round(box.top + 2 + Math.floor(i / 2) * (bladeH + gapY)),
        w: bladeW,
        h: bladeH,
      }));
    }
    const padX = Math.max(20, box.W * 0.035);
    const gap = 16;
    const availW = box.W - padX * 2;
    const bladeW = Math.floor((availW - gap * 3) / 4);
    const availH = Math.max(180, ceilY - box.top);
    const bladeH = Math.max(120, Math.min(186, Math.floor(availH - 116)));
    const y = box.top + 4;
    return [0, 1, 2, 3].map((i) => ({
      x: Math.round(padX + i * (bladeW + gap)),
      y: Math.round(y),
      w: bladeW,
      h: bladeH,
    }));
  }

  function drawWorld(now) {
    const S = K.S;
    const st = K.api.status();
    const box = safeRackBox();
    const W = box.W;
    const H = box.H;
    const rects = bladeRects(box);
    const motion = !reducedMotion.matches;
    const playClipBottom = Math.floor(H * 0.65);

    g.fillStyle = '#070d18';
    g.fillRect(0, 0, W, H);

    // Upper rack theater (ambient fans, packets, alerts, reaction flashes strictly above 0.65*H)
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

    g.strokeStyle = 'rgba(56, 189, 248, 0.08)';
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
      g.strokeStyle = st === 'lost' ? '#ef4444' : faulted ? '#f59e0b' : '#22c55e';
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(ax, ay);
      g.lineTo(bx, by);
      g.stroke();

      const t = motion ? ((now / (faulted ? 900 : 1400) + idx * 0.27) % 1) : 0.5;
      const px = ax + (bx - ax) * t;
      const py = ay + (by - ay) * t;
      g.fillStyle = st === 'lost' ? '#fecaca' : faulted ? '#fde047' : '#86efac';
      g.beginPath();
      g.arc(px, py, 4.5, 0, Math.PI * 2);
      g.fill();
    });

    // Server blades
    S.blades.forEach((blade, idx) => {
      const r = rects[idx];
      const selected = idx === S.selectedBlade;
      const faulted = Boolean(blade.fault);

      g.fillStyle = selected ? '#162c54' : '#0f172a';
      g.strokeStyle = st === 'lost' ? '#ef4444' : selected ? '#7dd3fc' : faulted ? '#f59e0b' : '#334155';
      g.lineWidth = selected ? 4 : 2;
      g.fillRect(r.x, r.y, r.w, r.h);
      g.strokeRect(r.x, r.y, r.w, r.h);

      if (selected) {
        g.fillStyle = '#38bdf8';
        g.fillRect(r.x + 2, r.y + 2, r.w - 4, 4);
      }

      const pulse = motion ? 0.55 + 0.45 * Math.sin(now / (faulted ? 180 : 620) + idx) : 0.9;
      g.fillStyle = st === 'lost'
        ? `rgba(239, 68, 68, ${pulse})`
        : faulted
          ? `rgba(245, 158, 11, ${pulse})`
          : `rgba(74, 222, 128, ${pulse})`;
      g.fillRect(r.x + 8, r.y + 8, r.w - 16, 6);

      if (blade.osProbed) {
        g.fillStyle = '#0284c7';
        g.fillRect(r.x + 8, r.y + 16, Math.max(24, (r.w - 16) * 0.6), 5);
      }

      const fanCx = r.x + r.w - 18;
      const fanCy = r.y + (W < 760 ? 28 : 34);
      const fanR = Math.min(10, r.w * 0.08);
      g.strokeStyle = faulted ? '#fbbf24' : '#38bdf8';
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

      g.fillStyle = '#f8fafc';
      g.font = `700 ${W < 760 ? 13 : 16}px ui-monospace, monospace`;
      g.fillText(blade.label, r.x + 10, r.y + (W < 760 ? 33 : 42));

      if (W >= 760) {
        g.fillStyle = blade.osProbed ? '#7dd3fc' : '#94a3b8';
        g.font = '600 14px ui-monospace, monospace';
        g.fillText(blade.osProbed ? blade.distroShort : 'OS: UNPROBED', r.x + 10, r.y + 66);

        g.fillStyle = faulted ? '#fde047' : '#86efac';
        g.font = '600 14px ui-monospace, monospace';
        const statusTxt = faulted
          ? (blade.diagProbed ? `FAULT: ${blade.fault}` : `ALERT: ${META.FAULT_CATALOG[blade.fault].category}`)
          : 'NOMINAL';
        g.fillText(statusTxt, r.x + 10, r.y + 88);
      }

      const barCount = 8;
      const barAreaW = r.w - 20;
      const barStep = Math.floor(barAreaW / barCount);
      const barW = Math.max(3, barStep - 3);
      const barMaxH = W < 760 ? (H < 660 ? 10 : 14) : 22;
      const barBaseY = W < 760 ? (H < 660 ? r.y + 44 : r.y + 48) : r.y + 114;
      for (let bi = 0; bi < barCount; bi++) {
        const wave = motion
          ? 0.5 + 0.5 * Math.sin(now / 159 + idx * 1.15 + bi * (Math.PI / 4))
          : 0.45 + 0.2 * ((bi + idx) % 2);
        const bhBar = Math.max(3, Math.round(barMaxH * wave));
        const bxBar = r.x + 10 + bi * barStep;
        g.fillStyle = '#09101d';
        g.fillRect(bxBar, barBaseY - barMaxH, barW, barMaxH);
        g.fillStyle = wave > 0.52
          ? (st === 'lost' ? '#f87171' : faulted ? '#fde047' : '#38bdf8')
          : '#132038';
        g.fillRect(bxBar, barBaseY - bhBar, barW, bhBar);
      }

      // Action reaction flash (expanding animated halo under normal motion, sharp static mark in reduced motion)
      if (reactionFlash && reactionFlash.blade === blade.id) {
        const elapsed = Math.max(0, now - reactionFlash.at);
        const age = motion ? elapsed / 900 : 0;
        if (age < 1) {
          g.save();
          g.strokeStyle = reactionFlash.ok ? '#4ade80' : '#f87171';
          g.lineWidth = 5;
          const pad = 4 + 14 * age;
          g.strokeRect(r.x - pad, r.y - pad, r.w + pad * 2, r.h + pad * 2);
          g.fillStyle = reactionFlash.ok ? 'rgba(74, 222, 128, 0.25)' : 'rgba(248, 113, 113, 0.25)';
          g.fillRect(r.x + 4, r.y + 4, r.w - 8, r.h - 8);
          g.restore();
        }
      }
    });

    if (st === 'won' || st === 'lost') {
      const pulse = motion ? 14 + 18 * Math.abs(Math.sin(now / 160)) : 22;
      g.strokeStyle = st === 'won' ? 'rgba(74, 222, 128, 0.9)' : 'rgba(248, 113, 113, 0.9)';
      g.lineWidth = 4;
      g.beginPath();
      g.arc(W / 2, Math.max(box.top + 36, playClipBottom - 44), pulse, 0, Math.PI * 2);
      g.stroke();
    }
    g.restore();

    // Deterministic, zero-ambient-noise Hardware Telemetry Strip inside region [0.06, 0.66, 0.88, 0.09]
    const bx = Math.round(W * 0.08);
    const by = Math.round(H * 0.67);
    const bw = Math.round(W * 0.84);
    const bh = Math.round(H * 0.072);
    g.fillStyle = '#0b1220';
    g.fillRect(bx - 4, by - 4, bw + 8, bh + 8);
    if (st === 'won') {
      g.fillStyle = '#16a34a';
      g.fillRect(bx, by, bw, bh);
      g.strokeStyle = '#dcfce7';
      g.lineWidth = 2;
      g.strokeRect(bx, by, bw, bh);
      g.fillStyle = '#ffffff';
      g.font = `700 ${W < 760 ? 15 : 18}px ui-monospace, monospace`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText('SHIFT COMPLETE — RACK CERTIFIED', bx + bw / 2, by + bh / 2);
      g.textAlign = 'left';
      g.textBaseline = 'alphabetic';
    } else if (st === 'lost') {
      g.fillStyle = '#dc2626';
      g.fillRect(bx, by, bw, bh);
      g.strokeStyle = '#fee2e2';
      g.lineWidth = 2;
      g.strokeRect(bx, by, bw, bh);
      g.fillStyle = '#ffffff';
      g.font = `700 ${W < 760 ? 15 : 18}px ui-monospace, monospace`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText('RACK TRIPPED — POSTMORTEM', bx + bw / 2, by + bh / 2);
      g.textAlign = 'left';
      g.textBaseline = 'alphabetic';
    } else {
      const cGap = 8;
      const cw = Math.floor((bw - cGap * 3) / 4);
      S.blades.forEach((b, i) => {
        const cx = bx + i * (cw + cGap);
        const sel = i === S.selectedBlade;
        g.fillStyle = b.osProbed ? '#0284c7' : '#0f172a';
        g.fillRect(cx, by, cw, bh);
        g.strokeStyle = sel ? '#7dd3fc' : b.fault ? '#f59e0b' : '#22c55e';
        g.lineWidth = sel ? 3 : 1.5;
        g.strokeRect(cx, by, cw, bh);
        g.fillStyle = b.fault ? '#f59e0b' : '#4ade80';
        g.fillRect(cx + cw - 12, by + 6, 6, bh - 12);
        g.fillStyle = '#f8fafc';
        g.font = `700 ${W < 760 ? 11 : 14}px ui-monospace, monospace`;
        const tag = W < 760 ? b.label : `${b.label} ${b.osProbed ? b.distroShort : 'UNPROBED'}`;
        g.fillText(tag, cx + 6, by + Math.round(bh * 0.64));
      });
    }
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
    const key = `${S.seed}:${S.turn}:${S.tick}:${S.selectedBlade}:${S.freeOpsLeft}:${K.api.status()}:${hintsHidden}:${probeConfirmed}:${bladeSig}:${innerWidth}x${innerHeight}:${legal.map((a) => a.id).join(',')}`;
    if (key === lastActionKey) return;
    lastActionKey = key;

    const wasFocused = hotspots.contains(document.activeElement);
    const prevAction = document.activeElement?.dataset?.gaAction;

    const box = safeRackBox();
    const rects = bladeRects(box);
    const phone = box.W < 760;
    hotspots.replaceChildren();

    if (K.api.status() !== 'playing') return;

    // 1) SSH blade jack buttons
    for (const a of legal.filter((x) => x.id.startsWith('ssh-'))) {
      const idx = Number(a.id.slice(4));
      const r = rects[idx];
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'hotspot ga-card';
      b.dataset.gaCard = a.id;
      b.dataset.gaAction = a.id;
      b.dataset.gaWorldObject = a.at;
      b.setAttribute('aria-label', a.label);
      const bw = Math.max(48, Math.min(r.w - 8, 155));
      const bh = 44;
      const bx = Math.round(r.x + (r.w - bw) / 2);
      const by = Math.round(r.y + r.h - bh - (box.H < 660 ? 2 : 4));
      Object.assign(b.style, { left: `${bx}px`, top: `${by}px`, width: `${bw}px`, height: `${bh}px` });
      b.innerHTML = `${iconSvg('ssh')}<span class="hs-label">${a.label}</span>`;
      bindHotspotAction(b, a.id);
      hotspots.append(b);
    }

    // 2) Active-blade remediation & probe/wait hardware module strip
    const moduleActions = legal.filter((x) => !x.id.startsWith('ssh-') && (suggestsFixes() || !x.id.startsWith('act-')));
    const cols = phone ? 2 : Math.min(moduleActions.length, 4);
    const btnGap = phone ? 8 : 12;
    const availW = box.W - (phone ? 16 : 48);
    const btnW = Math.max(48, Math.min(250, Math.floor((availW - btnGap * (cols - 1)) / cols)));
    const btnH = 44;
    const baseTop = Math.round((phone ? rects[2].y + rects[2].h : rects[0].y + rects[0].h) + (phone ? 8 : 14));

    let nextPromptAssigned = false;
    moduleActions.forEach((a, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const totalRowCols = Math.min(cols, moduleActions.length - row * cols);
      const rowW = totalRowCols * btnW + (totalRowCols - 1) * btnGap;
      const startX = Math.round((box.W - rowW) / 2);
      const left = startX + col * (btnW + btnGap);
      const top = baseTop + row * (btnH + btnGap);
      if (top + btnH > box.bottom) return;

      const b = document.createElement('button');
      b.type = 'button';
      b.className = `hotspot${a.idle ? '' : ' ga-card'} ${a.idle ? 'is-idle' : a.type === 'shortcut' ? 'is-shortcut' : 'is-follow'}${hintsHidden && a.type !== 'probe' && !a.idle ? ' hints-hidden' : ''}`;
      if (!a.idle) b.dataset.gaCard = a.id;
      b.dataset.gaAction = a.id;
      b.dataset.gaWorldObject = a.at || 'noc-clock';
      b.setAttribute('aria-label', a.label);
      if (!probeConfirmed && a.id === 'probe-host') {
        b.dataset.gaPrompt = 'probe-host';
      } else if (probeConfirmed && !nextPromptAssigned && !a.idle && a.id !== 'probe-host' && a.type !== 'shortcut') {
        b.dataset.gaPrompt = a.id;
        nextPromptAssigned = true;
      }
      Object.assign(b.style, { left: `${left}px`, top: `${top}px`, width: `${btnW}px`, height: `${btnH}px` });
      b.innerHTML = `${iconSvg(a.type)}<span class="hs-label">${a.label}</span>`;
      bindHotspotAction(b, a.id);
      hotspots.append(b);
    });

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
    const syncKey = `${S.seed}:${S.turn}:${S.tick}:${S.selectedBlade}:${S.freeOpsLeft}:${st}:${gaState}:${tutActive ? 1 : 0}:${tutStep}:${learnMode ? 1 : 0}:${learnCollapsed ? 1 : 0}:${learnShieldOn ? 1 : 0}:${learnExplainMsg}:${probeConfirmed}:${selectedStage}:${selectedLevel}:${bladeSig}:${terminalStatus.textContent}`;
    if (syncKey === lastSyncKey && lastActionKey !== '') {
      drawWorld(lastFrameNow);
      return;
    }
    lastSyncKey = syncKey;
    const active = S.blades[S.selectedBlade];

    toggleHintsBtn.hidden = !suggestsFixes();
    stageBadge.textContent = `L${S.difficulty || 1} · ${S.examMode === 'exam-101'
      ? '101-500'
      : S.examMode === 'exam-102'
        ? '102-500'
        : 'Full Shift'}`;
    clockBadge.textContent = `Tick ${Math.min(S.tick, S.maxTicks)}/${S.maxTicks}`;
    slaBadge.textContent = `SLA ${S.sla}%`;
    secBadge.textContent = `SEC ${S.security}%`;
    slaBadge.className = `badge ${S.sla <= 30 ? 'is-danger' : S.sla <= 60 ? 'is-warn' : ''}`.trim();
    secBadge.className = `badge ${S.security <= 30 ? 'is-danger' : S.security <= 60 ? 'is-warn' : ''}`.trim();

    goalEl.textContent = probeConfirmed
      ? 'Apply the matching LPIC-1 fix or ssh next.'
      : 'Probe the host OS, then run LPIC-1 fixes.';

    activeHostBadge.textContent = `Host: ${active.id}`;
    activeDistroBadge.textContent = active.osProbed ? `OS: ${active.distroShort}` : 'OS: UNPROBED';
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
      btn.setAttribute('aria-pressed', btn.dataset.stageMode === selectedStage ? 'true' : 'false');
    }

    for (const btn of document.querySelectorAll('[data-level]')) {
      btn.setAttribute('aria-pressed', String(Number(btn.dataset.level) === selectedLevel));
    }
    levelNote.textContent = selectedLevel === 1
      ? 'Level 1 shows fix buttons beside the shortcuts to avoid.'
      : `Level ${selectedLevel}${selectedLevel === 4 ? ' (Pro)' : ''} has no fix buttons: type the repair yourself. ${{
        2: 'You can recover from one wrong command.',
        3: 'You can usually recover from one wrong command, but rarely from two.',
        4: 'One wrong command ends most shifts, and so can fixing faults in the wrong order.',
      }[selectedLevel]}`;

    if (st === 'playing') {
      resultBanner.hidden = true;
      lossCauseEl.hidden = true;
    } else {
      const box = safeRackBox();
      const stripTop = Math.floor(innerHeight * 0.66);
      resultBanner.style.top = `${box.top}px`;
      resultBanner.style.maxHeight = `${Math.max(120, stripTop - box.top - 8)}px`;
      resultBanner.hidden = false;
      resultTitle.textContent = st === 'won' ? 'DAWN REACHED — RACK CERTIFIED' : 'RACK TRIPPED — POSTMORTEM';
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
      resultSummary.textContent = `Track: ${stageBadge.textContent} · Fixed: ${S.faultsResolved} · SLA ${S.sla}% · SEC ${S.security}%`;
      debriefList.replaceChildren();
      const liRigs = document.createElement('li');
      liRigs.textContent = S.blades.map((b) => `${b.label}:${b.distroShort}`).join(' · ');
      debriefList.append(liRigs);
      if (learnMode && S.rulesSeen.length) {
        for (const ruleId of S.rulesSeen) {
          const guide = LEARN_GUIDE[ruleId];
          const meta = META.FAULT_CATALOG[ruleId];
          if (!meta) continue;
          const liStudy = document.createElement('li');
          liStudy.textContent = guide
            ? `${ruleId} (${meta.exam}): ${guide.takeaway} — ${meta.followCmd}`
            : `${ruleId} (${meta.exam}): ${meta.followCmd}`;
          debriefList.append(liStudy);
        }
      } else if (S.rulesSeen.length) {
        const latest = META.FAULT_CATALOG[S.rulesSeen[S.rulesSeen.length - 1]];
        const liRules = document.createElement('li');
        liRules.textContent = `Covered: ${S.rulesSeen.join(', ')} · Key CLI: ${latest.followCmd}`;
        debriefList.append(liRules);
      }
    }

    layoutHotspots();
    renderTutorial();
    renderLearnPanel();
    drawWorld(lastFrameNow);
  }

  function diagCmdFor(blade) {
    if (!blade || !blade.fault) return 'hostnamectl';
    if (blade.fault === 'K1') return 'systemctl status';
    if (blade.fault === 'K2') {
      if (blade.distroFamily === 'deb') return 'dpkg -V app-worker';
      return 'rpm -V app-worker';
    }
    if (blade.fault === 'K3') return 'ps aux';
    if (blade.fault === 'K4') return 'lsof +L1';
    if (blade.fault === 'K5') return 'id opsbot';
    if (blade.fault === 'K6') return 'timedatectl';
    if (blade.fault === 'K7') return 'ip route';
    if (blade.fault === 'K8') return 'find / -perm -4000';
    return 'hostnamectl';
  }

  function safeFixCmdFor(blade) {
    if (!blade || !blade.fault || !suggestsFixes()) return null;
    const f = META.FAULT_CATALOG[blade.fault];
    if (!f) return null;
    const match = f.actions.find((a) => {
      if (a.kind === 'follow') return true;
      if (a.family && a.family === blade.distroFamily) return true;
      if (a.families && a.families.includes(blade.distroFamily)) return true;
      return false;
    });
    return match ? { cmd: match.cmd, label: match.label } : null;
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

  // successNote must stay true for every command the parser accepts as the fix.
  const LEARN_GUIDE = {
    K1: {
      topic: 'K1 · 101-500 · systemd units',
      takeaway: 'Disabling a service does not stop its socket from starting it; masking does',
      concept: 'legacy-sync.socket starts legacy-sync.service on demand. disable only removes boot links; mask links the unit to /dev/null.',
      inspectNote: () => '0 ticks. TriggeredBy shows what keeps starting the service.',
      fixNote: () => '1 tick. Masks the service, so the socket cannot start it.',
      pitfall: () => 'Avoid "systemctl disable": the socket can still start the service.',
      successNote: () => 'Fixed. The socket can no longer start the broken service.',
      violateExplain: () => '"systemctl disable" only removes boot links, so the socket still starts the service.',
    },
    K2: {
      topic: 'K2 · 101-500 · Package tools',
      takeaway: 'Verify with dpkg -V or rpm -V, then reinstall with the distro\'s own tool',
      concept: 'Each Linux family has its own package manager. Verifying shows which files changed; reinstalling restores them.',
      inspectNote: (b) => b.distroFamily === 'deb'
        ? '0 ticks. dpkg -V compares the installed files with the package checksums.'
        : '0 ticks. rpm -V compares the installed files with the package records.',
      fixNote: (b) => `1 tick. Reinstalls app-worker with ${pkgToolFor(b).split(' ')[0]} on ${b.distroShort}.`,
      pitfall: (b) => `${b.distroShort} uses ${pkgToolFor(b)}. A plain install says "already newest" and replaces nothing.`,
      successNote: (b) => `Fixed. Reinstalling restored the packaged binary with ${pkgToolFor(b).split(' ')[0]}.`,
      violateExplain: (b) => `${b.distroShort} uses ${pkgToolFor(b)}, so another family's package manager does not exist here.`,
    },
    K3: {
      topic: 'K3 · 101-500 · Processes & signals',
      takeaway: 'Send SIGTERM first; SIGKILL gives a process no chance to save its data',
      concept: 'SIGTERM (15) asks a process to finish its writes and exit. SIGKILL (9) cannot be caught, so nothing is saved.',
      inspectNote: () => '0 ticks. Shows PID, parent PID, CPU use and state.',
      fixNote: () => '1 tick. Sends SIGTERM (15) so the worker can flush its data and exit.',
      pitfall: () => 'Avoid "kill -9" while the worker still holds unwritten data.',
      successNote: () => 'Fixed. SIGTERM let the worker flush its data before it exited.',
      violateExplain: () => '"kill -9" cannot be caught, so the worker loses its unwritten data. Send SIGTERM first.',
    },
    K4: {
      topic: 'K4 · 101-500 · Disk space',
      takeaway: 'A deleted file keeps its disk blocks until the last process closes it',
      concept: 'df shows a full disk, but du cannot find the space: a deleted log is still open in app-worker.',
      inspectNote: () => '0 ticks. Lists deleted files that are still open, with their PID and descriptor.',
      fixNote: () => '1 tick. Empties the deleted log through its open descriptor.',
      pitfall: () => 'Avoid deleting more logs: the space belongs to a file that is already deleted.',
      successNote: () => 'Fixed. The deleted log no longer holds any disk blocks.',
      violateExplain: () => 'Deleting other logs destroys evidence, and the deleted log that fills the disk is still open.',
    },
    K5: {
      topic: 'K5 · 102-500 · Users & groups',
      takeaway: 'Append groups with usermod -aG (sudo on Debian and Ubuntu, wheel on RPM distros)',
      concept: 'The admin group is sudo on Debian and Ubuntu, and wheel on Rocky, Fedora and openSUSE.',
      inspectNote: () => '0 ticks. Shows which groups opsbot is in.',
      fixNote: (b) => `1 tick. Adds opsbot to "${b.adminGroup}" and keeps its other groups.`,
      pitfall: (b) => `Avoid "usermod -G" without "-a": it replaces the whole list. Use "${b.adminGroup}" on ${b.distroShort}.`,
      successNote: (b) => `Fixed. opsbot is in "${b.adminGroup}" and kept its other groups.`,
      violateExplain: (b, actionId) => actionId === 'act-k5-wipe-groups'
        ? '"usermod -G" without "-a" replaces the whole supplementary group list.'
        : `${b.distroShort} uses the "${b.adminGroup}" group for administrators.`,
    },
    K6: {
      topic: 'K6 · 102-500 · System time',
      takeaway: 'A wrong clock breaks TLS; fix the clock, not the certificate check',
      concept: 'This clock is 4 hours slow, so certificates issued since then look "not yet valid".',
      inspectNote: () => '0 ticks. Shows the local time and whether NTP is active.',
      fixNote: () => '1 tick. Turns on NTP, which corrects the clock and keeps it correct.',
      pitfall: () => 'Avoid "curl -k": it hides the clock problem and accepts any certificate.',
      successNote: () => 'Fixed. The clock is synchronised, so certificates validate again.',
      violateExplain: () => '"curl -k" accepts any certificate and leaves the clock wrong. Turn on NTP instead.',
    },
    K7: {
      topic: 'K7 · 102-500 · IPv4 routing',
      takeaway: 'The default gateway must be inside a directly attached subnet',
      concept: 'A /26 (10.20.4.0/26) holds hosts .1 to .62. The gateway .65 is in the next subnet.',
      inspectNote: () => '0 ticks. Shows the routing table and its default gateway.',
      fixNote: () => '1 tick. Points the default route at the site router, 10.20.4.1.',
      pitfall: () => 'Avoid 10.20.4.65: this blade cannot reach it directly.',
      successNote: () => 'Fixed. 10.20.4.1 is inside 10.20.4.0/26, so packets can reach the gateway.',
      violateExplain: () => '10.20.4.65 is outside 10.20.4.0/26 (.1 to .62). Use the site router, 10.20.4.1.',
    },
    K8: {
      topic: 'K8 · 102-500 · SUID audit',
      takeaway: 'Find SUID files, then remove the bit only where it does not belong',
      concept: 'A SUID root file runs as root for every user. passwd and sudo need the bit; a local helper script does not.',
      inspectNote: () => '0 ticks. Lists every file with the SUID bit set.',
      fixNote: () => '1 tick. Removes the SUID bit from the one unexpected file.',
      pitfall: () => 'Avoid removing SUID from every match: passwd and sudo would stop working for users.',
      successNote: () => 'Fixed. diag-helper no longer runs as root for every user.',
      violateExplain: () => 'passwd and sudo need their SUID bit, so removing it everywhere breaks them for users.',
    },
  };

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
      learnDistroRefEl.textContent = `Host ${active.id}: OS unknown. Probe first (0 ticks).`;
    }

    if (!active.osProbed) {
      learnTopicEl.textContent = 'Step 1 · OS Discovery';
      learnConceptEl.textContent = `Linux commands depend on the distro. Check /etc/os-release on ${active.id} first (0 ticks).`;
      learnInspectCmd = 'cat /etc/os-release';
      learnInspectBtn.textContent = `Inspect: ${learnInspectCmd}`;
      learnInspectNoteEl.textContent = '0 ticks. Reveals distro family, package tool, admin group, and fault.';
      learnFixCmd = '';
      learnFixGroup.hidden = true;
      learnPitfallEl.textContent = 'Tip: Click any command chip to fill the terminal, then press Enter to practice typing.';
      learnPitfallEl.hidden = false;
    } else if (active.fault && LEARN_GUIDE[active.fault]) {
      const guide = LEARN_GUIDE[active.fault];
      const dCmd = diagCmdFor(active);
      const fix = safeFixCmdFor(active);
      learnTopicEl.textContent = guide.topic;
      learnConceptEl.textContent = guide.concept;
      learnInspectCmd = dCmd;
      learnInspectBtn.textContent = `Inspect: ${dCmd}`;
      learnInspectNoteEl.textContent = guide.inspectNote(active);
      if (fix) {
        learnFixCmd = fix.cmd;
        learnFixBtn.textContent = `Fix: ${fix.cmd}`;
        learnFixNoteEl.textContent = guide.fixNote(active);
        learnFixGroup.hidden = false;
      } else {
        learnFixCmd = '';
        learnFixGroup.hidden = true;
      }
      learnPitfallEl.textContent = guide.pitfall(active);
      learnPitfallEl.hidden = false;
    } else {
      const otherFaulted = S.blades.find((b, i) => i !== S.selectedBlade && b.fault);
      learnTopicEl.textContent = 'Blade Healthy';
      if (otherFaulted) {
        learnConceptEl.textContent = `${active.id} (${active.distroShort}) is healthy! Switch to ${otherFaulted.id} to inspect the next alert.`;
        learnInspectCmd = `ssh ${otherFaulted.id}`;
        learnInspectBtn.textContent = `Switch: ${learnInspectCmd}`;
        learnInspectNoteEl.textContent = '0 ticks (free hop). Connects your terminal to the alerting blade.';
      } else {
        learnConceptEl.textContent = `All blades are clean! Advance the clock to Tick ${S.maxTicks}/${S.maxTicks} to finish the shift.`;
        learnInspectCmd = 'wait';
        learnInspectBtn.textContent = 'Advance: wait';
        learnInspectNoteEl.textContent = '1 tick. Monitors the healthy rack and checks for new incidents.';
      }
      learnFixCmd = '';
      learnFixGroup.hidden = true;
      learnPitfallEl.textContent = 'Tip: Read-only checks cost 0 ticks. Only fixes and wait advance the shift clock.';
      learnPitfallEl.hidden = false;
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
      tutTitleEl.textContent = 'Discover the Blade OS (0 ticks)';
      tutBodyEl.textContent = `Check ${active.id} OS first. Type cat /etc/os-release or click Probe Host.`;
      tutSuggestedCmd = 'cat /etc/os-release';
      tutTryBtn.textContent = `Try: ${tutSuggestedCmd}`;
      tutTryBtn.hidden = false;
    } else if (tutStep === 1) {
      const dCmd = diagCmdFor(active);
      tutStepBadge.textContent = 'Step 2/4';
      tutTitleEl.textContent = 'Diagnose Before Fixing (0 ticks)';
      tutBodyEl.textContent = active.fault
        ? `Read-only diagnostics cost 0 ticks. Inspect ${active.fault} on ${active.id}.`
        : 'Read-only diagnostics cost 0 ticks. Run a quick host check in the shell.';
      tutSuggestedCmd = dCmd;
      tutTryBtn.textContent = `Try: ${tutSuggestedCmd}`;
      tutTryBtn.hidden = false;
    } else if (tutStep === 2) {
      tutStepBadge.textContent = 'Step 3/4';
      tutTitleEl.textContent = 'Apply the Matching LPIC-1 Fix (1 tick)';
      const fix = safeFixCmdFor(active);
      if (fix) {
        const osTag = active.osProbed ? active.distroShort : 'this blade';
        tutBodyEl.textContent = `Fix ${active.fault} on ${osTag}. Type the safe command or click ${fix.label}.`;
        tutSuggestedCmd = fix.cmd;
        tutTryBtn.textContent = `Try: ${tutSuggestedCmd}`;
        tutTryBtn.hidden = false;
      } else if (active.fault) {
        tutBodyEl.textContent = `Type the command that fixes ${active.fault} on ${active.id}. man <command> explains the tools.`;
        tutTryBtn.hidden = true;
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
      tutTitleEl.textContent = 'Switch Blades & Survive to Dawn';
      tutBodyEl.textContent = `Type ssh ${target.id} or click ${target.label} to triage other blades until Tick ${S.maxTicks}/${S.maxTicks}.`;
      tutSuggestedCmd = `ssh ${target.id}`;
      tutTryBtn.textContent = `Try: ${tutSuggestedCmd}`;
      tutTryBtn.hidden = false;
    } else {
      tutStepBadge.textContent = 'Complete';
      tutTitleEl.textContent = 'Ready for the Night Shift';
      tutBodyEl.textContent = 'Keep SLA and Security above 0% until dawn. Type tutorial anytime to reopen.';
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

  function triggerAction(actionId, deferAudio = false, preLog = null, typedReason = null) {
    const isViolate = K.api.actionTags(actionId).some((t) => t.endsWith(':violate'));
    if (learnMode && learnShieldOn && isViolate && K.api.status() === 'playing') {
      const guardKey = `${K.S.tick}:${K.S.selectedBlade}:${actionId}:${typedReason || ''}`;
      if (learnShieldArmedKey !== guardKey) {
        learnShieldArmedKey = guardKey;
        const active = K.S.blades[K.S.selectedBlade];
        const guide = active.fault ? LEARN_GUIDE[active.fault] : null;
        const fix = safeFixCmdFor(active);
        const reason = typedReason || (guide
          ? guide.violateExplain(active, actionId)
          : 'That command causes a penalty on this blade.');
        const hint = fix
          ? ` Try "${fix.cmd}" instead, or repeat once more to test the penalty.`
          : ' Repeat once more to test the real penalty.';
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
      appendLine(`$ hostnamectl && check-telemetry\nOS: ${active.distroName} (${active.distroFamily.toUpperCase()})${f ? `\nALERT [${f.ruleId}]: ${f.symptom}` : '\nSystem healthy.'}`, 'is-ok');
      if (tutActive && tutStep === 0) {
        tutStep = 1;
        tutFeedbackMsg = `Detected ${active.distroShort} on ${active.id}.`;
        tutFeedbackWarn = false;
      }
      if (learnMode) {
        learnExplainMsg = f
          ? `Found ${active.distroShort} with ${f.ruleId}. Read the tip above and inspect it before you fix it.`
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
      statusMsg = `${ev.blade} [${ev.rule}] resolved cleanly!`;
      soundType = 'success';
      reactionFlash = { blade: ev.blade, ok: true, at: lastFrameNow };
      appendLine(`[OK] ${ev.blade} [${ev.rule}] stabilized cleanly.`, 'is-ok');
      if (tutActive && tutStep <= 2 && S.faultsResolved > tutStartResolved) {
        tutStep = 3;
        tutFeedbackMsg = `Resolved ${ev.rule} cleanly on ${ev.blade}!`;
        tutFeedbackWarn = false;
      }
      if (learnMode) {
        const guide = LEARN_GUIDE[ev.rule];
        const active = S.blades[S.selectedBlade];
        learnExplainMsg = guide ? guide.successNote(active) : `Resolved ${ev.rule} cleanly!`;
        learnExplainWarn = false;
      }
    } else if (ev?.kind === 'remediate' && ev.outcome === 'violate') {
      statusMsg = `${ev.blade} [${ev.rule}] shortcut failed — fault persists!`;
      soundType = 'costly';
      reactionFlash = { blade: ev.blade, ok: false, at: lastFrameNow };
      appendLine(`[ERR] ${ev.blade} [${ev.rule}] misconception penalty applied!`, 'is-err');
      if (tutActive && tutStep <= 2) {
        tutFeedbackMsg = 'That shortcut drained SLA/Security. Try the safe LPIC-1 fix instead.';
        tutFeedbackWarn = true;
      }
      if (learnMode) {
        const guide = LEARN_GUIDE[ev.rule];
        const active = S.blades[S.selectedBlade];
        learnExplainMsg = typedReason || guide
          ? `Penalty applied: ${typedReason || guide.violateExplain(active, actionId)}`
          : 'Shortcut failed and drained SLA/Security. Try a safer fix.';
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
    if (parsed.kind === 'noop') return;
    if (parsed.kind === 'clear') {
      terminalOutput.replaceChildren();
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
      appendLine(next ? 'Learning Mode enabled. Live LPIC-1 hints and Safety Net active.' : 'Learning Mode disabled.', 'is-ok');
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
          tutFeedbackMsg = `Read-only diagnostic logged at 0 tick cost.`;
          tutFeedbackWarn = false;
        }
      }
      if (learnMode) {
        if (parsed.exitCode !== 0) {
          learnExplainMsg = `Command did not run on ${active.distroShort}. Check the Distro Chart or use Inspect above.`;
          learnExplainWarn = true;
        } else if (probedNow) {
          learnExplainMsg = `Detected ${active.distroShort}! Now read the concept, inspect the fault and fix it.`;
          learnExplainWarn = false;
        } else {
          learnExplainMsg = 'Read-only check cost 0 ticks. Review the output, then fix the fault.';
          learnExplainWarn = false;
        }
      }
      const occ = nextOcc('diag');
      terminalStatus.textContent = parsed.exitCode === 0 ? `Inspected ${active.id}.` : `Command error (exit ${parsed.exitCode}).`;
      terminalStatus.dataset.gaAudioOccurrence = occ;
      syncUI();
      AUDIO.playTick(occ);
      return;
    }
    if (parsed.kind === 'action') {
      const preLog = parsed.text ? { text: parsed.text, cls: parsed.bad ? 'is-err' : 'is-ok' } : null;
      triggerAction(parsed.actionId, false, preLog, parsed.reason);
      return;
    }
    if (parsed.kind === 'unsupported') {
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
      appendLine(parsed.out);
      if (learnMode) {
        learnExplainMsg = parsed.out.split('\n')[0];
        learnExplainWarn = false;
        syncUI();
      }
      const occ = nextOcc('cli-info');
      terminalStatus.textContent = parsed.out.split('\n')[0];
      terminalStatus.dataset.gaAudioOccurrence = occ;
      AUDIO.playTick(occ);
      return;
    }
    appendLine(parsed.out, parsed.exitCode === 0 ? 'is-ok' : 'is-err');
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
    toggleHintsBtn.textContent = hintsHidden ? 'Show Hints' : 'Hide Hints';
    lastActionKey = '';
    layoutHotspots();
  });

  muteBtn.addEventListener('click', () => {
    AUDIO.unlock();
    const next = AUDIO.toggleMute();
    muteBtn.setAttribute('aria-pressed', String(next));
    muteBtn.textContent = next ? 'Sound: Off' : 'Sound: On';
  });

  retryBtn.addEventListener('click', () => {
    AUDIO.unlock();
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
    applySessionReset(currentSeed, selectedStage);
    tutStartResolved = K.S.faultsResolved;
    terminalOutput.replaceChildren();
    appendLine(`New shift #${currentSeed}. Inspect blade OS first.`, 'is-ok');
    const occ = nextOcc('retry');
    terminalStatus.textContent = 'New shift ready. Inspect OS via cat /etc/os-release.';
    terminalStatus.dataset.gaAudioOccurrence = occ;
    syncUI();
    AUDIO.playRetry(occ);
  });

  for (const btn of document.querySelectorAll('[data-stage-mode]')) {
    btn.addEventListener('click', () => {
      selectedStage = btn.dataset.stageMode;
      if (!pinnedSeed) currentSeed = rollRandomSeed();
      probeConfirmed = false;
      delete terminalStatus.dataset.gaConfirmed;
      applySessionReset(currentSeed, selectedStage);
      syncUI();
    });
  }

  for (const btn of document.querySelectorAll('[data-level]')) {
    btn.addEventListener('click', () => {
      selectedLevel = Number(btn.dataset.level);
      probeConfirmed = false;
      delete terminalStatus.dataset.gaConfirmed;
      applySessionReset(currentSeed, selectedStage);
      syncUI();
    });
  }

  document.querySelector('[data-new-seed]')?.addEventListener('click', () => {
    currentSeed = rollRandomSeed();
    probeConfirmed = false;
    delete terminalStatus.dataset.gaConfirmed;
    applySessionReset(currentSeed, selectedStage);
    syncUI();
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
    terminalInput.value = learnInspectCmd;
    terminalInput.focus();
  });

  learnFixBtn?.addEventListener('click', () => {
    if (!learnFixCmd) return;
    terminalInput.value = learnFixCmd;
    terminalInput.focus();
  });

  let lifeRevision = 0;
  let lifeLastAction = null;

  K.on((ev, act) => {
    if (ev === 'reset' || ev === 'restore') {
      lifeRevision = 0;
      lifeLastAction = null;
      lastSyncKey = '';
      lastActionKey = '';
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
      syncUI();
    }
  });

  window.addEventListener('ga:run-state', syncUI);
  window.addEventListener('resize', () => {
    resize();
    lastActionKey = '';
    syncUI();
  });

  window.addEventListener('keydown', (e) => {
    if (document.documentElement.dataset.gaState !== 'playing') return;
    if (document.querySelector('dialog:modal')) return;
    if (document.activeElement === terminalInput) return;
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

  resize();
  syncUI();
  requestAnimationFrame(loop);
  window.__GA_READY__ = true;
})();
