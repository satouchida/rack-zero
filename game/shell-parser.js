// LPIC-1 Shell Parser, Distro-Aware Virtual Filesystem/Output & Tab Completer
(() => {
  const COMMAND_WORDS = [
    'cat', 'hostnamectl', 'lsb_release', 'uname', 'ssh', 'clear', 'help', 'man', 'tutorial', 'learn',
    'ps', 'pgrep', 'kill', 'systemctl', 'journalctl', 'mount',
    'apt', 'apt-get', 'dpkg', 'dnf', 'yum', 'rpm', 'zypper',
    'df', 'du', 'lsof', 'ls', 'stat', 'chmod', 'chown', 'truncate', 'rm',
    'usermod', 'id', 'timedatectl', 'chronyc',
    'ip', 'getent', 'dig', 'ss', 'ufw', 'firewall-cmd', 'find',
    'tee', 'sudo', 'curl', 'wait', 'sleep'
  ];

  const PATH_WORDS = [
    '/etc/os-release', '/etc/fstab', '/etc/nsswitch.conf', '/etc/hosts',
    '/etc/cron.d/db-maint', '/var/log/auth.log', '/var/log/syslog',
    '/var/log/secure', '/var/log/messages', '/var/log/app.log',
    '/srv/team', '/tmp/spool', '/usr/local/bin/diag-helper',
    '/proc/1842/fd/4', '/etc/ssh/sshd_config'
  ];

  function promptFor(blade) {
    if (!blade) return 'root@rack-zero:~# ';
    if (blade.promptStyle === 'rhel') return `[root@${blade.id} ~]# `;
    if (blade.promptStyle === 'suse') return `${blade.id}:~ # `;
    return `root@${blade.id}:~# `;
  }

  function completeLine(input, state) {
    const trimmed = input.trimStart();
    if (!trimmed) return { text: 'cat /etc/os-release', options: ['cat /etc/os-release', 'hostnamectl', 'ps aux', 'df -i'] };
    const parts = trimmed.split(/\s+/);
    const last = parts[parts.length - 1];
    const prefix = input.slice(0, input.length - last.length);
    const blades = (state?.blades || []).map((b) => b.id);
    const pool = parts.length === 1
      ? COMMAND_WORDS
      : parts[0] === 'ssh'
        ? blades
        : [...PATH_WORDS, 'legacy-sync.service', 'app-worker', 'opsbot', '8443/tcp', '10.20.4.1', '1842', '1840'];
    const matches = pool.filter((cand) => cand.startsWith(last));
    if (matches.length === 1) return { text: `${prefix}${matches[0]} `, options: matches };
    if (matches.length > 1) {
      let common = matches[0];
      for (const m of matches.slice(1)) {
        while (!m.startsWith(common)) common = common.slice(0, -1);
      }
      return { text: `${prefix}${common || last}`, options: matches.slice(0, 6) };
    }
    return { text: input, options: [] };
  }

  function manText(topic) {
    const map = {
      kill: 'KILL(1): kill -HUP <pid> (1, reload) | kill -TERM <pid> (15, graceful flush) | kill -9 <pid> (SIGKILL, cannot be caught; does not reap Z zombies — signal PPID).',
      systemctl: 'SYSTEMCTL(1): mask <unit> links to /dev/null blocking socket/dependency respawns; disable only removes [Install] symlinks. journalctl -p err reads systemd logs.',
      df: 'DF(1): df -h shows block space; df -i shows inode exhaustion. Open deleted logs need truncate -s 0 or : > on /proc/<pid>/fd/<n> (see lsof +L1).',
      chmod: 'CHMOD(1): 2770 sets SGID on shared dirs; 1777 sets sticky bit on /tmp; 0600 locks private keys; u-s strips SUID root.',
      usermod: 'USERMOD(8): Always use -aG (--append) when adding supplementary groups: sudo on Debian/Ubuntu, wheel on Rocky/Fedora/openSUSE.',
      ip: 'IP-ROUTE(8): Default gateway must lie within interface CIDR subnet (e.g. 10.20.4.0/26 -> .1-.62). getent hosts tests NSS order in /etc/nsswitch.conf.',
      ss: 'SS(8): ss -tulnp inspects listening TCP/UDP sockets & PIDs. Avoid binding cluster services solely to 127.0.0.1.',
      apt: 'APT(8) / DPKG(1) [Debian/Ubuntu]: dpkg -S <path> locates package owner; apt install --reinstall <pkg> repairs.',
      dnf: 'DNF(8) / RPM(8) [Rocky/Fedora]: rpm -qf <path> / rpm -V <pkg>; dnf reinstall <pkg> repairs.',
      zypper: 'ZYPPER(8) [openSUSE]: zypper se / zypper in -f <pkg> repairs.',
    };
    return map[topic] || 'LPIC-1 Shell Reference: Try `cat /etc/os-release`, `hostnamectl`, `ps aux`, `df -i`, `lsof +L1`, `ls -la`, `systemctl status`, `ip route`, `ss -tulnp`, `timedatectl`, `find / -perm -4000`, or `wait`.';
  }

  function osReleaseOutput(b) {
    if (b.distroId === 'ubuntu-24.04') {
      return `NAME="Ubuntu"\nVERSION="24.04.1 LTS (Noble Numbat)"\nID=ubuntu\nID_LIKE=debian`;
    }
    if (b.distroId === 'debian-12') {
      return `PRETTY_NAME="Debian GNU/Linux 12 (bookworm)"\nID=debian\nVERSION_ID="12"`;
    }
    if (b.distroId === 'rocky-9') {
      return `NAME="Rocky Linux"\nVERSION="9.4 (Blue Onyx)"\nID="rocky"\nID_LIKE="rhel centos fedora"`;
    }
    if (b.distroId === 'fedora-41') {
      return `NAME="Fedora Linux"\nVERSION="41 (Server Edition)"\nID=fedora`;
    }
    return `NAME="openSUSE Leap"\nVERSION="15.6"\nID="opensuse-leap"\nID_LIKE="suse opensuse"`;
  }

  function diagnosticOutput(raw, b) {
    const cmd = raw.trim();
    const low = cmd.toLowerCase();
    const fault = b.fault;

    if (low.includes('--help') || low === 'help') {
      return { exitCode: 0, probe: false, out: `${manText(low.split(/\s+/)[0])}\nShortcuts: Tab=complete, Up/Down=history, ssh <blade>=switch host, tutorial=walkthrough, learn=study mode, wait=1 tick.` };
    }
    if (low.startsWith('man ')) {
      return { exitCode: 0, probe: false, out: manText(low.slice(4).trim()) };
    }
    if (low === 'cat /etc/os-release' || low === 'lsb_release -a') {
      return { exitCode: 0, probe: true, out: osReleaseOutput(b) };
    }
    if (low === 'hostnamectl' || low === 'uname -a' || low === 'uname -r') {
      return {
        exitCode: 0,
        probe: true,
        out: `   Static hostname: ${b.id}\n  Operating System: ${b.distroName}\n            Kernel: Linux 6.8.0-rackzero\n      Architecture: x86-64`,
      };
    }
    if (low.startsWith('ps ') || low === 'ps' || low.startsWith('pgrep')) {
      const z = fault === 'K3'
        ? `root      1840  0.1  0.4  app-supervisor\nappuser   1842  84.2  4.1  app-worker --wal-dirty  [STAT: Rl]\nappuser   1845  0.0  0.0  [worker-child] <defunct>  [STAT: Z, PPID: 1840]`
        : `root      1840  0.1  0.4  systemd-journald\nappuser   1842  1.2  1.4  ${b.role.toLowerCase().replace(/\s+/g, '-')}-daemon [STAT: Ss]`;
      return { exitCode: 0, probe: true, out: `USER       PID %CPU %MEM  COMMAND\n${z}` };
    }
    if (low.startsWith('df')) {
      const inodes = low.includes('-i');
      if (inodes) {
        return {
          exitCode: 0,
          probe: true,
          out: fault === 'K4'
            ? `Filesystem     Inodes  IUsed  IFree IUse% Mounted on\n/dev/vda1      524288 524288      0  100% /var/spool`
            : `Filesystem     Inodes  IUsed  IFree IUse% Mounted on\n/dev/vda1      524288  24110 500178    5% /`,
        };
      }
      return {
        exitCode: 0,
        probe: true,
        out: fault === 'K4'
          ? `Filesystem      Size  Used Avail Use% Mounted on\n/dev/vda1        40G   39G  100M  99% /var/log (unlinked open FD?)`
          : `Filesystem      Size  Used Avail Use% Mounted on\n/dev/vda1        40G   11G   29G  28% /`,
      };
    }
    if (low.startsWith('lsof')) {
      return {
        exitCode: 0,
        probe: true,
        out: fault === 'K4'
          ? `COMMAND    PID   USER   FD   TYPE DEVICE    SIZE/OFF NLINK NAME\nworker    1842 appuser  4w   REG  252,1 38410240000     0 /var/log/app.log (deleted)`
          : `(no open unlinked files matching +L1)`,
      };
    }
    if (low.startsWith('ls') || low.startsWith('stat')) {
      if (fault === 'K4') {
        return { exitCode: 0, probe: true, out: `drwxrwxrwx 2 root ops 4096 /srv/team (0777 WORLD-WRITABLE!)` };
      }
      if (fault === 'K8') {
        return { exitCode: 0, probe: true, out: `-rwsr-xr-x 1 root root 48120 /usr/local/bin/diag-helper (ROGUE SUID!)` };
      }
      return { exitCode: 0, probe: true, out: `drwxr-s--- 2 root ops 4096 /srv/team (2770)\ndrwxrwxrwt 4 root root 4096 /tmp (1777)` };
    }
    if (low.startsWith('find ') && low.includes('4000')) {
      return {
        exitCode: 0,
        probe: true,
        out: fault === 'K8'
          ? `/usr/bin/passwd\n/usr/local/bin/diag-helper   <-- unauthorized SUID root (4755)`
          : `/usr/bin/passwd\n/usr/bin/sudo`,
      };
    }
    if (low.startsWith('systemctl status') || (low.includes('/etc/fstab') && !low.includes('nofail'))) {
      if (fault === 'K1') {
        return {
          exitCode: 0,
          probe: true,
          out: `● legacy-sync.service - Legacy Sync [status: active/respawning via legacy-sync.socket]\n/etc/fstab: /dev/sdb1 /mnt/cold-archive ext4 defaults 0 2  (missing nofail!)`,
        };
      }
      return { exitCode: 0, probe: true, out: `● ${b.id}-core.service - active (running); /etc/fstab mounts OK.` };
    }
    if (low.includes('/var/log/auth.log')) {
      if (b.distroFamily !== 'deb') {
        return { exitCode: 1, probe: false, out: `cat: /var/log/auth.log: No such file or directory (Hint: check /etc/os-release; RHEL/Fedora/SUSE use ${b.authLog} or journalctl)` };
      }
      return {
        exitCode: 0,
        probe: true,
        out: fault === 'K6'
          ? `Dec 16 04:12:01 ${b.id} sshd: TLS cert not yet valid! System clock +4h skewed; NTP inactive.`
          : `Dec 16 00:12:01 ${b.id} systemd: auth OK.`,
      };
    }
    if (low.includes('/var/log/secure') || low.includes('/var/log/messages')) {
      if (b.distroFamily === 'deb') {
        return { exitCode: 1, probe: false, out: `cat: ${low.includes('secure') ? '/var/log/secure' : '/var/log/messages'}: No such file or directory (Debian/Ubuntu use /var/log/auth.log & /var/log/syslog)` };
      }
      return {
        exitCode: 0,
        probe: true,
        out: fault === 'K6'
          ? `Dec 16 04:12:01 ${b.id} sshd: TLS cert not yet valid! System clock +4h skewed; NTP inactive.`
          : `Dec 16 00:12:01 ${b.id} systemd: auth OK.`,
      };
    }
    if (low.startsWith('journalctl') || low.includes('/var/log/syslog')) {
      return {
        exitCode: 0,
        probe: true,
        out: fault
          ? `[ERR] ${b.id}: active fault [${fault}] detected; run targeted diagnostic (ps/df/lsof/systemctl/ip/ss/timedatectl).`
          : `[OK] ${b.id}: journal clean.`,
      };
    }
    if ((low.startsWith('timedatectl') && !low.includes('set-ntp') && !low.includes('set-time'))
        || (low.startsWith('chronyc') && !low.includes('makestep') && !low.includes('burst'))) {
      return {
        exitCode: 0,
        probe: true,
        out: fault === 'K6'
          ? `System clock synchronized: no\nNTP service: inactive (skew +04:01:12 causing TLS rejections)`
          : `System clock synchronized: yes\nNTP service: active`,
      };
    }
    if (low.startsWith('id ') || low.includes('/etc/cron.d')) {
      return {
        exitCode: 0,
        probe: true,
        out: fault === 'K5'
          ? `uid=1004(opsbot) gid=1004(opsbot) groups=1004(opsbot)  [missing ${b.adminGroup}!]\n/etc/cron.d/db-maint: */5 * * * * /usr/local/bin/rotate.sh  [missing USER column!]`
          : `uid=1004(opsbot) gid=1004(opsbot) groups=1004(opsbot),${b.adminGroup}`,
      };
    }
    const isRouteMutation = low.includes('ip route') && /\b(replace|add|del|change)\b/.test(low);
    const isHostsFix = low.includes('/etc/hosts') && low.includes('10.20.4.12');
    if ((!isRouteMutation && low.startsWith('ip ')) || low.includes('/etc/nsswitch')
        || (!isHostsFix && low.includes('/etc/hosts')) || low.startsWith('getent') || low.startsWith('dig')) {
      if (low.startsWith('dig')) {
        return { exitCode: 0, probe: true, out: `;; ANSWER SECTION:\ndb-internal.rack. 60 IN A 10.20.4.12\n(Note: dig queries DNS directly, bypassing /etc/hosts & nsswitch.conf)` };
      }
      return {
        exitCode: 0,
        probe: true,
        out: fault === 'K7'
          ? `eth0: ${b.ip} (usable hosts .1-.62)\ndefault via 10.20.4.65 dev eth0  [OUTSIDE /26 SUBNET!]\n/etc/nsswitch.conf: hosts: files dns  |  getent hosts db-internal -> 127.0.0.99 (stale /etc/hosts)`
          : `eth0: ${b.ip}\ndefault via 10.20.4.1 dev eth0\ngetent hosts db-internal -> 10.20.4.12`,
      };
    }
    if (low.startsWith('ss ') || low === 'ss' || low.startsWith('ufw status') || low.startsWith('firewall-cmd --list')) {
      return {
        exitCode: 0,
        probe: true,
        out: fault === 'K8'
          ? `LISTEN 0 128 127.0.0.1:8443 *:* users:(("vault-api",pid=1842))  [Loopback-only!]\nFirewall (${b.firewall}): port 8443/tcp BLOCKED`
          : `LISTEN 0 128 10.20.4.10:8443 *:* users:(("vault-api",pid=1842))\nFirewall (${b.firewall}): 8443/tcp ALLOW`,
      };
    }
    if (/^dpkg\s+-[slSL]\b/.test(cmd) || /^rpm\s+-[qV]\w*\b/.test(cmd) || low.startsWith('apt-cache') || low.startsWith('zypper se') || low.startsWith('zypper lr')) {
      if ((low.startsWith('dpkg') || low.startsWith('apt-cache')) && b.distroFamily !== 'deb') {
        return { exitCode: 127, probe: false, out: `bash: ${low.split(/\s+/)[0]}: command not found (host runs ${b.distroName}; use ${b.pkgTool})` };
      }
      if (low.startsWith('rpm') && b.distroFamily === 'deb') {
        return { exitCode: 127, probe: false, out: `bash: rpm: command not found (host runs ${b.distroName}; use ${b.pkgTool})` };
      }
      if (low.startsWith('zypper') && b.distroFamily !== 'suse') {
        return { exitCode: 127, probe: false, out: `bash: zypper: command not found (host runs ${b.distroName}; use ${b.pkgTool})` };
      }
      return {
        exitCode: 0,
        probe: true,
        out: fault === 'K2'
          ? `app-worker: /usr/sbin/app-worker [CHECKSUM MISMATCH / CORRUPTED BINARY]`
          : `app-worker: all packaged files verified OK.`,
      };
    }
    return null;
  }

  function parseCommand(raw, state) {
    const trimmed = raw.trim();
    if (!trimmed) return { kind: 'noop' };
    const low = trimmed.toLowerCase();
    const b = state.blades[state.selectedBlade];

    if (low === 'clear') return { kind: 'clear' };
    if (low === 'tutorial' || low === 'guide') {
      return { kind: 'tutorial', exitCode: 0, out: 'Interactive LPIC-1 tutorial opened.' };
    }
    if (low === 'learn' || low === 'learn on' || low === 'learn off' || low === 'learning') {
      const mode = low === 'learn on' ? 'on' : low === 'learn off' ? 'off' : 'toggle';
      return { kind: 'learn', mode, exitCode: 0, out: mode === 'off' ? 'Learning Mode turned off.' : 'Learning Mode updated.' };
    }
    if (low === 'wait' || low === 'sleep 1' || low === 'monitor') {
      return { kind: 'action', actionId: 'wait', text: 'Monitoring 1 tick...' };
    }

    // SSH blade switching
    const sshMatch = low.match(/^ssh\s+(?:root@)?(gw-01|app-02|db-03|vault-04|[1-4])$/);
    if (sshMatch) {
      const targetName = sshMatch[1];
      const idx = /^[1-4]$/.test(targetName)
        ? Number(targetName) - 1
        : state.blades.findIndex((bl) => bl.id === targetName);
      if (idx >= 0 && idx !== state.selectedBlade) {
        return { kind: 'action', actionId: `ssh-${idx}`, text: `Connected to ${state.blades[idx].id}.` };
      }
      return { kind: 'info', out: `Already connected to ${b.id}.`, exitCode: 0 };
    }

    // Check 0-tick read-only diagnostics first
    const diag = diagnosticOutput(trimmed, b);
    if (diag) {
      return { kind: 'diag', ...diag };
    }

    // State-changing LPIC-1 commands -> map directly to canonical Game API actions
    const fault = b.fault;

    // K1: systemd mask vs disable & fstab nofail
    if (low.includes('systemctl mask') || (low.includes('nofail') && (low.includes('fstab') || low.includes('mount')))) {
      if (fault === 'K1') return { kind: 'action', actionId: 'act-k1-mask-nofail', text: 'Masked unit -> /dev/null and remounted fstab with nofail.' };
      return { kind: 'error', exitCode: 1, out: `${b.id}: No masked/mount stall active here.` };
    }
    if (low.includes('systemctl disable')) {
      if (fault === 'K1') return { kind: 'action', actionId: 'act-k1-disable-force', text: 'Warning: disable only removed [Install] symlink — unit respawned via socket!' };
      return { kind: 'info', exitCode: 0, out: `Removed [Install] symlink.` };
    }

    // K2: Distro package repair
    if (low.startsWith('apt ') || low.startsWith('apt-get ') || low.startsWith('dpkg ')) {
      if (fault === 'K2') return { kind: 'action', actionId: 'act-pkg-deb', text: 'Executed Debian/Ubuntu apt/dpkg package repair.' };
      if (b.distroFamily !== 'deb') return { kind: 'error', exitCode: 127, out: `bash: apt: command not found on ${b.distroName}` };
      return { kind: 'info', exitCode: 0, out: 'app-worker is already the newest version.' };
    }
    if (low.startsWith('dnf ') || low.startsWith('yum ')) {
      if (fault === 'K2') return { kind: 'action', actionId: 'act-pkg-rhel', text: 'Executed RHEL/Fedora dnf package reinstall.' };
      if (b.distroFamily !== 'rhel') return { kind: 'error', exitCode: 127, out: `bash: dnf: command not found on ${b.distroName}` };
      return { kind: 'info', exitCode: 0, out: 'Package app-worker already verified.' };
    }
    if (low.startsWith('zypper ')) {
      if (fault === 'K2') return { kind: 'action', actionId: 'act-pkg-suse', text: 'Executed openSUSE zypper package force-reinstall.' };
      if (b.distroFamily !== 'suse') return { kind: 'error', exitCode: 127, out: `bash: zypper: command not found on ${b.distroName}` };
      return { kind: 'info', exitCode: 0, out: 'Nothing to do.' };
    }

    // K3: Signals, Zombies & Stream Redirection
    if (low.includes('2>&1 >') || (low.includes('sudo echo') && low.includes('>') && !low.includes('tee')) || /kill\s+(-9|-s\s+sigkill|-kill)/.test(low)) {
      if (fault === 'K3') return { kind: 'action', actionId: 'act-k3-sigkill-badpipe', text: 'Misconception! SIGKILL / bad redirection corrupted WAL or leaked stderr!' };
      return { kind: 'error', exitCode: 1, out: 'Operation failed or caused unsafe termination.' };
    }
    if (/kill\s+(-15|-term|-s\s+sigterm|-hup|-1|-s\s+sighup)/.test(low) || low.includes('2>&1') && !low.includes('2>&1 >') || low.includes('sudo tee')) {
      if (fault === 'K3') return { kind: 'action', actionId: 'act-k3-graceful-stream', text: 'Graceful signal flushed WAL / reaped PPID & captured stdout+stderr cleanly.' };
      return { kind: 'info', exitCode: 0, out: 'Signal / stream command completed.' };
    }

    // K4: Inodes, open FD truncation & POSIX permissions
    if (low.includes('chmod 777') || low.includes('chmod 0777') || (low.startsWith('rm ') && fault === 'K4')) {
      if (fault === 'K4') return { kind: 'action', actionId: 'act-k4-rm-777', text: 'Misconception! rm kept unlinked FD blocks pinned / chmod 0777 exposed files!' };
      return { kind: 'error', exitCode: 1, out: 'Unsafe chmod 0777 rejected by policy.' };
    }
    if (low.startsWith('truncate') || low.startsWith(': >') || low.startsWith(':>') || /chmod\s+(2770|1777|0?600|g\+s)/.test(low)) {
      if (fault === 'K4') return { kind: 'action', actionId: 'act-k4-fd-sgid', text: 'Truncated open FD and enforced SGID/sticky/private permissions.' };
      if (fault === 'K8' && low.includes('u-s')) return { kind: 'action', actionId: b.distroFamily === 'deb' ? 'act-k8-harden-deb' : 'act-k8-harden-rpm', text: 'Removed SUID bit.' };
      return { kind: 'info', exitCode: 0, out: 'Permissions / truncation updated.' };
    }

    // K5: usermod & /etc/cron.d
    if (low.includes('usermod')) {
      const hasAppend = /-a\b|-aG\b|-Ga\b|--append/.test(trimmed);
      if (!hasAppend) {
        if (fault === 'K5') return { kind: 'action', actionId: 'act-k5-wipe-groups', text: 'Misconception! usermod -G without -a wiped existing groups!' };
        return { kind: 'error', exitCode: 1, out: 'Warning: omitted -a flag.' };
      }
      if (low.includes('sudo')) {
        if (fault === 'K5') return { kind: 'action', actionId: 'act-k5-deb-sudo', text: 'Appended opsbot to sudo group and fixed 6-field /etc/cron.d.' };
        return { kind: 'error', exitCode: 6, out: `usermod: group 'sudo' does not exist on ${b.distroName}` };
      }
      if (low.includes('wheel')) {
        if (fault === 'K5') return { kind: 'action', actionId: 'act-k5-rpm-wheel', text: 'Appended opsbot to wheel group and fixed 6-field /etc/cron.d.' };
        return { kind: 'error', exitCode: 6, out: `usermod: group 'wheel' does not exist on ${b.distroName}` };
      }
    }

    // K6: NTP & TLS
    if (low.includes('timedatectl set-ntp true') || low.startsWith('chronyc')) {
      if (fault === 'K6') return { kind: 'action', actionId: 'act-k6-ntp-sync', text: 'Enabled NTP synchronization and synced TLS clock.' };
      return { kind: 'info', exitCode: 0, out: 'NTP active.' };
    }
    if (low.includes('curl -k') || low.includes('--insecure')) {
      if (fault === 'K6') return { kind: 'action', actionId: 'act-k6-wronglog-notls', text: 'Misconception! Disabling TLS verification compromised cluster security!' };
      return { kind: 'error', exitCode: 1, out: 'TLS bypass blocked.' };
    }

    // K7: IPv4 CIDR gateway & NSS
    if (low.includes('ip route') && low.includes('10.20.4.65')) {
      if (fault === 'K7') return { kind: 'action', actionId: 'act-k7-outofsubnet', text: 'Misconception! 10.20.4.65 is outside 10.20.4.0/26 (.1-.62)!' };
      return { kind: 'error', exitCode: 2, out: 'RTNETLINK answers: Network is unreachable' };
    }
    if ((low.includes('ip route') && /10\.20\.4\.([1-9]|[1-5][0-9]|6[0-2])\b/.test(low)) || (low.includes('/etc/hosts') && low.includes('10.20.4.12'))) {
      if (fault === 'K7') return { kind: 'action', actionId: 'act-k7-cidr-nss', text: 'Replaced default gateway inside /26 subnet and cleaned /etc/hosts.' };
      return { kind: 'info', exitCode: 0, out: 'Route / hosts updated.' };
    }

    // K8: Socket bind, firewall & SUID
    if (low.includes('ufw disable') || low.includes('systemctl stop firewalld')) {
      if (fault === 'K8') return { kind: 'action', actionId: 'act-k8-disable-fw', text: 'Misconception! Disabling host firewall exposed internal ports!' };
      return { kind: 'error', exitCode: 1, out: 'Firewall shutdown rejected.' };
    }
    if (low.includes('ufw allow')) {
      if (fault === 'K8') return { kind: 'action', actionId: 'act-k8-harden-deb', text: 'Opened 8443/tcp via ufw, bound cluster NIC, stripped rogue SUID.' };
      return { kind: 'error', exitCode: 127, out: `bash: ufw: command not found on ${b.distroName}` };
    }
    if (low.includes('firewall-cmd') || (low.includes('chmod') && low.includes('u-s'))) {
      if (fault === 'K8') {
        const id = b.distroFamily === 'deb' && low.includes('u-s') ? 'act-k8-harden-deb' : 'act-k8-harden-rpm';
        return { kind: 'action', actionId: id, text: 'Hardened socket bind, firewall port, and stripped rogue SUID bit.' };
      }
      return { kind: 'info', exitCode: 0, out: 'Security policy updated.' };
    }

    return { kind: 'error', exitCode: 127, out: `bash: ${trimmed.split(/\s+/)[0]}: command not recognized in lab shell (type 'help' or 'man <cmd>').` };
  }

  window.RackShell = { promptFor, completeLine, parseCommand };
})();
