// The simulated Linux host behind each blade: plain data that commands read and change.
// A fault is a broken starting state (BREAK) plus the checks that must hold again (GOALS).
(() => {
  const META = window.RACK_ZERO_META;
  const GB = 1024 ** 3;
  const DISK_SIZE = 40 * GB;
  const DISK_BASE = 11 * GB;
  const INODES = 2621440;
  const INODES_BASE = 241100;
  const EPOCH = Date.UTC(2025, 11, 16, 0, 12, 1);

  const timeUnit = (b) => (b.distroFamily === 'deb' ? 'systemd-timesyncd.service' : 'chronyd.service');
  const sshUnit = (b) => (b.distroFamily === 'deb' ? 'ssh.service' : 'sshd.service');
  const helperPath = (n) => `/usr/local/bin/${n.helper}`;
  const binPath = (n) => `/usr/sbin/${n.pkg}`;
  const shadowMode = (b) => (b.distroFamily === 'rhel' ? 0 : 0o640);

  // A fresh openSUSE Leap keeps its wheel rule commented out, and sudo asks everyone for the root password.
  // The rack's blades follow SUSE's own guide instead, so wheel gives sudo rights. See design/distro-facts.md.
  const wheelNote = (b) => (b.distroFamily === 'suse' ? ' (This rack turned on the wheel rule in /etc/sudoers. On a fresh openSUSE it is off, and sudo asks for the root password.)' : '');

  const file = (mode, size = 1200, extra = {}) => ({ mode, size, owner: 'root', group: 'root', ...extra });
  const dir = (mode = 0o755, extra = {}) => file(mode, 4096, { dir: true, ...extra });
  const unit = (desc, active, enabled, extra = {}) => ({ desc, active, enabled, masked: false, ...extra });

  // A new root home has no visible files, so a first "ls" would print nothing. This one says what the terminal is.
  const NOTES = `This terminal is a simulation made for the game, not a real Linux machine.
Files, pipes, variables, loops and the common admin commands work.
Type help to see them. The lab says so when it lacks a command.
`;
  const own = (text) => file(0o644, text.length, { text, raw: true, mine: true });

  function healthyHost(b) {
    const n = META.namesOf(b);
    const deb = b.distroFamily === 'deb';
    const h = {
      zone: 'UTC',
      drift: 0,
      link: true,
      route: n.gw,
      groups: { root: [], [b.adminGroup]: [n.user], backup: [n.user], webops: [], dba: [], release: [], nogroup: [] },
      users: {
        root: { uid: 0, shell: '/bin/bash' },
        nobody: { uid: 65534, shell: '/usr/sbin/nologin' },
        [n.user]: { uid: 1004, shell: '/bin/bash' },
      },
      units: {
        [`${n.pkg}.service`]: unit(n.pkg, 'active', true, { pid: n.ppid }),
        [sshUnit(b)]: unit('OpenSSH server daemon', 'active', true, { pid: 911 }),
        [b.distroFamily === 'rhel' ? 'crond.service' : 'cron.service']: unit('Command scheduler', 'active', true, { pid: 640 }),
        'systemd-journald.service': unit('Journal Service', 'active', true, { pid: 402 }),
        [timeUnit(b)]: unit('Network time client', 'active', true, { pid: 655 }),
        [deb ? 'ufw.service' : 'firewalld.service']: unit('Firewall', 'active', true),
      },
      procs: [
        { pid: 1, ppid: 0, user: 'root', cpu: 0, mem: 0.6, stat: 'Ss', ni: 0, cmd: '/usr/lib/systemd/systemd', name: 'systemd', fds: [] },
        { pid: 402, ppid: 1, user: 'root', cpu: 0.1, mem: 0.4, stat: 'Ss', ni: 0, cmd: '/usr/lib/systemd/systemd-journald', name: 'systemd-journald', fds: [] },
        { pid: 911, ppid: 1, user: 'root', cpu: 0, mem: 0.3, stat: 'Ss', ni: 0, cmd: 'sshd: /usr/sbin/sshd -D', name: 'sshd', fds: [] },
      ],
      pkg: { installed: true, file: 'ok' },
      files: {
        '/': dir(), '/etc': dir(), '/etc/cron.d': dir(), '/etc/ssh': dir(), '/usr': dir(), '/usr/bin': dir(), '/usr/sbin': dir(),
        ...Object.fromEntries(['bin', 'sbin', 'lib'].map((d) => [`/${d}`, file(0o777, 0, { link: `usr/${d}` })])), '/usr/lib': dir(), '/usr/share': dir(),
        '/boot': dir(), '/dev': dir(), '/dev/null': file(0o666, 0, { dev: true }), '/media': dir(), '/mnt': dir(), '/mnt/cold-archive': dir(), '/opt': dir(), '/proc': dir(0o555), '/run': dir(), '/sys': dir(0o555),
        '/proc/cpuinfo': file(0o444, 0, { text: Array.from({ length: 4 }, (_, i) => `processor\t: ${i}\nvendor_id\t: GenuineIntel\nmodel name\t: Virtual CPU\ncpu cores\t: 4\n`).join('\n') }),
        '/proc/meminfo': file(0o444, 0, { text: 'MemTotal:        8130560 kB\nSwapTotal:       2097152 kB' }),
        '/proc/version': file(0o444, 0, { text: 'Linux version 6.8.0' }),
        '/proc/cmdline': file(0o444, 0, { text: 'BOOT_IMAGE=/boot/vmlinuz-6.8.0 root=UUID=5f1c-root ro quiet' }),
        '/var/lib': dir(), '/var/tmp': dir(0o1777), '/etc/hostname': file(0o644), '/etc/localtime': file(0o777, 0, { link: '../usr/share/zoneinfo/UTC' }),
        [`/home/${n.user}`]: dir(b.distroId === 'ubuntu-24.04' ? 0o750 : b.distroId === 'debian-12' ? 0o755 : 0o700, { owner: n.user, group: n.user }),
        '/root/.bashrc': own('# ~/.bashrc: runs in every interactive shell\n'), '/root/notes.txt': own(NOTES),
        '/usr/local': dir(), '/usr/local/bin': dir(), '/home': dir(), '/root': dir(0o700), '/srv': dir(),
        '/srv/team': dir(0o2770, { group: 'webops' }), '/tmp': dir(0o1777), '/var': dir(), '/var/log': dir(), '/var/spool': dir(),
        [`/var/log/${n.pkg}`]: dir(), [`/var/spool/${n.pkg}`]: dir(), [`/var/spool/${n.pkg}/sessions`]: dir(0o755, { entries: 214 }),
        '/etc/passwd': file(0o644), '/etc/group': file(0o644), '/etc/shadow': file(shadowMode(b), 900, { group: deb || b.distroFamily === 'suse' ? 'shadow' : 'root' }),
        '/etc/fstab': file(0o644, 180, { text: 'UUID=5f1c-root  /                  ext4  defaults         0 1\n/dev/sdb1       /mnt/cold-archive  ext4  defaults,nofail  0 2' }),
        '/etc/hosts': file(0o644), '/etc/os-release': file(0o644), '/etc/sudoers': file(0o440, 1700),
        '/etc/nsswitch.conf': file(0o644, 90, { text: 'passwd: files systemd\ngroup:  files systemd\nhosts:  files dns' }),
        '/etc/resolv.conf': file(0o644, 60, { text: 'nameserver 10.0.0.53\nsearch rack' }),
        '/etc/ssh/sshd_config': file(deb ? 0o644 : 0o600, 3200, { text: 'Port 22\nPermitRootLogin prohibit-password\nPasswordAuthentication no' }),
        '/etc/cron.d/db-maint': file(0o644, 80, { text: '# m h dom mon dow user  command\n*/5 * * * * postgres /usr/local/bin/rotate.sh' }),
        '/usr/bin/passwd': file(0o4755, 64000), '/usr/bin/sudo': file(b.distroFamily === 'rhel' ? 0o4111 : 0o4755, 277000), '/usr/bin/su': file(0o4755, 55000),
        [binPath(n)]: file(0o755, 1843200),
        [helperPath(n)]: file(0o755, 16800),
        '/usr/local/bin/rotate.sh': file(0o755, 400, { text: '#!/bin/sh\nexec logrotate /etc/logrotate.conf' }),
        [`/var/log/${n.pkg}/access.log`]: file(0o640, 41 * 1024 ** 2, { text: `GET /health 200` }),
      },
      journal: [`systemd[1]: Started ${n.pkg}.service.`],
    };
    for (const path of [b.authLog, b.sysLog]) if (path.startsWith('/')) h.files[path] = file(0o640, 52000, { log: true });
    startService(h, n);
    return h;
  }

  // The service always runs as a parent process with one worker. A restart gives both a clean start.
  function startService(h, n, bump = 0) {
    stopService(h, n);
    const log = `/var/log/${n.pkg}/access.log`;
    const ppid = n.ppid + bump;
    const pid = n.pid + bump;
    h.procs.push(
      { pid: ppid, ppid: 1, user: 'root', cpu: 0.1, mem: 0.5, stat: 'Ss', ni: 0, cmd: `${n.pkg}: master process`, name: n.pkg, role: 'master', fds: [] },
      { pid, ppid, user: 'www', cpu: 1.2, mem: 1.4, stat: 'S', ni: 0, cmd: `${n.pkg}: worker process`, name: n.pkg, role: 'worker', fds: [{ fd: n.fd, path: log }] },
    );
    Object.assign(h.units[`${n.pkg}.service`], { active: 'active', pid: ppid });
  }

  function stopService(h, n) {
    h.procs = h.procs.filter((p) => p.name !== n.pkg);
  }

  const worker = (h) => h.procs.find((p) => p.role === 'worker');

  // A child of systemd logs the first line, under the start of the program's name in brackets.
  const execFailed = (n, what) => {
    const service = `${n.pkg}.service`;
    return [`(${n.pkg.slice(0, 8)})[${n.ppid + 3}]: ${service}: ${what}`,
      `systemd[1]: ${service}: Main process exited, code=exited, status=203/EXEC`,
      `systemd[1]: ${service}: Failed with result 'exit-code'.`];
  };

  const BREAK = {
    socket(h, n) {
      h.units[`${n.unit}.service`] = unit(`${n.unit} (retired)`, 'failed', false, { trigger: `${n.unit}.socket` });
      h.units[`${n.unit}.socket`] = unit(`${n.unit} activation socket`, 'active', true, { triggers: `${n.unit}.service` });
      h.journal.push(`systemd[1]: ${n.unit}.socket: Incoming connection, starting ${n.unit}.service.`,
        `systemd[1]: ${n.unit}.service: Main process exited, code=exited, status=1/FAILURE`);
    },
    timer(h, n) {
      h.units[`${n.unit}.service`] = unit(`${n.unit} (retired)`, 'failed', false, { trigger: `${n.unit}.timer` });
      h.units[`${n.unit}.timer`] = unit(`Run ${n.unit} every 5 minutes`, 'active', true, { triggers: `${n.unit}.service` });
      h.journal.push(`systemd[1]: Starting ${n.unit}.service...`, `systemd[1]: ${n.unit}.service: Main process exited, code=exited, status=1/FAILURE`);
    },
    startup(h, n) {
      h.units[`${n.unit}.service`] = unit(n.unit, 'inactive', false);
      h.journal.push(`systemd[1]: Reached target multi-user.target.`);
    },
    corrupt(h, n) {
      h.pkg.file = 'modified';
      stopService(h, n);
      Object.assign(h.units[`${n.pkg}.service`], { active: 'failed', pid: 0 });
      h.journal.push(...execFailed(n, `Failed to execute ${binPath(n)}: Exec format error`));
    },
    'lost-file'(h, n) {
      h.pkg.file = 'missing';
      delete h.files[binPath(n)];
      stopService(h, n);
      Object.assign(h.units[`${n.pkg}.service`], { active: 'failed', pid: 0 });
      h.journal.push(...execFailed(n, `Failed to locate executable ${binPath(n)}: No such file or directory`));
    },
    'not-installed'(h, n) {
      h.pkg = { installed: false, file: 'missing' };
      delete h.files[binPath(n)];
      stopService(h, n);
      delete h.units[`${n.pkg}.service`];
      h.journal = ['systemd[1]: Startup finished in 14.202s.'];
    },
    runaway(h, n) {
      Object.assign(worker(h), { cpu: 98.7, mem: 6.1, stat: 'R', stuck: true });
      h.journal.push(`${n.pkg}[${n.ppid}]: worker ${n.pid} not responding, 412 writes still in memory`);
    },
    nice(h, n) {
      h.procs.push({ pid: n.jobPid, ppid: 640, user: 'root', cpu: 96.4, mem: 2.2, stat: 'R', ni: 0, cmd: '/usr/local/bin/nightly-backup --full', name: 'nightly-backup', role: 'job', fds: [] });
      h.journal.push('CRON[1201]: (root) CMD (/usr/local/bin/nightly-backup --full)');
    },
    zombie(h, n) {
      for (let i = 0; i < 3; i++) {
        h.procs.push({ pid: n.pid + 11 + i * 3, ppid: n.ppid, user: 'www', cpu: 0, mem: 0, stat: 'Z', ni: 0, cmd: `[${n.pkg}] <defunct>`, name: n.pkg, role: 'zombie', fds: [] });
      }
      h.journal.push(`${n.pkg}[${n.ppid}]: child exited, status not collected`);
    },
    'open-deleted'(h, n) {
      Object.assign(worker(h).fds[0], { path: `/var/log/${n.pkg}/trace.log`, deleted: true, size: DISK_SIZE - DISK_BASE });
      h.journal.push(`${n.pkg}[${n.pid}]: write failed: No space left on device`);
    },
    'big-log'(h, n) {
      const path = `/var/log/${n.pkg}/debug.log`;
      h.files[path] = file(0o640, DISK_SIZE - DISK_BASE, { text: 'DEBUG poll ok\nDEBUG poll ok' });
      worker(h).fds[0].path = path;
      h.journal.push(`${n.pkg}[${n.pid}]: write failed: No space left on device`);
    },
    inodes(h, n) {
      h.files[`/var/spool/${n.pkg}/sessions`].entries = INODES - INODES_BASE;
      h.journal.push(`${n.pkg}[${n.pid}]: cannot create session file: No space left on device`);
    },
    group(h, n, b) {
      h.groups[b.adminGroup] = [];
      h.journal.push(`sudo[2301]: ${n.user} : user NOT in sudoers ; TTY=pts/0 ; PWD=/home/${n.user} ; USER=root ; COMMAND=/usr/bin/systemctl`);
    },
    'no-user'(h, n, b) {
      delete h.users[n.user];
      delete h.files[`/home/${n.user}`];
      h.groups[b.adminGroup] = [];
      h.groups.backup = [];
      h.journal.push(`sshd[2288]: Invalid user ${n.user} from ${n.gw} port 51514`);
    },
    locked(h, n, b) {
      h.users[n.user].locked = true;
      h.groups[b.adminGroup] = [];
      h.journal.push(`sshd[2288]: User ${n.user} not allowed because account is locked`);
    },
    'two-groups'(h, n, b) {
      h.groups[b.adminGroup] = [];
      h.journal.push(`sudo[2301]: ${n.user} : user NOT in sudoers ; TTY=pts/0 ; PWD=/home/${n.user} ; USER=root ; COMMAND=/usr/bin/ls /srv/${n.group2}`);
    },
    slow(h, n, b) {
      h.drift = -n.drift;
      Object.assign(h.units[timeUnit(b)], { active: 'inactive', enabled: false });
      h.journal.push('vault-client[1490]: x509: certificate is not yet valid');
    },
    fast(h, n, b) {
      h.drift = n.drift * 24;
      Object.assign(h.units[timeUnit(b)], { active: 'inactive', enabled: false, masked: true });
      h.journal.push('vault-client[1490]: x509: certificate has expired');
    },
    timezone(h, n) {
      h.zone = n.zone;
      h.files['/etc/localtime'].link = `../usr/share/zoneinfo/${n.zone}`;
      h.journal.push('CRON[1201]: (root) CMD (/usr/local/bin/rotate.sh)');
    },
    gateway(h, n) {
      h.route = n.badGw;
      h.journal.push(`kernel: ${n.nic}: link becomes ready`, 'chronyd[655]: Network is unreachable');
    },
    'no-route'(h, n) {
      h.route = null;
      h.journal.push(`kernel: ${n.nic}: link becomes ready`, 'chronyd[655]: Network is unreachable');
    },
    'link-down'(h, n) {
      h.link = false;
      h.route = null;
      h.journal.push(`kernel: ${n.nic}: link is down`);
    },
    suid(h, n) {
      h.files[helperPath(n)].mode = 0o4755;
      h.journal.push('audit[3310]: unexpected SUID root file under /usr/local');
    },
    listener(h, n) {
      const l = META.LISTENERS[n.listener];
      h.units[l.unit] = unit(`${l.name} server`, 'active', true, { listen: l });
      h.journal.push('audit[3310]: unencrypted login service reachable from the network');
    },
    shadow(h) {
      h.files['/etc/shadow'].mode |= 0o044;
      h.journal.push('audit[3310]: password hashes readable by unprivileged users');
    },
  };

  const canStart = (h, name) => {
    const u = h.units[name];
    const t = h.units[u.trigger];
    return !u.masked && (u.active === 'active' || Boolean(t && (t.active === 'active' || (t.enabled && !t.masked))));
  };
  const triggerGone = (h, n) => !canStart(h, `${n.unit}.service`);
  const packageOk = (h) => h.pkg.installed && h.pkg.file === 'ok';
  const isAdmin = (h, n, b) => Boolean(h.users[n.user]) && h.groups[b.adminGroup].includes(n.user);
  const clockOk = (h, n, b) => h.drift === 0 && h.units[timeUnit(b)].active === 'active' && h.units[timeUnit(b)].enabled;
  const networkOk = (h, n) => h.link && h.route === n.gw;
  const spaceOk = (h, n) => diskUsed(h) < 0.9 * DISK_SIZE && inodesUsed(h) < 0.9 * INODES && Boolean(h.files[`/var/spool/${n.pkg}/sessions`]);

  const GOALS = {
    socket: triggerGone,
    timer: triggerGone,
    startup: (h, n) => h.units[`${n.unit}.service`].active === 'active' && h.units[`${n.unit}.service`].enabled,
    corrupt: packageOk,
    'lost-file': packageOk,
    'not-installed': packageOk,
    runaway: (h) => Boolean(worker(h)) && !h.procs.some((p) => p.stuck),
    nice: (h) => h.procs.some((p) => p.role === 'job' && p.ni >= 5),
    zombie: (h) => Boolean(worker(h)) && !h.procs.some((p) => p.stat === 'Z'),
    'open-deleted': spaceOk,
    'big-log': spaceOk,
    inodes: spaceOk,
    group: isAdmin,
    'no-user': isAdmin,
    locked: (h, n, b) => isAdmin(h, n, b) && !h.users[n.user].locked,
    'two-groups': (h, n, b) => isAdmin(h, n, b) && h.groups[n.group2].includes(n.user) && h.groups.backup.includes(n.user),
    slow: clockOk,
    fast: clockOk,
    timezone: (h) => h.zone === 'UTC',
    gateway: networkOk,
    'no-route': networkOk,
    'link-down': networkOk,
    suid: (h, n) => { const f = h.files[helperPath(n)]; return Boolean(f) && !(f.mode & 0o6000) && Boolean(f.mode & 0o100); },
    listener: (h, n) => { const u = h.units[META.LISTENERS[n.listener].unit]; return u.active !== 'active' && (!u.enabled || u.masked); },
    shadow: (h) => { const f = h.files['/etc/shadow']; return !(f.mode & 0o007); },
  };

  function diskUsed(h) {
    let used = DISK_BASE;
    for (const f of Object.values(h.files)) if (!f.dir) used += f.size;
    for (const p of h.procs) for (const d of p.fds) if (d.deleted) used += d.size;
    return Math.min(DISK_SIZE, used);
  }

  function inodesUsed(h) {
    let used = INODES_BASE + Object.keys(h.files).length;
    for (const f of Object.values(h.files)) used += f.entries || 0;
    return Math.min(INODES, used);
  }

  // The host is kept on the blade, so a restored or replayed state brings its own host with it.
  function hostOf(b) {
    if (!b.host) {
      b.host = healthyHost(b);
      const inc = META.incidentOf(b);
      if (inc) BREAK[inc.id](b.host, META.namesOf(b), b);
    }
    return b.host;
  }

  function isFixed(b) {
    const inc = META.incidentOf(b);
    return !inc || GOALS[inc.id](hostOf(b), META.namesOf(b), b);
  }

  // ---- Teaching text --------------------------------------------------------
  // hints: the idea, then the tool, then the syntax with blanks. The full command is added after these.
  // why: true of every accepted fix. harm: what is wrong with the Level 1 shortcut button.
  const verify = (b) => (b.distroFamily === 'deb' ? 'dpkg -V' : 'rpm -V');
  const LESSONS = {
    socket: {
      title: 'Socket activation',
      hints: () => ['A service can be started by something other than the boot process.',
        'systemctl status names what triggers a unit. Compare what systemctl mask and disable do.',
        'systemctl ____ <service>, or systemctl disable ____ <the trigger>'],
      why: () => 'A disabled service can still be started by its socket. Masking it, or stopping and disabling the socket, prevents that.',
      harm: () => 'disable only removes boot links, so the socket still starts the service.',
    },
    timer: {
      title: 'Timer activation',
      hints: () => ['systemd can run jobs on a schedule, much like cron.',
        'systemctl list-timers shows the schedules. The service itself is already disabled.',
        'systemctl disable ____ <name>.____'],
      why: () => 'A timer starts its service on schedule, whether or not the service is enabled.',
      harm: () => 'The service was never enabled. Its timer keeps starting it.',
    },
    startup: {
      title: 'Starting at boot',
      hints: () => ['Running now and starting at boot are two separate settings.',
        'systemctl is-enabled and is-active show each one. systemctl start and enable change them.',
        'systemctl enable ____ <service>'],
      why: () => 'enable makes a unit start at boot, and start runs it now. enable --now does both.',
      harm: () => 'A masked unit cannot start at all. This service is needed.',
    },
    corrupt: {
      title: 'Damaged package file',
      hints: (n, b) => ['The package manager remembers what each installed file should look like.',
        `Compare the files with ${verify(b)} ${n.pkg}, then reinstall the package. The version is current, so a plain install changes nothing.`,
        b.distroFamily === 'deb' ? 'apt install --____ <package>' : b.distroFamily === 'suse' ? 'zypper in -__ <package>' : 'dnf ____ <package>'],
      why: () => 'Verifying shows which files changed, and reinstalling restores them.',
      harm: (n, b) => `${b.distroName} does not use that package manager.`,
    },
    'lost-file': {
      title: 'Missing package file',
      hints: (n, b) => ['A package can be installed while one of its files is gone.',
        `Read the journal for the path, then check with ${verify(b)} ${n.pkg}.`,
        b.distroFamily === 'deb' ? 'apt install --____ <package>' : b.distroFamily === 'suse' ? 'zypper in -__ <package>' : 'dnf ____ <package>'],
      why: () => 'The package was still registered as installed, so only a reinstall puts the file back.',
      harm: (n, b) => `${b.distroName} does not use that package manager.`,
    },
    'not-installed': {
      title: 'Missing package',
      hints: (n, b) => ['Check whether the package is installed before you try to repair it.',
        b.distroFamily === 'deb' ? 'dpkg -l lists packages, and apt installs them.' : `rpm -q queries packages, and ${b.distroFamily === 'suse' ? 'zypper' : 'dnf'} installs them.`,
        b.distroFamily === 'deb' ? 'apt ____ <package>' : b.distroFamily === 'suse' ? 'zypper ____ <package>' : 'dnf ____ <package>'],
      why: () => 'The package was not installed, so there was nothing to repair.',
      harm: (n, b) => `${b.distroName} does not use that package manager.`,
    },
    runaway: {
      title: 'Runaway process',
      hints: () => ['Ask a process to exit before you force it. It may hold unwritten data.',
        'ps aux or top shows the busiest PID. kill sends it a signal.',
        'kill -____ <pid> (the signal that asks, not the one that forces)'],
      why: () => 'SIGTERM lets a process write its data before it exits. SIGKILL cannot be caught.',
      harm: () => 'SIGKILL cannot be caught, so the unwritten data is lost.',
    },
    nice: {
      title: 'Process priority',
      hints: () => ['The job has to finish, but it does not have to come first.',
        'top shows a nice value (NI) for each process. renice changes it while the process runs.',
        'renice -n ____ -p <pid> (a higher number is a lower priority)'],
      why: () => 'A higher nice value gives other processes the CPU first, and the job still finishes.',
      harm: () => 'Any signal that ends the backup leaves the site without one tonight.',
    },
    zombie: {
      title: 'Zombie processes',
      hints: () => ['A zombie has already exited. It waits for its parent to collect its exit status.',
        'ps shows them with state Z. Look at their parent PID, and which service it belongs to.',
        'systemctl ____ <service>'],
      why: () => 'Signals do nothing to a zombie. When the parent exits, systemd adopts its zombies and clears them.',
      harm: () => 'SIGKILL gives the parent no chance to finish its work.',
    },
    'open-deleted': {
      title: 'Deleted but open file',
      hints: () => ['A deleted file keeps its disk space while a process still has it open.',
        'df and du disagree here. lsof +L1 lists files that are deleted but open, with their PID and descriptor.',
        'truncate -s ____ /proc/<pid>/fd/____, or restart the service'],
      why: () => 'The space is freed when the file is emptied, or when the process closes it.',
      harm: () => 'It destroys other logs. The deleted file that fills the disk is still open.',
    },
    inodes: {
      title: 'Out of inodes',
      hints: () => ['A filesystem can run out of files before it runs out of space.',
        'Compare df -h with df -i. du --inodes shows which directory holds the most files.',
        'find <directory> -type f -____'],
      why: () => 'Each file uses one inode, however small it is, so only removing files helps.',
      harm: () => 'It destroys the logs, and they use only a few inodes.',
    },
    'big-log': {
      title: 'Oversized log',
      hints: () => ['One file fills the disk, and a process is still writing to it.',
        'du -h shows where the space went. Emptying the file is safer than deleting it.',
        'truncate -s ____ <file>'],
      why: () => 'Emptying a log frees its space at once. If you delete an open log, the space stays in use until the process closes it.',
      harm: () => 'It destroys every other log too.',
    },
    group: {
      title: 'Supplementary groups',
      hints: (n, b) => ['Sudo rights come from membership of the admin group.',
        `id shows the current groups. On ${b.distroName}, the admin group is ${b.adminGroup}. usermod changes membership.${wheelNote(b)}`,
        'usermod -____ <group> <user>'],
      why: () => 'usermod -aG adds a group and keeps the others. Without -a, -G replaces the whole list. The user gets the new group at the next login.',
      harm: () => 'Without -a, usermod -G replaces every supplementary group.',
    },
    'no-user': {
      title: 'New user',
      hints: (n, b) => ['Check whether the account exists before you change it.',
        `getent passwd or id shows whether it exists. useradd creates one. The admin group here is ${b.adminGroup}.${wheelNote(b)}`,
        'useradd -m -____ <group> <user>'],
      why: () => 'useradd -m creates a home directory, and -G sets the supplementary groups at the same time.',
      harm: () => 'nobody runs untrusted services, so it must never have admin rights.',
    },
    locked: {
      title: 'Locked account',
      hints: (n, b) => ['There are two problems: the login, and the rights.',
        `passwd -S shows whether an account is locked. usermod can unlock it. The admin group here is ${b.adminGroup}.${wheelNote(b)}`,
        'usermod -____ <user>, then usermod -____ <group> <user>'],
      why: () => 'Unlocking restores the old password. Group membership is a separate setting.',
      harm: () => 'A blank password lets anyone log in to the account.',
    },
    'two-groups': {
      title: 'Several groups',
      hints: (n, b) => ['The user needs two more groups, and must keep the ones it has.',
        `id shows the current groups. usermod takes a comma-separated list. The admin group here is ${b.adminGroup}.${wheelNote(b)}`,
        'usermod -____ <group>,<group> <user>'],
      why: () => '-aG adds every group in the list and keeps the old ones.',
      harm: () => 'Without -a, usermod -G replaces every supplementary group.',
    },
    slow: {
      title: 'Clock is slow',
      hints: () => ['A certificate is only valid between two dates, so a wrong clock breaks it.',
        'curl shows the error, and timedatectl shows the clock and NTP state.',
        'timedatectl set-____ ____'],
      why: () => 'With NTP on, the clock is corrected now and stays correct after a reboot.',
      harm: () => 'curl -k accepts any certificate, and the clock is still wrong.',
    },
    fast: {
      title: 'Clock is fast',
      hints: (n, b) => ['"Expired" can mean the certificate is old, or that the clock is ahead.',
        `timedatectl shows the clock. NTP comes from ${timeUnit(b)} here: check its status to see why it is off.`,
        'systemctl ____ <service>, then systemctl enable ____ <service>'],
      why: () => 'A masked unit cannot start until it is unmasked. With NTP on, the clock is corrected and stays correct.',
      harm: () => 'curl -k accepts any certificate, and the clock is still wrong.',
    },
    timezone: {
      title: 'Time zone',
      hints: () => ['The clock is correct, but local time is not what the site expects.',
        'timedatectl shows both universal time and the time zone, and can change the zone.',
        'timedatectl set-____ <zone>'],
      why: () => 'cron uses local time, so the zone decides when jobs run. The clock itself was right.',
      harm: () => 'The clock is right. Changing it breaks TLS and logs, and the zone stays wrong.',
    },
    gateway: {
      title: 'Wrong gateway',
      hints: (n) => ['A gateway must be inside a subnet that the host is directly attached to.',
        `ip addr shows the address and prefix (/${n.prefix}). Work out the host range and compare the gateway in ip route. /etc/hosts lists the site router.`,
        'ip route ____ default via <router>'],
      why: () => 'The host can only hand packets to a router in its own subnet.',
      harm: (n) => `${n.badGw} is outside ${n.net}/${n.prefix}, so this host cannot reach it directly.`,
    },
    'no-route': {
      title: 'No default route',
      hints: (n) => ['Without a default route, a host can only talk to its own subnet.',
        `ip route shows the routing table. /etc/hosts lists the site router. The gateway must be inside /${n.prefix}.`,
        'ip route ____ default via <router>'],
      why: () => 'The default route tells the host where to send everything outside its subnet.',
      harm: (n) => `${n.badGw} is outside ${n.net}/${n.prefix}, so this host cannot reach it directly.`,
    },
    'link-down': {
      title: 'Interface is down',
      hints: () => ['Check the interface before the routes. There is more than one step.',
        'ip link shows the interface state. Its routes disappear when it goes down. /etc/hosts lists the site router.',
        'ip link set <interface> ____, then ip route ____ default via <router>'],
      why: () => 'Routes through an interface are removed when it goes down, so the default route has to be added again.',
      harm: () => 'It removes the address too, so the host has even less network configuration.',
    },
    suid: {
      title: 'Unexpected SUID file',
      hints: () => ['A SUID file runs with the rights of its owner, whoever starts it.',
        'find / -perm -4000 lists them. passwd, su and sudo need the bit. A local tool does not.',
        'chmod u____ <file>'],
      why: () => 'Only the unexpected file lost the bit. passwd, su and sudo still work.',
      harm: () => 'passwd, su and sudo need their SUID bit, so ordinary users could no longer use them.',
    },
    listener: {
      title: 'Unneeded network service',
      hints: () => ['Turn off services that nobody needs, both now and at boot.',
        'ss -tulnp shows the listening ports. systemctl turns the unit behind a port off.',
        'systemctl disable ____ <unit>'],
      why: () => 'A service that is stopped and disabled no longer listens, now or after a reboot.',
      harm: () => 'sshd is the encrypted way in. Without it, nobody can administer this host.',
    },
    shadow: {
      title: 'Readable password hashes',
      hints: () => ['Password hashes are kept apart from the public account list for a reason.',
        'ls -l shows the mode of /etc/shadow. Others should have no access. chmod changes it.',
        'chmod o____ /etc/shadow'],
      why: () => 'Others have no access to /etc/shadow, so the hashes cannot be copied and cracked offline.',
      harm: () => 'A recursive mode removes the execute bit from directories, and ordinary programs can no longer read /etc.',
    },
  };

  function lessonOf(b) {
    const inc = META.incidentOf(b);
    if (!inc) return null;
    const n = META.namesOf(b);
    const l = LESSONS[inc.id];
    return { title: l.title, topic: inc.topic, hints: l.hints(n, b), answer: META.fixCommand(b), why: l.why(n, b), harm: l.harm(n, b) };
  }

  const lessonById = (rule, id) => LESSONS[id] && { title: LESSONS[id].title, topic: META.INCIDENTS[rule].find((x) => x.id === id).topic, why: LESSONS[id].why() };

  window.RackHost = {
    hostOf, isFixed, lessonOf, lessonById, diskUsed, inodesUsed, startService, worker,
    timeUnit, sshUnit, helperPath, binPath, canStart, DISK_SIZE, INODES, EPOCH, GB,
  };
})();
