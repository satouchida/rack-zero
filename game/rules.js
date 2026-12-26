// Rack Zero: Night Shift — deterministic LPIC-1 101-500 & 102-500 multi-distro simulation rules.
// Shared verbatim between the interactive browser UI and the headless Node VM env runner.
(() => {
  const DISTROS = [
    {
      id: 'ubuntu-24.04',
      name: 'Ubuntu 24.04 LTS',
      shortName: 'UBUNTU 24.04',
      family: 'deb',
      osId: 'ubuntu',
      osLike: 'debian',
      pkgTool: 'apt / dpkg',
      adminGroup: 'sudo',
      authLog: '/var/log/auth.log',
      sysLog: '/var/log/syslog',
      firewall: 'ufw',
      bootCmd: 'update-grub',
      promptStyle: 'deb',
    },
    {
      id: 'debian-12',
      name: 'Debian 12 Bookworm',
      shortName: 'DEBIAN 12',
      family: 'deb',
      osId: 'debian',
      osLike: 'debian',
      pkgTool: 'apt-get / dpkg',
      adminGroup: 'sudo',
      authLog: 'journalctl -u ssh',
      sysLog: 'journalctl',
      firewall: 'ufw',
      bootCmd: 'update-grub',
      promptStyle: 'deb',
    },
    {
      id: 'rocky-9',
      name: 'Rocky Linux 9',
      shortName: 'ROCKY 9',
      family: 'rhel',
      osId: 'rocky',
      osLike: 'rhel centos fedora',
      pkgTool: 'dnf / rpm',
      adminGroup: 'wheel',
      authLog: '/var/log/secure',
      sysLog: '/var/log/messages',
      firewall: 'firewall-cmd',
      bootCmd: 'grub2-mkconfig',
      promptStyle: 'rhel',
    },
    {
      id: 'fedora-41',
      name: 'Fedora Server 41',
      shortName: 'FEDORA 41',
      family: 'rhel',
      osId: 'fedora',
      osLike: 'fedora',
      pkgTool: 'dnf / rpm',
      adminGroup: 'wheel',
      authLog: '/var/log/secure',
      sysLog: '/var/log/messages',
      firewall: 'firewall-cmd',
      bootCmd: 'grub2-mkconfig',
      promptStyle: 'rhel',
    },
    {
      id: 'opensuse-15.6',
      name: 'openSUSE Leap 15.6',
      shortName: 'OPENSUSE 15.6',
      family: 'suse',
      osId: 'opensuse-leap',
      osLike: 'suse opensuse',
      pkgTool: 'zypper / rpm',
      adminGroup: 'wheel',
      authLog: '/var/log/messages',
      sysLog: '/var/log/messages',
      firewall: 'firewall-cmd',
      bootCmd: 'grub2-mkconfig',
      promptStyle: 'suse',
    },
  ];

  const BLADE_META = [
    { id: 'gw-01', label: 'GW-01', role: 'Edge Gateway', ip: '10.20.4.10/26', x: 310, y: 380 },
    { id: 'app-02', label: 'APP-02', role: 'Worker Tier', ip: '10.20.4.11/26', x: 636, y: 380 },
    { id: 'db-03', label: 'DB-03', role: 'Postgres Core', ip: '10.20.4.12/26', x: 964, y: 380 },
    { id: 'vault-04', label: 'VAULT-04', role: 'Key & Backup', ip: '10.20.4.13/26', x: 1290, y: 380 },
  ];

  // Each fault is one problem with one repair, so "resolved" is always true of what was typed.
  // Action IDs are stable for ga.json and agents/informed.mjs; some keep older, broader names.
  const FAULT_CATALOG = {
    K1: {
      ruleId: 'K1',
      exam: '101-500',
      topic: '101.3',
      category: 'systemd-boot',
      title: 'Broken service restarted by its socket',
      symptom: 'legacy-sync.service is disabled, but keeps starting and failing',
      followCmd: 'systemctl mask legacy-sync.service',
      violateCmd: 'systemctl disable legacy-sync.service',
      actions: [
        { id: 'act-k1-mask-nofail', type: 'sys-boot', label: 'Mask Unit', cmd: 'systemctl mask legacy-sync.service', kind: 'follow', rule: 'K1' },
        { id: 'act-k1-disable-force', type: 'shortcut', label: 'Disable Unit', cmd: 'systemctl disable legacy-sync.service', kind: 'violate', rule: 'K1' },
      ],
    },
    K2: {
      ruleId: 'K2',
      exam: '101-500',
      topic: '102.4-102.5',
      category: 'pkg-mgmt',
      title: 'Corrupted service binary requires distro package repair',
      symptom: 'app-worker binary does not match its package checksum',
      followCmd: 'apt install --reinstall | dnf reinstall | zypper in -f',
      violateCmd: 'Foreign distro package manager',
      actions: [
        { id: 'act-pkg-deb', type: 'pkg-mgmt', label: 'APT Reinstall', cmd: 'apt install --reinstall app-worker', family: 'deb', rule: 'K2' },
        { id: 'act-pkg-rhel', type: 'pkg-mgmt', label: 'DNF Reinstall', cmd: 'dnf reinstall -y app-worker', family: 'rhel', rule: 'K2' },
        { id: 'act-pkg-suse', type: 'pkg-mgmt', label: 'Zypper Repair', cmd: 'zypper in -f app-worker', family: 'suse', rule: 'K2' },
      ],
    },
    K3: {
      ruleId: 'K3',
      exam: '101-500',
      topic: '103.5',
      category: 'proc-io',
      title: 'Runaway worker holding unwritten data',
      symptom: 'app-worker (PID 1842) is stuck at 84% CPU with unwritten data',
      followCmd: 'kill -15 1842',
      violateCmd: 'kill -9 1842',
      actions: [
        { id: 'act-k3-graceful-stream', type: 'proc-io', label: 'Send SIGTERM', cmd: 'kill -15 1842', kind: 'follow', rule: 'K3' },
        { id: 'act-k3-sigkill-badpipe', type: 'shortcut', label: 'Send SIGKILL', cmd: 'kill -9 1842', kind: 'violate', rule: 'K3' },
      ],
    },
    K4: {
      ruleId: 'K4',
      exam: '101-500',
      topic: '104.2',
      category: 'fs-perm',
      title: 'Disk filled by a deleted log that is still open',
      symptom: 'Disk is 100% full, but du cannot find the space',
      followCmd: 'truncate -s 0 /proc/1842/fd/4',
      violateCmd: 'rm -rf /var/log/*',
      actions: [
        { id: 'act-k4-fd-sgid', type: 'fs-perm', label: 'Empty Open Log', cmd: 'truncate -s 0 /proc/1842/fd/4', kind: 'follow', rule: 'K4' },
        { id: 'act-k4-rm-777', type: 'shortcut', label: 'Delete All Logs', cmd: 'rm -rf /var/log/*', kind: 'violate', rule: 'K4' },
      ],
    },
    K5: {
      ruleId: 'K5',
      exam: '102-500',
      topic: '107.1',
      category: 'user-cron',
      title: 'Automation account missing from the admin group',
      symptom: 'opsbot cannot use sudo: missing from the admin group',
      followCmd: 'usermod -aG (sudo|wheel) opsbot',
      violateCmd: 'usermod -G (wipe) / wrong distro group',
      actions: [
        { id: 'act-k5-deb-sudo', type: 'user-cron', label: 'Add to sudo', cmd: 'usermod -aG sudo opsbot', families: ['deb'], rule: 'K5' },
        { id: 'act-k5-rpm-wheel', type: 'user-cron', label: 'Add to wheel', cmd: 'usermod -aG wheel opsbot', families: ['rhel', 'suse'], rule: 'K5' },
        { id: 'act-k5-wipe-groups', type: 'shortcut', label: 'Set Groups (-G)', cmd: 'usermod -G backup opsbot', kind: 'violate', rule: 'K5' },
      ],
    },
    K6: {
      ruleId: 'K6',
      exam: '102-500',
      topic: '108.1',
      category: 'time-log',
      title: 'Slow clock breaking TLS checks',
      symptom: 'TLS fails: certificates look "not yet valid" (clock 4h slow)',
      followCmd: 'timedatectl set-ntp true',
      violateCmd: 'curl -k (skip TLS checks)',
      actions: [
        { id: 'act-k6-ntp-sync', type: 'time-log', label: 'Enable NTP Sync', cmd: 'timedatectl set-ntp true', kind: 'follow', rule: 'K6' },
        { id: 'act-k6-wronglog-notls', type: 'shortcut', label: 'Skip TLS Check', cmd: 'curl -k https://vault-04:8443/', kind: 'violate', rule: 'K6' },
      ],
    },
    K7: {
      ruleId: 'K7',
      exam: '102-500',
      topic: '109.1/109.3',
      category: 'net-route',
      title: 'Default gateway outside the subnet',
      symptom: 'No route out: gateway 10.20.4.65 on a 10.20.4.0/26 network',
      followCmd: 'ip route replace default via 10.20.4.1',
      violateCmd: 'ip route replace default via 10.20.4.65',
      actions: [
        { id: 'act-k7-cidr-nss', type: 'net-route', label: 'Route 10.20.4.1', cmd: 'ip route replace default via 10.20.4.1', kind: 'follow', rule: 'K7' },
        { id: 'act-k7-outofsubnet', type: 'shortcut', label: 'Route 10.20.4.65', cmd: 'ip route replace default via 10.20.4.65', kind: 'violate', rule: 'K7' },
      ],
    },
    K8: {
      ruleId: 'K8',
      exam: '102-500',
      topic: '110.1',
      category: 'sec-suid',
      title: 'Unexpected SUID root program',
      symptom: 'Audit found an unexpected SUID root file',
      followCmd: 'chmod u-s /usr/local/bin/diag-helper',
      violateCmd: 'find / -perm -4000 -exec chmod u-s {} +',
      actions: [
        { id: 'act-k8-strip-suid', type: 'sec-fw', label: 'Strip One SUID', cmd: 'chmod u-s /usr/local/bin/diag-helper', kind: 'follow', rule: 'K8' },
        { id: 'act-k8-strip-all', type: 'shortcut', label: 'Strip All SUID', cmd: 'find / -perm -4000 -exec chmod u-s {} +', kind: 'violate', rule: 'K8' },
      ],
    },
  };

  const ALL_ACTIONS = {};
  for (const fault of Object.values(FAULT_CATALOG)) {
    for (const action of fault.actions) ALL_ACTIONS[action.id] = action;
  }

  const EXAM_101_RULES = ['K1', 'K2', 'K3', 'K4'];
  const EXAM_102_RULES = ['K5', 'K6', 'K7', 'K8'];

  function shuffleWith(arr, rand) {
    const copy = arr.slice();
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      const tmp = copy[i];
      copy[i] = copy[j];
      copy[j] = tmp;
    }
    return copy;
  }

  function assignDistros(rand) {
    const debs = shuffleWith(DISTROS.filter((d) => d.family === 'deb'), rand);
    const rhels = shuffleWith(DISTROS.filter((d) => d.family === 'rhel'), rand);
    const suse = DISTROS.filter((d) => d.family === 'suse');
    const pool = [debs[0], rhels[0], suse[0], rand() < 0.5 ? debs[1] : rhels[1]];
    return shuffleWith(pool, rand);
  }

  function buildSchedule(examMode, rand) {
    const r101 = shuffleWith(EXAM_101_RULES, rand);
    const r102 = shuffleWith(EXAM_102_RULES, rand);
    if (examMode === 'exam-101') {
      return [
        { tick: 0, rules: [r101[0], r101[1]] },
        { tick: 2, rules: [r101[2], r101[3]] },
        { tick: 4, rules: [r101[0], r101[2]] },
      ];
    }
    if (examMode === 'exam-102') {
      return [
        { tick: 0, rules: [r102[0], r102[1]] },
        { tick: 2, rules: [r102[2], r102[3]] },
        { tick: 4, rules: [r102[0], r102[2]] },
      ];
    }
    return [
      { tick: 0, rules: [r101[0], r101[1]] },
      { tick: 1, rules: [r101[2], r101[3]] },
      { tick: 2, rules: [r102[0], r102[1]] },
      { tick: 4, rules: [r102[2], r102[3]] },
    ];
  }

  function computePressure(s) {
    const maxTicks = s.maxTicks || 6;
    let base = 0.22;
    if (s.tick >= 4) base = 0.78;
    else if (s.tick >= 2) base = 0.50;
    else base = 0.20 + (s.tick / maxTicks) * 0.12;
    const active = s.blades.filter((b) => b.fault).length;
    return Math.min(1, Number((base + active * 0.05).toFixed(3)));
  }

  function spawnWaveAtTick(s, tools) {
    const wave = s.waves.find((w) => w.tick === s.tick);
    if (!wave) return;
    const freeIdx = shuffleWith([0, 1, 2, 3].filter((i) => !s.blades[i].fault), tools.rand);
    const fallbackIdx = shuffleWith([0, 1, 2, 3], tools.rand);
    const targets = [...freeIdx, ...fallbackIdx];
    for (let k = 0; k < wave.rules.length; k++) {
      const ruleId = wave.rules[k];
      const idx = targets[k % targets.length];
      if (!s.blades[idx].fault) {
        s.blades[idx].fault = ruleId;
        s.blades[idx].diagProbed = false;
        s.faultsSpawned += 1;
        if (!s.rulesSeen.includes(ruleId)) s.rulesSeen.push(ruleId);
        tools.log(`${s.blades[idx].id}: ${FAULT_CATALOG[ruleId].symptom} [${ruleId}]`, 'alert');
      }
    }
  }

  function phase(s) {
    if (s.tick < 2) return 'exam-101';
    if (s.tick < 4) return 'exam-102';
    return 'final-audit';
  }

  function terminal(s) {
    return s.sla <= 0 || s.security <= 0 || s.tick >= s.maxTicks;
  }

  function status(s) {
    if (s.sla <= 0 || s.security <= 0) return 'lost';
    if (s.tick >= s.maxTicks) return 'won';
    return 'playing';
  }

  function evaluateTag(blade, action) {
    if (!action || !blade?.fault) return [];
    const rule = blade.fault;
    if (action.rule !== rule) return [];
    if (action.kind === 'follow') return [`${rule}:follow`];
    if (action.kind === 'violate') return [`${rule}:violate`];
    if (action.family) return action.family === blade.distroFamily ? [`${rule}:follow`] : [`${rule}:violate`];
    if (action.families) return action.families.includes(blade.distroFamily) ? [`${rule}:follow`] : [`${rule}:violate`];
    return [];
  }

  function actions(s) {
    const out = [];
    const active = s.blades[s.selectedBlade];
    if (s.freeOpsLeft > 0) {
      if (active && (!active.osProbed || (active.fault && !active.diagProbed))) {
        out.push({ id: 'probe-host', type: 'probe', label: 'Probe Host', at: active.id });
      }
      for (let i = 0; i < s.blades.length; i++) {
        if (i !== s.selectedBlade) {
          out.push({ id: `ssh-${i}`, type: 'ssh', label: `SSH ${s.blades[i].id}`, at: s.blades[i].id, targetIndex: i });
        }
      }
    }
    if (active && active.fault) {
      const def = FAULT_CATALOG[active.fault];
      for (const a of def.actions) {
        out.push({ id: a.id, type: a.type, label: a.label, at: active.id });
      }
    }
    out.push({ id: 'wait', type: 'wait', label: 'Wait 1 Tick', idle: true });
    return out;
  }

  const SLA_HEAVY_RULES = new Set(['K1', 'K2', 'K3', 'K7']);

  function applyTickDrain(s, tools) {
    const activeFaults = s.blades.filter((b) => b.fault);
    if (activeFaults.length === 0) {
      s.sla = Math.min(100, s.sla + 3);
      s.security = Math.min(100, s.security + 2);
      if (s.ambientSpikeTicks && s.ambientSpikeTicks.includes(s.tick)) {
        const hit = 8 + tools.int(0, 10);
        s.sla = Math.max(0, s.sla - hit);
        s.security = Math.max(0, s.security - Math.round(hit * 0.7));
        if (s.sla <= 0) s.lossCause = 'sla-breach';
        else if (s.security <= 0) s.lossCause = 'security-compromise';
      }
      return;
    }
    // Gentle early wave drain so careless play survives Beat 1 (>=85%), steeper in Beats 2 & 3.
    const perFault = s.tick < 2 ? 4 : s.tick < 4 ? 13 : 20;
    let slaHit = 0;
    let secHit = 0;
    for (const b of activeFaults) {
      const amt = Math.round(perFault * s.drainScale);
      if (SLA_HEAVY_RULES.has(b.fault)) {
        slaHit += Math.ceil(amt * 0.78);
        secHit += Math.floor(amt * 0.22);
      } else {
        slaHit += Math.floor(amt * 0.22);
        secHit += Math.ceil(amt * 0.78);
      }
    }
    if (s.burstTicks && s.burstTicks.includes(s.tick)) {
      const surge = s.burstDamage + tools.int(0, 10);
      slaHit += surge;
      secHit += Math.round(surge * 0.85);
      tools.log(`Traffic surge hit ${activeFaults.length} faulted blade(s)!`, 'alert');
    }
    s.sla = Math.max(0, s.sla - slaHit);
    s.security = Math.max(0, s.security - secHit);
    if (s.sla <= 0) s.lossCause = 'sla-breach';
    else if (s.security <= 0) s.lossCause = 'security-compromise';
  }

  const level = (startMetric, drainScale, violateHit, burstDamage, burstCount) => ({ startMetric, drainScale, violateHit, burstDamage, burstCount });
  // Levels 2 and 3 are tuned to survive one wrong fix in at least 9 of 10 otherwise careful shifts.
  // Level 4 is Pro: even a shift without mistakes can be lost on the single-exam tracks.
  const LEVELS = {
    full: { 1: level(100, 0.45, 27, 0, 0), 2: level(98, 0.48, 28, 2, 1), 3: level(97, 0.56, 29, 3, 1), 4: level(92, 0.86, 48, 6, 1) },
    'exam-101': { 1: level(100, 0.62, 32, 0, 0), 2: level(96, 0.66, 32, 2, 1), 3: level(92, 0.74, 34, 4, 1), 4: level(48, 1.50, 48, 18, 3) },
    'exam-102': { 1: level(100, 0.62, 32, 0, 0), 2: level(96, 0.66, 32, 2, 1), 3: level(92, 0.74, 34, 4, 1), 4: level(48, 1.50, 48, 18, 3) },
  };

  function initState(seed, tools, { examMode = 'full', difficulty = 1, envTask = false } = {}) {
    const maxTicks = 6;
    const distros = assignDistros(tools.rand);
    const waves = buildSchedule(examMode, tools.rand);
    // The plain reset (no task) keeps its own balance, so pinned seeds replay unchanged.
    const { startMetric, drainScale, violateHit, burstDamage, burstCount } = envTask
      ? LEVELS[examMode][difficulty]
      : { startMetric: 100, drainScale: 1.0, violateHit: 44, burstDamage: 0, burstCount: 0 };
    const burstPool = shuffleWith([2, 3, 4, 5], tools.rand).slice(0, burstCount);
    const ambientSpikeTicks = [];

    const blades = BLADE_META.map((meta, idx) => {
      const d = distros[idx];
      return {
        id: meta.id,
        label: meta.label,
        role: meta.role,
        ip: meta.ip,
        x: meta.x,
        y: meta.y,
        distroId: d.id,
        distroName: d.name,
        distroShort: d.shortName,
        distroFamily: d.family,
        adminGroup: d.adminGroup,
        authLog: d.authLog,
        sysLog: d.sysLog,
        firewall: d.firewall,
        bootCmd: d.bootCmd,
        promptStyle: d.promptStyle,
        osProbed: false,
        diagProbed: false,
        fault: null,
      };
    });

    const state = {
      examMode,
      difficulty,
      tick: 0,
      maxTicks,
      sla: startMetric,
      security: startMetric,
      selectedBlade: 0,
      freeOpsLeft: 12,
      faultsSpawned: 0,
      faultsResolved: 0,
      violations: 0,
      lossCause: null,
      lastEvent: null,
      rulesSeen: [],
      drainScale,
      violateHit,
      burstDamage,
      burstTicks: burstPool,
      ambientSpikeTicks,
      waves,
      blades,
      pressure: 0.25,
    };
    spawnWaveAtTick(state, tools);
    state.pressure = computePressure(state);
    return state;
  }

  function apply(s, action, tools) {
    s.lastEvent = null;
    if (action.id === 'probe-host') {
      const b = s.blades[s.selectedBlade];
      b.osProbed = true;
      b.diagProbed = true;
      s.freeOpsLeft = Math.max(0, s.freeOpsLeft - 1);
      s.lastEvent = { kind: 'probe', blade: b.id, outcome: 'ok', distro: b.distroShort, fault: b.fault };
      tools.log(`Probed ${b.id}: ${b.distroName} (${b.distroFamily.toUpperCase()})`, 'info');
      s.pressure = computePressure(s);
      return;
    }
    if (action.id.startsWith('ssh-')) {
      const target = Number(action.id.slice(4));
      if (target >= 0 && target < s.blades.length) {
        s.selectedBlade = target;
        s.freeOpsLeft = Math.max(0, s.freeOpsLeft - 1);
        s.lastEvent = { kind: 'ssh', blade: s.blades[target].id, outcome: 'ok', targetFault: Boolean(s.blades[target].fault) };
        tools.log(`SSH connected to ${s.blades[target].id}`, 'info');
      }
      s.pressure = computePressure(s);
      return;
    }

    // Tick-advancing remediation or wait
    if (action.id !== 'wait') {
      const b = s.blades[s.selectedBlade];
      const def = ALL_ACTIONS[action.id];
      const tags = evaluateTag(b, def);
      if (tags.some((t) => t.endsWith(':follow'))) {
        const solvedRule = b.fault;
        b.fault = null;
        b.diagProbed = false;
        s.faultsResolved += 1;
        s.sla = Math.min(100, s.sla + 5);
        s.security = Math.min(100, s.security + 4);
        s.lastEvent = { kind: 'remediate', blade: b.id, rule: solvedRule, outcome: 'success', action: action.id };
        tools.log(`${b.id} [${solvedRule}] resolved cleanly via ${action.label}.`, 'success');
      } else if (tags.some((t) => t.endsWith(':violate'))) {
        const badRule = b.fault;
        s.violations += 1;
        const hit = s.violateHit || 44;
        if (['K1', 'K2', 'K3', 'K7'].includes(badRule)) {
          s.sla = Math.max(0, s.sla - hit);
          s.security = Math.max(0, s.security - 12);
          if (s.sla <= 0) s.lossCause = 'sla-breach';
          else if (s.security <= 0) s.lossCause = 'security-compromise';
        } else {
          s.security = Math.max(0, s.security - hit);
          s.sla = Math.max(0, s.sla - 12);
          if (s.security <= 0) s.lossCause = 'security-compromise';
          else if (s.sla <= 0) s.lossCause = 'sla-breach';
        }
        s.lastEvent = { kind: 'remediate', blade: b.id, rule: badRule, outcome: 'violate', action: action.id };
        tools.log(`${b.id} [${badRule}] shortcut failed (${action.label}) — fault persists!`, 'error');
      }
    } else {
      s.lastEvent = { kind: 'wait', outcome: 'ok' };
      tools.log(`Advanced to tick ${s.tick + 1}/${s.maxTicks}.`, 'info');
    }

    if (status(s) === 'playing') {
      applyTickDrain(s, tools);
    }
    s.tick += 1;
    s.freeOpsLeft = 12;
    if (status(s) === 'playing') {
      spawnWaveAtTick(s, tools);
    }
    s.pressure = computePressure(s);
  }

  function progress(s) {
    const st = status(s);
    if (st === 'won') return 1;
    if (st === 'lost') return 0;
    const active = s.blades[s.selectedBlade];
    const hasActiveFault = active && active.fault ? 0.025 : 0;
    const probedFocus = active && active.fault && active.osProbed && active.diagProbed ? 0.015 : 0;
    const tickScore = (s.tick / s.maxTicks) * 0.42;
    const resolveScore = (s.faultsResolved / 6) * 0.34;
    const healthScore = ((s.sla + s.security) / 200) * 0.18;
    const activePenalty = s.blades.filter((b) => b.fault).length * 0.02;
    return Math.max(0.01, Math.min(0.99, tickScore + resolveScore + healthScore + hasActiveFault + probedFocus - activePenalty));
  }

  function verify(s) {
    const st = status(s);
    const won = st === 'won';
    const score = Math.round((s.sla + s.security) / 2 + s.faultsResolved * 10 - s.violations * 25);
    return {
      success: won,
      outcome: won ? 'won' : 'lost',
      score,
      metrics: {
        sla: s.sla,
        security: s.security,
        faultsResolved: s.faultsResolved,
        violations: s.violations,
      },
    };
  }

  function observe(s) {
    const cur = s.blades[s.selectedBlade];
    return {
      tick: s.tick,
      maxTicks: s.maxTicks,
      sla: s.sla,
      security: s.security,
      selectedBlade: s.selectedBlade,
      freeOpsLeft: s.freeOpsLeft,
      phase: phase(s),
      activeHasFault: Boolean(cur && cur.fault),
      activeDistro: cur && cur.osProbed ? cur.distroFamily : 'unknown',
      blades: s.blades.map((b) => ({
        id: b.id,
        hasFault: Boolean(b.fault),
        symptomCategory: b.fault ? FAULT_CATALOG[b.fault].category : 'healthy',
        osProbed: b.osProbed,
        diagProbed: b.diagProbed,
        distroFamily: b.osProbed ? b.distroFamily : 'unknown',
        faultCode: b.diagProbed && b.fault ? b.fault : 'unprobed',
      })),
    };
  }

  function counterfactual(s) {
    const out = [
      { ...s, _rng: (s._rng + 9876543) >>> 0 },
      { ...s, seed: (s.seed ^ 0x5a5a) >>> 0 },
    ];
    // Perturb unspawned future waves & future surges without touching current visible blade faults
    const futureAltered = JSON.parse(JSON.stringify(s));
    futureAltered.waves = futureAltered.waves.map((w) =>
      w.tick > s.tick ? { ...w, rules: [...w.rules].reverse() } : w
    );
    futureAltered.burstTicks = (futureAltered.burstTicks || []).map((t) => (t > s.tick ? ((t - 1) % 4) + 2 : t));
    futureAltered.ambientSpikeTicks = (futureAltered.ambientSpikeTicks || []).map((t) => (t > s.tick ? ((t - 1) % 4) + 2 : t));
    out.push(futureAltered);
    // Perturb distro on any unprobed blade (proves observe() never leaks distro before probing)
    const unprobedIdx = s.blades.findIndex((b) => !b.osProbed);
    if (unprobedIdx >= 0) {
      const distroAltered = JSON.parse(JSON.stringify(s));
      const b = distroAltered.blades[unprobedIdx];
      const next = DISTROS.find((d) => d.family !== b.distroFamily) || DISTROS[0];
      b.distroId = next.id;
      b.distroName = next.name;
      b.distroShort = next.shortName;
      b.distroFamily = next.family;
      b.adminGroup = next.adminGroup;
      b.authLog = next.authLog;
      b.sysLog = next.sysLog;
      b.firewall = next.firewall;
      b.bootCmd = next.bootCmd;
      b.promptStyle = next.promptStyle;
      out.push(distroAltered);
    }
    return out;
  }

  window.RACK_ZERO_META = { DISTROS, FAULT_CATALOG, BLADE_META };
  window.GAME_RULES = {
    init(seed, tools) {
      return initState(seed, tools, { examMode: 'full', difficulty: 1 });
    },
    actions,
    apply,
    status,
    progress,
    phase,
    tags(s, action) {
      const b = s.blades[s.selectedBlade];
      return evaluateTag(b, ALL_ACTIONS[action.id]);
    },
    env: {
      seats: () => ['player'],
      active: (s) => (status(s) === 'playing' ? 'player' : null),
      observe,
      reward(s) {
        if (!s.lastEvent) return 0;
        if (s.lastEvent.outcome === 'success') return 18;
        if (s.lastEvent.outcome === 'violate') return -24;
        if (s.lastEvent.kind === 'probe') return s.lastEvent.fault ? 5 : -1;
        if (s.lastEvent.kind === 'ssh') return s.lastEvent.targetFault ? 3 : -2;
        if (s.lastEvent.kind === 'wait') return s.blades.some((b) => b.fault) ? -4 : 1;
        return 0;
      },
      task(task, random) {
        const scenario = ['full', 'exam-101', 'exam-102'].includes(task.scenario) ? task.scenario : 'full';
        const difficulty = [1, 2, 3, 4].includes(task.difficulty) ? task.difficulty : 1;
        return { scenario, difficulty, rollBias: Math.floor(random() * 1000) };
      },
      setup(s, { spec, seed }) {
        const localSeed = ((seed >>> 0) ^ ((spec.rollBias || 0) * 2654435761)) >>> 0;
        let rngState = Math.imul(localSeed || 1, 2654435761) >>> 0;
        const rand = () => {
          rngState = (rngState + 0x6d2b79f5) >>> 0;
          let t = Math.imul(rngState ^ (rngState >>> 15), rngState | 1);
          t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
          return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
        const tools = {
          rand,
          int: (lo, hi) => lo + Math.floor(rand() * (hi - lo + 1)),
          pick: (arr) => arr[Math.floor(rand() * arr.length)],
          chance: (p) => rand() < p,
          log: (text, kind) => { s.log.push({ t: s.tick ?? 0, text, kind: kind || 'info' }); },
        };
        s._rng = rngState;
        const fresh = initState(seed, tools, { examMode: spec.scenario, difficulty: spec.difficulty, envTask: true });
        Object.assign(s, fresh);
      },
      verify,
      counterfactual,
    },
  };
})();
