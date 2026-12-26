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
      name: 'Fedora 41',
      shortName: 'FEDORA 41',
      family: 'rhel',
      osId: 'fedora',
      osLike: 'fedora',
      pkgTool: 'dnf / rpm',
      adminGroup: 'wheel',
      authLog: 'journalctl -u sshd',
      sysLog: 'journalctl',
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
    { id: 'gw-01', label: 'GW-01', role: 'Edge Gateway', x: 310, y: 380 },
    { id: 'app-02', label: 'APP-02', role: 'Worker Tier', x: 636, y: 380 },
    { id: 'db-03', label: 'DB-03', role: 'Postgres Core', x: 964, y: 380 },
    { id: 'vault-04', label: 'VAULT-04', role: 'Key & Backup', x: 1290, y: 380 },
  ];

  // Fault codes and the actions behind the Level 1 buttons. What a code looks like on a blade comes from INCIDENTS.
  // Action IDs are stable for ga.json and agents/informed.mjs; some keep older, narrower names.
  const FAULT_CATALOG = {
    K1: {
      ruleId: 'K1', exam: '101-500', category: 'systemd-boot',
      actions: [
        { id: 'act-k1-mask-nofail', type: 'sys-boot', kind: 'follow', rule: 'K1' },
        { id: 'act-k1-disable-force', type: 'shortcut', kind: 'violate', rule: 'K1' },
      ],
    },
    K2: {
      ruleId: 'K2', exam: '101-500', category: 'pkg-mgmt',
      actions: [
        { id: 'act-pkg-deb', type: 'pkg-mgmt', label: 'Repair with APT', family: 'deb', rule: 'K2' },
        { id: 'act-pkg-rhel', type: 'pkg-mgmt', label: 'Repair with DNF', family: 'rhel', rule: 'K2' },
        { id: 'act-pkg-suse', type: 'pkg-mgmt', label: 'Repair with Zypper', family: 'suse', rule: 'K2' },
      ],
    },
    K3: {
      ruleId: 'K3', exam: '101-500', category: 'proc-io',
      actions: [
        { id: 'act-k3-graceful-stream', type: 'proc-io', kind: 'follow', rule: 'K3' },
        { id: 'act-k3-sigkill-badpipe', type: 'shortcut', kind: 'violate', rule: 'K3' },
      ],
    },
    K4: {
      ruleId: 'K4', exam: '101-500', category: 'fs-perm',
      actions: [
        { id: 'act-k4-fd-sgid', type: 'fs-perm', kind: 'follow', rule: 'K4' },
        { id: 'act-k4-rm-777', type: 'shortcut', kind: 'violate', rule: 'K4' },
      ],
    },
    K5: {
      ruleId: 'K5', exam: '102-500', category: 'user-cron',
      actions: [
        { id: 'act-k5-deb-sudo', type: 'user-cron', families: ['deb'], rule: 'K5' },
        { id: 'act-k5-rpm-wheel', type: 'user-cron', families: ['rhel', 'suse'], rule: 'K5' },
        { id: 'act-k5-wipe-groups', type: 'shortcut', kind: 'violate', rule: 'K5' },
      ],
    },
    K6: {
      ruleId: 'K6', exam: '102-500', category: 'time-log',
      actions: [
        { id: 'act-k6-ntp-sync', type: 'time-log', kind: 'follow', rule: 'K6' },
        { id: 'act-k6-wronglog-notls', type: 'shortcut', kind: 'violate', rule: 'K6' },
      ],
    },
    K7: {
      ruleId: 'K7', exam: '102-500', category: 'net-route',
      actions: [
        { id: 'act-k7-cidr-nss', type: 'net-route', kind: 'follow', rule: 'K7' },
        { id: 'act-k7-outofsubnet', type: 'shortcut', kind: 'violate', rule: 'K7' },
      ],
    },
    K8: {
      ruleId: 'K8', exam: '102-500', category: 'sec-audit',
      actions: [
        { id: 'act-k8-strip-suid', type: 'sec-fw', kind: 'follow', rule: 'K8' },
        { id: 'act-k8-strip-all', type: 'shortcut', kind: 'violate', rule: 'K8' },
      ],
    },
  };

  // ---- Incidents ------------------------------------------------------------
  // Each fault code has several incidents, so the same code needs different commands from shift to shift.
  // n holds the names, numbers and addresses rolled for one blade (see rollNames).
  const pkgCmd = (family, deb, rhel, suse) => ({ deb, rhel, suse })[family];
  const admin = (family) => (family === 'deb' ? 'sudo' : 'wheel');
  const LISTENERS = [
    { unit: 'telnet.socket', port: 23, proto: 'tcp', name: 'telnet' },
    { unit: 'vsftpd.service', port: 21, proto: 'tcp', name: 'FTP' },
    { unit: 'tftp.socket', port: 69, proto: 'udp', name: 'TFTP' },
  ];
  const INCIDENTS = {
    K1: [
      {
        id: 'socket', topic: '101.3',
        symptom: (n) => `${n.unit} was disabled, but it keeps starting and failing`,
        labels: ['Mask Unit', 'Disable Unit'],
        cmd: (n) => `systemctl mask ${n.unit}.service`,
        bad: (n) => `systemctl disable ${n.unit}.service`,
      },
      {
        id: 'startup', topic: '101.3',
        symptom: (n) => `${n.unit} has been down since last night's reboot`,
        labels: ['Enable and Start', 'Mask Unit'],
        cmd: (n) => `systemctl enable --now ${n.unit}.service`,
        bad: (n) => `systemctl mask ${n.unit}.service`,
      },
      {
        id: 'timer', topic: '101.3/107.2',
        symptom: (n) => `retired job ${n.unit} still runs and fails every few minutes`,
        labels: ['Stop Its Timer', 'Disable Service'],
        cmd: (n) => `systemctl disable --now ${n.unit}.timer`,
        bad: (n) => `systemctl disable ${n.unit}.service`,
      },
    ],
    K2: [
      {
        id: 'corrupt', topic: '102.4/102.5',
        symptom: (n) => `${n.pkg} will not start after a disk error`,
        cmd: (n, f) => pkgCmd(f, `apt install --reinstall ${n.pkg}`, `dnf reinstall -y ${n.pkg}`, `zypper in -f ${n.pkg}`),
      },
      {
        id: 'not-installed', topic: '102.4/102.5',
        symptom: (n) => `${n.pkg} is missing from this rebuilt blade`,
        cmd: (n, f) => pkgCmd(f, `apt install ${n.pkg}`, `dnf install -y ${n.pkg}`, `zypper in ${n.pkg}`),
      },
      {
        id: 'lost-file', topic: '102.4/102.5',
        symptom: (n) => `${n.pkg} will not start after a cleanup script ran`,
        cmd: (n, f) => pkgCmd(f, `apt install --reinstall ${n.pkg}`, `dnf reinstall -y ${n.pkg}`, `zypper in -f ${n.pkg}`),
      },
    ],
    K3: [
      {
        id: 'runaway', topic: '103.5',
        symptom: (n) => `load is high and ${n.pkg} has stopped answering`,
        labels: ['Send SIGTERM', 'Send SIGKILL'],
        cmd: (n) => `kill -15 ${n.pid}`,
        bad: (n) => `kill -9 ${n.pid}`,
      },
      {
        id: 'nice', topic: '103.6',
        symptom: () => 'load is high, but the running backup must finish',
        labels: ['Lower Priority', 'Kill Backup'],
        cmd: (n) => `renice -n 10 -p ${n.jobPid}`,
        bad: (n) => `kill ${n.jobPid}`,
      },
      {
        id: 'zombie', topic: '103.5',
        symptom: (n) => `${n.pkg} leaves dead processes behind, and they pile up`,
        labels: ['Restart Service', 'Kill -9 Parent'],
        cmd: (n) => `systemctl restart ${n.pkg}`,
        bad: (n) => `kill -9 ${n.ppid}`,
      },
    ],
    K4: [
      {
        id: 'open-deleted', topic: '104.2',
        symptom: (n) => `${n.pkg} reports "No space left on device"`,
        labels: ['Empty Open File', 'Delete All Logs'],
        cmd: (n) => `truncate -s 0 /proc/${n.pid}/fd/${n.fd}`,
        bad: () => 'rm -rf /var/log/*',
      },
      {
        id: 'inodes', topic: '104.2',
        symptom: (n) => `${n.pkg} reports "No space left on device"`,
        labels: ['Clear Old Sessions', 'Delete All Logs'],
        cmd: (n) => `find /var/spool/${n.pkg}/sessions -type f -delete`,
        bad: () => 'rm -rf /var/log/*',
      },
      {
        id: 'big-log', topic: '104.2',
        symptom: (n) => `${n.pkg} reports "No space left on device"`,
        labels: ['Empty Debug Log', 'Delete All Logs'],
        cmd: (n) => `truncate -s 0 /var/log/${n.pkg}/debug.log`,
        bad: () => 'rm -rf /var/log/*',
      },
    ],
    K5: [
      {
        id: 'group', topic: '107.1',
        symptom: (n) => `${n.user} cannot use sudo`,
        labels: ['Use sudo Group', 'Use wheel Group', 'Set Groups (-G)'],
        cmd: (n, f) => `usermod -aG ${admin(f)} ${n.user}`,
        bad: (n, f) => `usermod -G ${admin(f)} ${n.user}`,
      },
      {
        id: 'no-user', topic: '107.1',
        symptom: (n) => `new account needed: ${n.user}, with sudo rights`,
        labels: ['Create with sudo', 'Create with wheel', 'Give nobody sudo'],
        cmd: (n, f) => `useradd -m -G ${admin(f)} ${n.user}`,
        bad: (n, f) => `usermod -aG ${admin(f)} nobody`,
      },
      {
        id: 'locked', topic: '107.1',
        symptom: (n) => `${n.user} cannot log in, and needs sudo rights`,
        labels: ['Unlock, Add sudo', 'Unlock, Add wheel', 'Blank Password'],
        cmd: (n, f) => `usermod -U ${n.user} && usermod -aG ${admin(f)} ${n.user}`,
        bad: (n) => `passwd -d ${n.user}`,
      },
      {
        id: 'two-groups', topic: '107.1',
        symptom: (n) => `${n.user} needs sudo rights and access to the ${n.group2} files`,
        labels: ['Add sudo + Team', 'Add wheel + Team', 'Set Groups (-G)'],
        cmd: (n, f) => `usermod -aG ${admin(f)},${n.group2} ${n.user}`,
        bad: (n) => `usermod -G ${n.group2} ${n.user}`,
      },
    ],
    K6: [
      {
        id: 'slow', topic: '108.1',
        symptom: () => 'HTTPS calls fail with a certificate error',
        labels: ['Enable NTP Sync', 'Skip TLS Check'],
        cmd: () => 'timedatectl set-ntp true',
        bad: () => 'curl -k https://vault-04:8443/',
      },
      {
        id: 'timezone', topic: '107.3',
        symptom: () => 'cron jobs run at the wrong hour (site standard: UTC)',
        labels: ['Set Zone to UTC', 'Set Clock by Hand'],
        cmd: () => 'timedatectl set-timezone UTC',
        bad: () => 'date -s 00:00',
      },
      {
        id: 'fast', topic: '108.1',
        symptom: () => 'HTTPS calls fail with a certificate error',
        labels: ['Unmask, Start NTP', 'Skip TLS Check'],
        cmd: (n, f) => { const unit = f === 'deb' ? 'systemd-timesyncd' : 'chronyd'; return `systemctl unmask ${unit} && systemctl enable --now ${unit}`; },
        bad: () => 'curl -k https://vault-04:8443/',
      },
    ],
    K7: [
      {
        id: 'gateway', topic: '109.1/109.3',
        symptom: () => 'reaches its neighbours, but nothing outside its subnet',
        labels: ['Fix Gateway', 'Keep Old Gateway'],
        cmd: (n) => `ip route replace default via ${n.gw}`,
        bad: (n) => `ip route replace default via ${n.badGw}`,
      },
      {
        id: 'no-route', topic: '109.3',
        symptom: () => 'reaches its neighbours, but nothing outside its subnet',
        labels: ['Add Gateway', 'Use Old Gateway'],
        cmd: (n) => `ip route add default via ${n.gw}`,
        bad: (n) => `ip route add default via ${n.badGw}`,
      },
      {
        id: 'link-down', topic: '109.3',
        symptom: () => 'cannot reach anything on the network',
        labels: ['Link Up, Add Route', 'Flush Addresses'],
        cmd: (n) => `ip link set ${n.nic} up && ip route add default via ${n.gw}`,
        bad: (n) => `ip addr flush dev ${n.nic}`,
      },
    ],
    K8: [
      {
        id: 'suid', topic: '110.1',
        symptom: () => 'audit: a local tool runs with root rights for every user',
        labels: ['Strip One SUID', 'Strip All SUID'],
        cmd: (n) => `chmod u-s /usr/local/bin/${n.helper}`,
        bad: () => 'find / -perm -4000 -exec chmod u-s {} +',
      },
      {
        id: 'listener', topic: '110.2',
        symptom: () => 'audit: an old plain-text service accepts connections',
        labels: ['Turn Service Off', 'Turn sshd Off'],
        cmd: (n) => `systemctl disable --now ${LISTENERS[n.listener].unit}`,
        bad: () => 'systemctl disable --now sshd',
      },
      {
        id: 'shadow', topic: '110.2',
        symptom: () => 'audit: every user can read the password hashes',
        labels: ['Protect One File', 'chmod -R /etc'],
        cmd: () => 'chmod o= /etc/shadow',
        bad: () => 'chmod -R 600 /etc',
      },
    ],
  };

  // Subnets with the router's address and an address just outside the block.
  const SUBNETS = [
    { net: '10.20.4.0', prefix: 26, gw: 1, bad: 65 },
    { net: '10.20.7.64', prefix: 26, gw: 65, bad: 1 },
    { net: '10.31.2.32', prefix: 27, gw: 33, bad: 65 },
    { net: '10.8.16.0', prefix: 25, gw: 1, bad: 129 },
    { net: '192.168.50.16', prefix: 28, gw: 17, bad: 33 },
    { net: '172.16.9.128', prefix: 26, gw: 129, bad: 193 },
  ];
  const UNIT_NAMES = ['legacy-sync', 'feed-import', 'report-export', 'mail-digest', 'stats-rollup'];
  const PKG_NAMES = ['app-worker', 'edge-proxy', 'queue-agent', 'metrics-relay'];
  const USER_NAMES = ['opsbot', 'deploy', 'ansible', 'relbot'];
  const TEAM_NAMES = ['webops', 'dba', 'release'];
  const HELPER_NAMES = ['diag-helper', 'netprobe', 'disk-report', 'quicktop'];

  // A small hash keeps these rolls out of the seeded random stream, so waves and distros replay as before.
  function hash(...parts) {
    let h = 2166136261;
    for (const ch of parts.join('|')) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
    h ^= h >>> 15;
    h = Math.imul(h, 2246822507);
    return (h ^ (h >>> 13)) >>> 0;
  }

  function rollNames(seed, idx, round) {
    const roll = (what, size) => hash(seed, idx, round, what) % size;
    const subnet = SUBNETS[hash(seed, 'subnet') % SUBNETS.length];
    const octets = subnet.net.split('.').slice(0, 3).join('.');
    const ppid = 1200 + roll('pid', 6800);
    return {
      unit: UNIT_NAMES[roll('unit', UNIT_NAMES.length)],
      pkg: PKG_NAMES[roll('pkg', PKG_NAMES.length)],
      user: USER_NAMES[roll('user', USER_NAMES.length)],
      group: 'backup',
      group2: TEAM_NAMES[roll('group', TEAM_NAMES.length)],
      helper: HELPER_NAMES[roll('helper', HELPER_NAMES.length)],
      listener: roll('listener', LISTENERS.length),
      ppid,
      pid: ppid + 2 + roll('child', 7),
      jobPid: ppid + 20 + roll('job', 60),
      fd: 4 + roll('fd', 6),
      port: [8443, 8080, 9000, 5000][roll('port', 4)],
      drift: 3 + roll('drift', 7),
      zone: ['Asia/Tokyo', 'America/New_York', 'Europe/Berlin'][roll('zone', 3)],
      nic: ['eth0', 'ens3', 'enp1s0'][roll('nic', 3)],
      net: subnet.net,
      prefix: subnet.prefix,
      gw: `${octets}.${subnet.gw}`,
      badGw: `${octets}.${subnet.bad}`,
      ip: `${octets}.${subnet.gw + 9 + idx}`,
    };
  }

  // Used when a blade has no rolled names, such as in tests.
  const DEFAULT_NAMES = {
    unit: 'legacy-sync', pkg: 'app-worker', user: 'opsbot', group: 'backup', group2: 'webops', helper: 'diag-helper', listener: 0,
    ppid: 1840, pid: 1842, jobPid: 1877, fd: 4, port: 8443, drift: 4, zone: 'Asia/Tokyo', nic: 'eth0',
    net: '10.20.4.0', prefix: 26, gw: '10.20.4.1', badGw: '10.20.4.65', ip: '10.20.4.10',
  };

  const namesOf = (blade) => blade.n || DEFAULT_NAMES;

  function incidentOf(blade) {
    if (!blade?.fault) return null;
    return INCIDENTS[blade.fault].find((x) => x.id === blade.incident) || INCIDENTS[blade.fault][0];
  }

  // The command and label behind one button on this blade.
  function describeAction(blade, action) {
    const inc = incidentOf(blade);
    const n = namesOf(blade);
    if (action.kind === 'violate') return { cmd: inc.bad(n, blade.distroFamily), label: inc.labels[inc.labels.length - 1] };
    const family = action.family || (action.families?.includes(blade.distroFamily) ? blade.distroFamily : action.families?.[0]) || blade.distroFamily;
    const label = blade.fault === 'K2' ? action.label : inc.labels[action.families?.[0] === 'rhel' ? 1 : 0];
    return { cmd: inc.cmd(n, family), label };
  }

  const fixCommand = (blade) => incidentOf(blade).cmd(namesOf(blade), blade.distroFamily);
  const symptomOf = (blade) => incidentOf(blade).symptom(namesOf(blade));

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

  // K2 is one objective on Debian systems and another on RPM systems, so its items name the family: "K2.deb/corrupt".
  function objectivesOf(rule, id, family) {
    if (rule === 'K2') return [family === 'deb' ? '102.4' : '102.5'];
    return INCIDENTS[rule].find((x) => x.id === id).topic.split('/');
  }
  const pkgFamily = (family) => (family === 'deb' ? 'deb' : 'rpm');
  const itemId = (rule, id, family) => `${rule}${rule === 'K2' ? `.${pkgFamily(family)}` : ''}/${id}`;
  const ruleOf = (item) => item.split(/[./]/)[0];

  // Everything the game can practise, in the form the progress store uses.
  const CATALOG = Object.entries(INCIDENTS).flatMap(([rule, list]) => (rule === 'K2' ? ['deb', 'rpm'] : ['']).flatMap((family) => (
    list.map((x) => ({ item: itemId(rule, x.id, family), objectives: objectivesOf(rule, x.id, family) })))));

  // Six keeps a review as forgiving as a normal shift: Levels 2 and 3 still survive one wrong fix in 9 of 10.
  const REVIEW_SIZE = 6;

  // A plan comes from the player's saved progress. `items` asks for exactly these incidents (a review).
  // `order` ranks the incidents of a normal shift, most urgent first. Without a plan, only the seed decides.
  function cleanPlan(plan) {
    const known = (list) => (Array.isArray(list) ? list : []).filter((x, i, all) => {
      return all.indexOf(x) === i && CATALOG.some((c) => c.item === x);
    });
    return { items: known(plan?.items).slice(0, REVIEW_SIZE), order: known(plan?.order) };
  }

  function buildSchedule(examMode, rand, plan) {
    const urgentFirst = (rules) => {
      const rank = (rule) => { const at = plan.order.findIndex((x) => ruleOf(x) === rule); return at < 0 ? Infinity : at; };
      return plan.order.length ? [...rules].sort((a, b) => (rank(a) === rank(b) ? 0 : rank(a) - rank(b))) : rules;
    };
    let r101 = urgentFirst(shuffleWith(EXAM_101_RULES, rand));
    let r102 = urgentFirst(shuffleWith(EXAM_102_RULES, rand));
    if (plan.items.length) {
      const rules = plan.items.map(ruleOf);
      return rules.flatMap((_, i) => (i % 2 ? [] : [{ tick: i / 2, rules: rules.slice(i, i + 2) }]));
    }
    if (examMode === 'full' && plan.order.length) {
      const all = urgentFirst([...r101, ...r102]);
      r101 = all.slice(0, 4);
      r102 = all.slice(4);
    }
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
    const active = s.blades.filter((b) => b.fault).length;
    if (s.untimed) return Number((0.2 + active * 0.05).toFixed(3));
    let base = 0.22;
    if (s.tick >= 4) base = 0.78;
    else if (s.tick >= 2) base = 0.50;
    else base = 0.20 + (s.tick / maxTicks) * 0.12;
    return Math.min(1, Number((base + active * 0.05).toFixed(3)));
  }

  // Without the clock, new tickets come only when every open ticket is fixed.
  function nextUntimedWave(s) {
    if (s.queue.length || s.blades.some((b) => b.fault)) return undefined;
    let arrived = s.faultsSpawned;
    return s.waves.find((w) => { arrived -= w.rules.length; return arrived < 0; });
  }

  // Puts waiting faults on healthy blades. A fault with no free blade waits its turn, so none is ever dropped.
  function spawnWaveAtTick(s, tools) {
    const wave = s.untimed ? nextUntimedWave(s) : s.waves.find((w) => w.tick === s.tick);
    const freeIdx = wave ? shuffleWith([0, 1, 2, 3].filter((i) => !s.blades[i].fault), tools.rand) : [];
    // The second shuffle keeps the random stream, and so every seed's distros and waves, as they were.
    if (wave) shuffleWith([0, 1, 2, 3], tools.rand);
    if (wave) s.queue.push(...wave.rules);
    const free = wave ? freeIdx : [0, 1, 2, 3].filter((i) => !s.blades[i].fault);
    while (free.length && s.queue.length) {
      const ruleId = s.queue.shift();
      const round = s.incidents.length + 1;
      const seen = s.incidents.filter((x) => x.rule === ruleId).length;
      const pool = INCIDENTS[ruleId];
      const planned = [...s.plan.items, ...s.plan.order].filter((x) => ruleOf(x) === ruleId);
      const item = planned[seen % planned.length];
      // A package fault goes to a blade of the family to practise, if one is free.
      const wanted = item?.match(/\.(\w+)\//)?.[1];
      const at = Math.max(0, wanted ? free.findIndex((i) => pkgFamily(s.blades[i].distroFamily) === wanted) : 0);
      const [idx] = free.splice(at, 1);
      const b = s.blades[idx];
      b.fault = ruleId;
      b.incident = item ? item.split('/')[1] : pool[(hash(s.shiftSeed, ruleId) + seen) % pool.length].id;
      b.n = rollNames(s.shiftSeed, idx, round);
      delete b.host;
      b.diagProbed = false;
      s.faultsSpawned += 1;
      if (!s.rulesSeen.includes(ruleId)) s.rulesSeen.push(ruleId);
      s.incidents.push({ rule: ruleId, incident: b.incident, family: b.distroFamily, blade: b.id, symptom: symptomOf(b), cmd: fixCommand(b), resolved: false });
      tools.log(`${b.id}: ${symptomOf(b)} [${ruleId}]`, 'alert');
    }
  }

  const plannedFaults = (s) => s.waves.reduce((sum, w) => sum + w.rules.length, 0);

  // The shift ends early once every planned fault has arrived and is fixed.
  function allClear(s) {
    return s.faultsSpawned >= plannedFaults(s) && s.blades.every((b) => !b.fault);
  }

  function phase(s) {
    if (s.tick < 2) return 'exam-101';
    if (s.tick < 4) return 'exam-102';
    return 'final-audit';
  }

  function terminal(s) {
    return status(s) !== 'playing';
  }

  function status(s) {
    if (s.sla <= 0 || s.security <= 0) return 'lost';
    if ((!s.untimed && s.tick >= s.maxTicks) || allClear(s)) return 'won';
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
        out.push({ id: a.id, type: a.type, label: describeAction(active, a).label, at: active.id });
      }
    }
    if (!s.untimed) out.push({ id: 'wait', type: 'wait', label: 'Wait 1 Tick', idle: true });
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
    full: { 1: level(100, 0.36, 26, 0, 0), 2: level(98, 0.38, 27, 2, 1), 3: level(97, 0.40, 27, 3, 1), 4: level(92, 0.86, 48, 6, 1) },
    'exam-101': { 1: level(100, 0.62, 32, 0, 0), 2: level(96, 0.66, 32, 2, 1), 3: level(92, 0.74, 34, 4, 1), 4: level(48, 1.50, 48, 18, 3) },
    'exam-102': { 1: level(100, 0.62, 32, 0, 0), 2: level(96, 0.66, 32, 2, 1), 3: level(92, 0.74, 34, 4, 1), 4: level(48, 1.50, 48, 18, 3) },
  };

  function initState(seed, tools, { examMode = 'full', difficulty = 1, envTask = false, plan: rawPlan, untimed = false } = {}) {
    const plan = cleanPlan(rawPlan);
    const maxTicks = plan.items.length ? plan.items.length + 3 : examMode === 'full' ? 11 : 8;
    const distros = assignDistros(tools.rand);
    const waves = buildSchedule(examMode, tools.rand, plan);
    // The plain reset (no task) keeps its own balance, so pinned seeds replay unchanged.
    const { startMetric, drainScale, violateHit, burstDamage, burstCount } = envTask
      ? LEVELS[plan.items.length ? 'full' : examMode][difficulty]
      : { startMetric: 100, drainScale: 1.0, violateHit: 44, burstDamage: 0, burstCount: 0 };
    const burstPool = shuffleWith([2, 3, 4, 5], tools.rand).slice(0, burstCount);
    const ambientSpikeTicks = [];

    const shiftSeed = seed >>> 0;
    const blades = BLADE_META.map((meta, idx) => {
      const d = distros[idx];
      return {
        id: meta.id,
        label: meta.label,
        role: meta.role,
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
        incident: null,
        n: rollNames(shiftSeed, idx, 0),
      };
    });

    const state = {
      examMode,
      difficulty,
      untimed,
      shiftSeed,
      plan,
      queue: [],
      incidents: [],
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
      if (!s.untimed) s.freeOpsLeft = Math.max(0, s.freeOpsLeft - 1);
      s.lastEvent = { kind: 'probe', blade: b.id, outcome: 'ok', distro: b.distroShort, fault: b.fault };
      tools.log(`Probed ${b.id}: ${b.distroName} (${b.distroFamily.toUpperCase()})`, 'info');
      s.pressure = computePressure(s);
      return;
    }
    if (action.id.startsWith('ssh-')) {
      const target = Number(action.id.slice(4));
      if (target >= 0 && target < s.blades.length) {
        s.selectedBlade = target;
        if (!s.untimed) s.freeOpsLeft = Math.max(0, s.freeOpsLeft - 1);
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
        b.incident = null;
        delete b.host;
        b.diagProbed = false;
        const done = s.incidents.findLast((x) => x.blade === b.id);
        if (done) done.resolved = true;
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

    // Without the clock, only the commands themselves change the meters.
    if (!s.untimed) {
      if (status(s) === 'playing') applyTickDrain(s, tools);
      s.tick += 1;
    }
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
    const resolveScore = (s.faultsResolved / plannedFaults(s)) * 0.34;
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
      delete b.host;
      out.push(distroAltered);
    }
    return out;
  }

  window.RACK_ZERO_META = { CATALOG, REVIEW_SIZE, objectivesOf, itemId, DISTROS, FAULT_CATALOG, BLADE_META, INCIDENTS, LISTENERS, DEFAULT_NAMES, namesOf, rollNames, incidentOf, describeAction, fixCommand, symptomOf, plannedFaults };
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
        return { scenario, difficulty, rollBias: Math.floor(random() * 1000), ...(task.plan ? { plan: cleanPlan(task.plan) } : {}), ...(task.untimed === true ? { untimed: true } : {}) };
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
        const fresh = initState(seed, tools, { examMode: spec.scenario, difficulty: spec.difficulty, envTask: true, plan: spec.plan, untimed: spec.untimed });
        Object.assign(s, fresh);
      },
      verify,
      counterfactual,
    },
  };
})();
