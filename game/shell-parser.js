// LPIC-1 Shell Parser, Distro-Aware Virtual Filesystem/Output & Tab Completer
(() => {
  const COMMAND_WORDS = [
    'cat', 'hostnamectl', 'lsb_release', 'uname', 'ssh', 'clear', 'help', 'man', 'tutorial', 'learn',
    'ps', 'pgrep', 'kill', 'pkill', 'killall', 'systemctl', 'journalctl', 'grep',
    'apt', 'apt-get', 'dpkg', 'dnf', 'yum', 'rpm', 'zypper',
    'df', 'du', 'lsof', 'ls', 'stat', 'chmod', 'truncate', 'rm',
    'usermod', 'gpasswd', 'id', 'groups', 'timedatectl', 'chronyc',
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
    if (!trimmed) return { text: 'cat /etc/os-release', options: ['cat /etc/os-release', 'hostnamectl', 'ps aux', 'df -h'] };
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

  const MAN = {
    kill: 'KILL(1): kill <pid> sends SIGTERM (15), which lets the process clean up. -HUP (1) often means reload. -KILL (9) cannot be caught, so nothing is flushed. A zombie (STAT Z) has already exited: signals do nothing to it, and only its parent can reap it, so act on the parent (PPID). pkill and killall match by name.',
    systemctl: 'SYSTEMCTL(1): mask <unit> links it to /dev/null so nothing can start it, but it does not stop a unit that is already running (add --now). disable only removes [Install] symlinks, so a socket or another unit can still start it. status shows TriggeredBy=.',
    journalctl: 'JOURNALCTL(1): -u <unit> filters by unit, -p err by priority, -b this boot, -f follows. Works with or without rsyslog.',
    df: 'DF(1): df -h shows block space; df -i shows inodes. They run out separately: truncating a file frees blocks, only deleting files frees inodes.',
    truncate: 'TRUNCATE(1): truncate -s 0 <file> empties a file in place. A deleted file that a process still holds open can be reached at /proc/<pid>/fd/<n>.',
    lsof: 'LSOF(8): lists open files. lsof +L1 lists open files with no name left (deleted), whose blocks stay allocated until the descriptor closes.',
    chmod: 'CHMOD(1): 4000 is SUID, 2000 is SGID, 1000 is the sticky bit. u-s removes SUID. 2770 suits a shared group directory; 1777 suits /tmp.',
    find: 'FIND(1): find / -perm -4000 lists files with the SUID bit set. -exec runs a command on every match, so check the list first.',
    usermod: 'USERMOD(8): -aG <group> <user> adds a supplementary group. -G without -a replaces the whole list. gpasswd -a <user> <group> also adds.',
    timedatectl: 'TIMEDATECTL(1): with no arguments shows clock and NTP status. set-ntp true turns on time synchronisation.',
    ip: 'IP-ROUTE(8): the next hop must be inside a directly attached subnet: 10.20.4.0/26 has hosts .1 to .62. ip route replace default via <gateway> changes the default route.',
    ss: 'SS(8): ss -tulnp lists listening TCP and UDP sockets, their addresses and owning processes.',
    apt: 'APT(8), DPKG(1) [Debian/Ubuntu]: dpkg -S <path> finds the owning package, dpkg -V <pkg> verifies its files, apt install --reinstall <pkg> restores them.',
    dnf: 'DNF(8), RPM(8) [Rocky/Fedora]: rpm -qf <path> finds the owning package, rpm -V <pkg> verifies its files, dnf reinstall <pkg> restores them.',
    zypper: 'ZYPPER(8) [openSUSE]: zypper se <pkg> searches, rpm -V <pkg> verifies, zypper in -f <pkg> reinstalls.',
  };
  Object.assign(MAN, { dpkg: MAN.apt, 'apt-get': MAN.apt, rpm: MAN.dnf, yum: MAN.dnf, pkill: MAN.kill, killall: MAN.kill, gpasswd: MAN.usermod });

  const HELP = 'Lab shell. Look around for 0 ticks: `cat /etc/os-release`, `systemctl status`, `ps aux`, `df -h`, `lsof +L1`, `id opsbot`, `timedatectl`, `ip route`, `ss -tulnp`, `find / -perm -4000`. `man <cmd>` explains a command.\nTab completes, Up/Down recalls history, `ssh <blade>` switches host, `tutorial`, `learn`, and `wait` passes 1 tick.';

  // Real commands the lab does not simulate. Saying so matters: "not found" would tell a learner they are wrong.
  const REAL_COMMANDS = new Set(('alias apropos at atq atrm awk base64 basename bash batch bg blkid bzip2 cd chage chattr chfn chgrp chown chsh cmp comm cp cpio crontab cut '
    + 'dd debugfs declare depmod diff dirname dmesg dumpe2fs e2fsck env evolution expand export expr fdisk fg file fmt free fsck fuser gdisk gpg grub-install grub-mkconfig '
    + 'grub2-install grub2-mkconfig groupadd groupdel groupmod gunzip gzip halt head history host hostname hwclock iconv ifconfig ifdown ifup init insmod install ionice iptables '
    + 'jobs join last lastb ldconfig ldd less ln locale localectl locate logger logrotate lp lpq lpr lprm lsattr lsblk lscpu lsmod lspci lsusb mail mailq md5sum mkdir mkfs mkfs.ext4 '
    + 'mkfs.xfs mkswap modinfo modprobe more mount mv nano nc netcat netstat newaliases newgrp nice nl nmap nmcli nohup nslookup ntpd ntpq od parted passwd paste ping ping6 poweroff '
    + 'pr printenv ps pstree pwd quota read reboot renice resolvectl rmdir rmmod route runlevel screen sed seq service set sha256sum sha512sum shutdown sort split ssh-add ssh-agent '
    + 'ssh-copy-id ssh-keygen strace su swapoff swapon systemd-analyze systemd-cat systemd-run tail tar telinit test tmux top touch tr tracepath traceroute tune2fs type tzselect '
    + 'udevadm ulimit umask umount unexpand uniq unset unxz unzip update-grub update-rc.d updatedb uptime useradd userdel vi vim visudo vmstat w wall watch wc wget whatis whereis '
    + 'which who whoami xargs xfs_repair xz zcat zip').split(' '));

  const WORKER_PID = '1842';
  const PARENT_PID = '1840';
  const OPEN_LOG = '/proc/1842/fd/4';
  const SUID_HELPER = '/usr/local/bin/diag-helper';
  const GATEWAY = '10.20.4.1';
  const UNITS = ['legacy-sync.service', 'legacy-sync.socket', 'app-worker.service', 'sshd.service', 'ssh.service', 'cron.service', 'crond.service',
    'firewalld.service', 'ufw.service', 'systemd-journald.service', 'systemd-timesyncd.service', 'chronyd.service', 'chrony.service'];
  const SYSTEM_FILES = new Set(['/etc/passwd', '/etc/shadow', '/etc/group', '/etc/gshadow', '/etc/sudoers', '/etc/fstab', '/etc/hosts', '/etc/nsswitch.conf',
    '/etc/resolv.conf', '/etc/os-release', '/etc/ssh/sshd_config', '/etc/crontab']);

  // The fix and the damaging action each fault exposes to the rules.
  const FIX = { K1: 'act-k1-mask-nofail', K3: 'act-k3-graceful-stream', K4: 'act-k4-fd-sgid', K6: 'act-k6-ntp-sync', K7: 'act-k7-cidr-nss', K8: 'act-k8-strip-suid' };
  const PKG_FIX = { deb: 'act-pkg-deb', rhel: 'act-pkg-rhel', suse: 'act-pkg-suse' };
  const DAMAGE = {
    K1: 'act-k1-disable-force', K3: 'act-k3-sigkill-badpipe', K4: 'act-k4-rm-777', K5: 'act-k5-wipe-groups',
    K6: 'act-k6-wronglog-notls', K7: 'act-k7-outofsubnet', K8: 'act-k8-strip-all',
  };

  const diag = (out) => ({ kind: 'diag', exitCode: 0, probe: true, out });
  const info = (out) => ({ kind: 'info', exitCode: 0, out });
  const fail = (out, exitCode = 1) => ({ kind: 'error', exitCode, out });
  const unsupported = (out) => ({ kind: 'unsupported', exitCode: 0, out });
  const fix = (actionId, text) => ({ kind: 'action', actionId, text });
  const mistake = (actionId, text, reason = text) => ({ kind: 'action', actionId, text, reason, bad: true });

  // A command that would break the host. It costs points while a fault is open, and is refused otherwise.
  function damage(b, effect) {
    const actionId = b.fault === 'K2' ? (b.distroFamily === 'deb' ? PKG_FIX.rhel : PKG_FIX.deb) : DAMAGE[b.fault];
    if (actionId) return mistake(actionId, effect);
    return fail(`[LAB GUARD] Not run. ${effect}`);
  }

  // ---- Shell syntax ---------------------------------------------------------

  // Splits a line into pipelines joined by && || ;. Each pipeline is a list of { argv, redirs }.
  function parseLine(line) {
    const tokens = [];
    let word = null;
    const push = () => { if (word !== null) tokens.push({ word }); word = null; };
    for (let i = 0; i < line.length; i++) {
      const c = line[i];
      if (c === '\\') {
        if (i + 1 >= line.length) return { error: 'unexpected end of line after \\' };
        word = (word ?? '') + line[++i];
      } else if (c === "'" || c === '"') {
        const close = line.indexOf(c, i + 1);
        if (close < 0) return { error: `unexpected end of line while looking for matching \`${c}'` };
        word = (word ?? '') + line.slice(i + 1, close);
        i = close;
      } else if (c === '$' && line[i + 1] === '(' || c === '`') {
        return { unsupported: 'Command substitution is not simulated in this lab.' };
      } else if (/\s/.test(c)) {
        push();
      } else if (c === '#' && word === null) {
        break;
      } else if (/[|&;<>]/.test(c)) {
        const rest = line.slice(i);
        const redir = rest.match(/^(&>>|&>|>&|>>|>\||>|<)(\d(?!\S))?/);
        if (redir) {
          let fd = redir[1] === '<' ? '0' : '1';
          if (word !== null && /^\d$/.test(word) && redir[1][0] !== '&') { fd = word; word = null; }
          push();
          const dup = redir[1] === '>&' ? redir[2] : undefined;
          tokens.push({ redir: redir[1], fd, dup });
          i += (dup === undefined ? redir[1].length : redir[0].length) - 1;
          continue;
        }
        push();
        const op = rest.match(/^(&&|\|\||\||;|&)/)[1];
        tokens.push({ op });
        i += op.length - 1;
      } else {
        word = (word ?? '') + c;
      }
    }
    push();

    const lists = [];
    let joiner = ';';
    let pipeline = [{ argv: [], redirs: [] }];
    const syntax = (what) => ({ error: `syntax error near unexpected token \`${what}'` });
    const isEmpty = (cmd) => !cmd.argv.length && !cmd.redirs.length;
    for (let i = 0; i < tokens.length; i++) {
      const t = tokens[i];
      const cmd = pipeline[pipeline.length - 1];
      if (t.word !== undefined) {
        cmd.argv.push(t.word);
      } else if (t.redir) {
        if (t.dup !== undefined) {
          cmd.redirs.push({ op: 'dup', fd: t.fd, target: t.dup });
        } else {
          const next = tokens[++i];
          if (!next || next.word === undefined) return syntax(next?.op || 'newline');
          cmd.redirs.push({ op: t.redir, fd: t.fd, target: next.word });
        }
      } else {
        if (isEmpty(cmd)) return syntax(t.op);
        if (t.op === '|') {
          pipeline.push({ argv: [], redirs: [] });
        } else {
          lists.push({ joiner, pipeline });
          joiner = t.op === '&' ? ';' : t.op;
          pipeline = [{ argv: [], redirs: [] }];
        }
      }
    }
    if (!isEmpty(pipeline[pipeline.length - 1])) lists.push({ joiner, pipeline });
    else if (pipeline.length > 1 || joiner !== ';') return syntax('newline');
    return { lists };
  }

  // getopt-style: `valued` names the options that take a value ("G", "groups").
  function options(args, valued = []) {
    const opts = {};
    const rest = [];
    const missing = [];
    for (let i = 0; i < args.length; i++) {
      const a = args[i];
      if (a === '--') { rest.push(...args.slice(i + 1)); break; }
      if (a.startsWith('--')) {
        const eq = a.indexOf('=');
        const name = eq > 0 ? a.slice(2, eq) : a.slice(2);
        if (eq > 0) opts[name] = a.slice(eq + 1);
        else if (valued.includes(name)) {
          if (i + 1 < args.length) opts[name] = args[++i];
          else missing.push(name);
        } else opts[name] = true;
      } else if (a.startsWith('-') && a.length > 1) {
        for (let j = 1; j < a.length; j++) {
          const name = a[j];
          if (!valued.includes(name)) { opts[name] = true; continue; }
          if (j + 1 < a.length) opts[name] = a.slice(j + 1);
          else if (i + 1 < args.length) opts[name] = args[++i];
          else missing.push(name);
          break;
        }
      } else rest.push(a);
    }
    return { opts, rest, missing };
  }

  // ---- What each blade looks like -------------------------------------------

  function fileModes(b) {
    return {
      '/srv/team': { mode: 0o2770, dir: true, owner: 'root ops' },
      '/tmp': { mode: 0o1777, dir: true, owner: 'root root' },
      '/var/log': { mode: 0o755, dir: true, owner: 'root root' },
      '/etc/passwd': { mode: 0o644, owner: 'root root' },
      '/etc/shadow': { mode: 0o640, owner: 'root shadow' },
      '/etc/ssh/sshd_config': { mode: 0o600, owner: 'root root' },
      '/usr/bin/passwd': { mode: 0o4755, owner: 'root root' },
      '/usr/bin/sudo': { mode: 0o4755, owner: 'root root' },
      [SUID_HELPER]: { mode: b.fault === 'K8' ? 0o4755 : 0o755, owner: 'root root' },
    };
  }

  function modeString({ mode, dir }) {
    const bits = ['r', 'w', 'x', 'r', 'w', 'x', 'r', 'w', 'x'].map((ch, i) => (mode & (0o400 >> i) ? ch : '-'));
    if (mode & 0o4000) bits[2] = bits[2] === 'x' ? 's' : 'S';
    if (mode & 0o2000) bits[5] = bits[5] === 'x' ? 's' : 'S';
    if (mode & 0o1000) bits[8] = bits[8] === 'x' ? 't' : 'T';
    return (dir ? 'd' : '-') + bits.join('');
  }

  const octal = (mode) => mode.toString(8).padStart(4, '0');
  const longLine = (path, f) => `${modeString(f)} 1 ${f.owner} ${path}`;

  // Returns the new mode, or null when the mode string is invalid.
  function applyMode(file, spec) {
    if (/^[0-7]{1,4}$/.test(spec)) {
      const mode = parseInt(spec, 8);
      // GNU chmod keeps a directory's SGID/SUID bits unless the octal mode sets them explicitly.
      return file.dir && spec.length < 4 ? mode | (file.mode & 0o6000) : mode;
    }
    let { mode } = file;
    for (const clause of spec.split(',')) {
      const m = clause.match(/^([ugoa]*)([-+=])([rwxXst]*)$/);
      if (!m) return null;
      const who = !m[1] || m[1].includes('a') ? 'ugo' : m[1];
      let set = 0;
      let mask = 0;
      for (const [ch, shift, special] of [['u', 6, 0o4000], ['g', 3, 0o2000], ['o', 0, 0]]) {
        if (!who.includes(ch)) continue;
        mask |= (0o7 << shift) | special;
        if (m[3].includes('r')) set |= 0o4 << shift;
        if (m[3].includes('w')) set |= 0o2 << shift;
        if (m[3].includes('x') || (m[3].includes('X') && (file.dir || mode & 0o111))) set |= 0o1 << shift;
        if (m[3].includes('s')) set |= special;
      }
      if (m[3].includes('t')) set |= 0o1000;
      if (m[2] === '+') mode |= set;
      else if (m[2] === '-') mode &= ~set;
      else mode = (mode & ~mask) | set;
    }
    return mode;
  }

  function authLogText(b) {
    return b.fault === 'K6'
      ? `Dec 15 20:12:01 ${b.id} vault-client: x509: certificate is not yet valid (local clock is behind)`
      : `Dec 16 00:12:01 ${b.id} sshd[911]: Accepted publickey for opsbot from 10.20.4.13`;
  }

  const has = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key);

  // Returns the file's text, or a failed result.
  function readFile(path, b) {
    const text = {
      '/etc/os-release': () => osReleaseOutput(b),
      '/etc/fstab': () => 'UUID=5f1c-root  /                  ext4  defaults         0 1\n/dev/sdb1       /mnt/cold-archive  ext4  defaults,nofail  0 2',
      '/etc/nsswitch.conf': () => 'passwd: files systemd\ngroup:  files systemd\nhosts:  files dns',
      '/etc/hosts': () => `127.0.0.1    localhost\n${GATEWAY}    site-router\n10.20.4.12   db-internal`,
      '/etc/passwd': () => 'root:x:0:0:root:/root:/bin/bash\nnobody:x:65534:65534:nobody:/:/usr/sbin/nologin\nopsbot:x:1004:1004::/home/opsbot:/bin/bash',
      '/etc/group': () => `root:x:0:\n${b.adminGroup}:x:27:${b.fault === 'K5' ? '' : 'opsbot'}\nbackup:x:34:opsbot\nopsbot:x:1004:`,
      '/etc/cron.d/db-maint': () => '# m h dom mon dow user  command\n*/5 * * * * postgres /usr/local/bin/rotate.sh',
    };
    if (has(text, path)) return { text: text[path]() };
    if (['/var/log/auth.log', '/var/log/syslog', '/var/log/secure', '/var/log/messages'].includes(path)) {
      if (b.distroId === 'debian-12') {
        return { error: fail(`cat: ${path}: No such file or directory\n(Debian 12 does not install rsyslog by default. Read the journal instead: journalctl -p err, or journalctl -u ssh)`) };
      }
      if (path === b.authLog || path === b.sysLog) return { text: authLogText(b) };
      return { error: fail(`cat: ${path}: No such file or directory\n(${b.distroName} uses ${b.authLog}; journalctl works on every blade)`) };
    }
    if (path === '/var/log/app.log' && b.fault === 'K4') {
      return { error: fail(`cat: ${path}: No such file or directory`) };
    }
    return { error: fail(`cat: ${path}: not available. Only the files these incidents need exist in this lab.`) };
  }

  // Handles `cmd > path`, `cmd >> path`, `| tee path` and `truncate`.
  function writeFile(path, append, b) {
    if (path === '/dev/null') return null;
    if (path === OPEN_LOG && b.fault === 'K4') {
      if (append) return fail('Appending adds to the open log. The disk is still full: No space left on device.');
      return fix(FIX.K4, `Emptied the deleted log through ${OPEN_LOG}. Its disk blocks are free again.`);
    }
    if (path === '/var/log/app.log' && b.fault === 'K4') {
      return fail(`That makes a new, empty ${path}. The old log was already deleted, and PID ${WORKER_PID} still holds it open. Find it with lsof +L1.`);
    }
    if (SYSTEM_FILES.has(path) && !append) return damage(b, `That would overwrite ${path}, a file the system depends on.`);
    if (path.startsWith('/proc/')) return fail(`bash: ${path}: No such file or directory`);
    return unsupported(`Writing to ${path} is not simulated in this lab. Nothing was changed.`);
  }

  // ---- Commands -------------------------------------------------------------

  const unitName = (name) => (/\.(service|socket|target|timer|mount)$/.test(name) ? name : `${name}.service`);

  function systemctl(b, args) {
    const { opts, rest } = options(args, ['t', 'type', 'p', 'property']);
    const verb = rest[0] || 'list-units';
    const units = rest.slice(1).map(unitName);
    const known = (u) => UNITS.includes(u) || u === `${b.id}-core.service`;
    const now = Boolean(opts.now);

    if (['status', 'list-units', 'list-unit-files', 'cat', 'show', 'is-active', 'is-enabled', 'list-dependencies', 'list-sockets'].includes(verb)) {
      const unknown = units.find((u) => !known(u));
      if (unknown) return fail(`Unit ${unknown} could not be found.`, 4);
      const other = units.find((u) => !u.startsWith('legacy-sync.') && !(b.fault === 'K3' && u === 'app-worker.service'));
      if (other) {
        const failed = b.fault === 'K2' && other === 'app-worker.service';
        if (verb === 'is-enabled') return diag('enabled');
        if (verb === 'is-active') return failed ? { ...diag('failed'), exitCode: 3 } : diag('active');
        return diag(`${failed ? '×' : '●'} ${other}\n     Active: ${failed ? 'failed (Result: exec format error)' : 'active (running)'}`);
      }
      if (units.length && b.fault !== 'K1' && units[0].startsWith('legacy-sync.')) {
        return diag(`○ ${units[0]}\n     Active: inactive (dead)`);
      }
      if (b.fault === 'K1') {
        return diag('× legacy-sync.service - Legacy Sync\n     Loaded: loaded (/usr/lib/systemd/system/legacy-sync.service; disabled)\n     Active: failed (Result: exit-code); restarted 412 times\nTriggeredBy: ● legacy-sync.socket (active, listening)');
      }
      if (b.fault === 'K3') return diag('● app-worker.service - App Worker\n     Active: active (running)\n   Main PID: 1840 (app-supervisor)\n        CPU: 84% (PID 1842 app-worker)');
      return diag(`● ${b.id}-core.service - active (running)\n0 loaded units failed.`);
    }
    if (verb === 'daemon-reload') return info('Reloaded unit files. No running unit was changed.');
    if (!['mask', 'unmask', 'enable', 'disable', 'start', 'stop', 'restart', 'reload', 'kill'].includes(verb)) {
      return ['isolate', 'get-default', 'set-default', 'reboot', 'poweroff', 'rescue', 'edit', 'try-restart'].includes(verb)
        ? unsupported(`systemctl ${verb} is real, but not simulated in this lab. Nothing was changed.`)
        : fail(`Unknown command verb '${verb}'.`);
    }
    if (!units.length) return fail(`Too few arguments. systemctl ${verb} needs a unit name.`);
    const unknown = units.find((u) => !known(u));
    if (unknown) return fail(`Failed to ${verb} ${unknown}: Unit ${unknown} does not exist.`, 5);

    const takesDown = ['mask', 'disable', 'stop', 'kill'].includes(verb);
    const bystander = units.find((u) => !u.startsWith('legacy-sync.') && u !== 'app-worker.service');
    if (takesDown && bystander) return damage(b, `systemctl ${verb} ${bystander} would take down a service this host needs.`);

    if (b.fault === 'K1' && units.some((u) => u.startsWith('legacy-sync.'))) {
      const service = units.includes('legacy-sync.service');
      const socket = units.includes('legacy-sync.socket');
      if (verb === 'mask' && service) {
        return fix(FIX.K1, 'Created symlink /etc/systemd/system/legacy-sync.service → /dev/null. The socket can no longer start it.');
      }
      if (socket && now && (verb === 'disable' || verb === 'mask')) {
        return fix(FIX.K1, 'Stopped legacy-sync.socket and kept it from starting at boot. Nothing triggers the service now.');
      }
      if (verb === 'disable' && service) {
        return mistake(DAMAGE.K1, 'disable only removed the [Install] symlink. legacy-sync.socket started the service again.');
      }
      if (socket && verb === 'mask') return fail('Masked for the future, but legacy-sync.socket is already listening and still triggers the service. mask does not stop a running unit: add --now.');
      if (socket && verb === 'disable') return fail('Disabled at boot, but legacy-sync.socket is still listening now and still triggers the service. Add --now to stop it too.');
      if (socket && verb === 'stop') return fail('Stopped until the next boot only: legacy-sync.socket is still enabled. Make the change permanent.');
      if (verb === 'stop') return fail('Stopping legacy-sync.service, but it can still be activated by: legacy-sync.socket. It started again.');
      return fail(`legacy-sync.service failed again after ${verb}. The unit is broken and must not run.`);
    }
    if (units.includes('app-worker.service')) {
      if (verb === 'restart' && b.fault === 'K3') return fix(FIX.K3, 'systemd sent SIGTERM, the worker flushed its data and exited, and a fresh one started.');
      if (verb === 'restart' && b.fault === 'K4') return fix(FIX.K4, 'The worker restarted and closed the deleted log. Its disk blocks are free again.');
      if (verb === 'restart' && b.fault === 'K2') return fail('app-worker.service failed to start: /usr/sbin/app-worker is corrupted.');
      if (takesDown) return damage(b, `systemctl ${verb} app-worker.service would leave the application without its worker.`);
    }
    if (b.fault === 'K6') {
      const client = b.distroFamily === 'deb' ? 'systemd-timesyncd.service' : 'chronyd.service';
      if (units.includes(client)) {
        if (verb === 'enable' && now) return fix(FIX.K6, `Started ${client} now and at every boot. The clock is synchronising.`);
        if (verb === 'enable') return fail(`${client} will start at the next boot, but it is not running now. Add --now.`);
        if (verb === 'start' || verb === 'restart') return fail(`${client} is running, but will not start at the next boot. Use enable --now.`);
      }
    }
    return info(`systemctl ${verb} ${units.join(' ')}: done. The fault on this blade, if any, is unchanged.`);
  }

  // Native package tools. Running another family's tool is the K2 misconception.
  const PKG_FAMILY = { apt: 'deb', 'apt-get': 'deb', 'apt-cache': 'deb', dpkg: 'deb', dnf: 'rhel', yum: 'rhel', zypper: 'suse' };

  function packages(b, name, args) {
    const family = PKG_FAMILY[name];
    const native = name === 'rpm' ? b.distroFamily !== 'deb' : family === b.distroFamily;
    if (!native) {
      const text = `bash: ${name}: command not found (${b.distroName} uses ${b.distroFamily === 'deb' ? 'apt / dpkg' : b.distroFamily === 'suse' ? 'zypper / rpm' : 'dnf / rpm'})`;
      const changes = args.some((a) => /^(install|reinstall|in|remove|update|upgrade)$/.test(a));
      if (b.fault === 'K2' && family && changes) return mistake(PKG_FIX[family], text, null);
      return fail(text, 127);
    }
    const { opts, rest } = options(args, name === 'dpkg' || name === 'rpm' ? [] : ['t', 'c', 'o', 'r', 'repo']);
    const broken = b.fault === 'K2';
    const isWorker = (p) => p === 'app-worker' || p === '/usr/sbin/app-worker';

    if (name === 'dpkg' || name === 'rpm') {
      if (opts.r || opts.P || opts.e || opts.remove || opts.purge || opts.erase) {
        return rest.some(isWorker) ? damage(b, `${name} would uninstall app-worker, not repair it.`) : fail(`${name}: package '${rest[0] ?? ''}' is not installed`);
      }
      if (opts.V || opts.verify) {
        if (rest.length && !rest.some(isWorker)) return fail(`${name}: package '${rest[0]}' is not installed`);
        return diag(broken ? `${name === 'rpm' ? 'S.5....T.' : '??5??????'}    /usr/sbin/app-worker\n(5 = the checksum differs. This only reports damage.)` : '(no output: every packaged file matches)');
      }
      const queries = name === 'dpkg' ? ['S', 'l', 'L', 's', 'search', 'list', 'listfiles', 'status'] : ['q', 'query'];
      if (queries.some((q) => opts[q])) {
        if (rest.length && !rest.some(isWorker)) return fail(`${name}: no package found matching ${rest[0]}`);
        return diag(name === 'dpkg' ? 'app-worker: /usr/sbin/app-worker' : 'app-worker-2.4.1-1.x86_64');
      }
      return unsupported(`That ${name} operation is not simulated in this lab. Nothing was changed.`);
    }

    const verb = rest[0];
    const pkgs = rest.slice(1);
    if (!verb) return fail(`${name}: missing command. See man ${name}.`);
    if (['search', 'se', 'show', 'info', 'if', 'list', 'policy', 'repolist', 'lr', 'repos', 'provides', 'wp'].includes(verb)) {
      return diag(`app-worker  2.4.1-1  installed${broken ? '\n(The package is installed. Verify its files with ' + (b.distroFamily === 'deb' ? 'dpkg -V' : 'rpm -V') + '.)' : ''}`);
    }
    if (['remove', 'purge', 'autoremove', 'erase', 'rm'].includes(verb)) {
      if (pkgs.some(isWorker)) return damage(b, `${name} ${verb} would uninstall app-worker, not repair it.`);
      return pkgs.length ? fail(`${name}: package '${pkgs[0]}' is not installed`) : info('Nothing to remove.');
    }
    if (['update', 'refresh', 'ref', 'makecache', 'check-update', 'clean'].includes(verb)) return info('Package lists refreshed. No installed file was changed.');
    if (['upgrade', 'full-upgrade', 'dist-upgrade', 'up', 'dup'].includes(verb)) return info('app-worker is already the newest version. Its files were not replaced.');
    if (['install', 'in', 'reinstall'].includes(verb)) {
      if (!pkgs.length) return fail(`${name} ${verb}: no package named.`);
      const other = pkgs.find((p) => !isWorker(p));
      if (other) return fail(`${name}: unable to find package ${other} in this lab`, 100);
      const forced = verb === 'reinstall' ? ['dnf', 'yum', 'apt'].includes(name) : name === 'zypper' ? opts.f || opts.force : opts.reinstall;
      if (!forced) return info(`app-worker is already the newest version. Its files were not replaced${broken ? ', so the damage remains' : ''}.`);
      if (broken) return fix(PKG_FIX[b.distroFamily], `Reinstalled app-worker with ${name}. The packaged binary replaced the corrupted one.`);
      return info('Reinstalled app-worker. Its files already matched.');
    }
    return fail(`${name}: unknown command '${verb}'`);
  }

  const SIGNALS = { 0: 'TEST', 1: 'HUP', 2: 'INT', 3: 'QUIT', 9: 'KILL', 15: 'TERM', 18: 'CONT', 19: 'STOP', 10: 'USR1', 12: 'USR2', 17: 'CHLD' };
  function signalName(raw) {
    const s = String(raw).toUpperCase().replace(/^SIG/, '');
    if (/^\d+$/.test(s)) return has(SIGNALS, s) ? SIGNALS[s] : null;
    return Object.values(SIGNALS).includes(s) && s !== 'TEST' ? s : null;
  }

  function signal(b, sig, pid) {
    if (pid === '1') return fail('PID 1 is systemd. It ignores SIGKILL and handles other signals itself. The application is unchanged.');
    if (pid === PARENT_PID) {
      if (sig === 'KILL') return damage(b, `SIGKILL on PID ${PARENT_PID} gives it no chance to clean up.`);
      return fail(b.fault === 'K3' ? `PID ${PARENT_PID} is app-supervisor, which is healthy. No signal sent: the runaway process is its worker.` : `PID ${PARENT_PID} is systemd-journald, which is healthy. No signal sent.`);
    }
    if (pid !== WORKER_PID) return fail(`bash: kill: (${pid}) - No such process`);
    if (sig === 'TEST') return info(`PID ${WORKER_PID} exists.`);
    if (sig === 'KILL') return damage(b, `SIGKILL cannot be caught, so PID ${WORKER_PID} lost its unwritten data and left a stale lock.`);
    if (sig === 'TERM') {
      if (b.fault === 'K3') return fix(FIX.K3, `PID ${WORKER_PID} caught SIGTERM, flushed its write-ahead log and exited. The supervisor started a fresh worker.`);
      if (b.fault === 'K4') return fail(`No signal sent. Stopping PID ${WORKER_PID} would close the log, but also stop the service. Empty the log, or restart app-worker with systemctl.`);
      return damage(b, `PID ${WORKER_PID} is a healthy service. Stopping it causes an outage.`);
    }
    return fail(`SIG${sig} delivered. PID ${WORKER_PID} is still running${b.fault === 'K3' ? ' at 84% CPU. SIGTERM asks it to flush its data and exit' : ''}.`);
  }

  function kill(b, args) {
    if (args[0] === '-l' || args[0] === '-L') return info('1) SIGHUP  2) SIGINT  3) SIGQUIT  9) SIGKILL  10) SIGUSR1  12) SIGUSR2  15) SIGTERM  17) SIGCHLD  18) SIGCONT  19) SIGSTOP');
    let sig = 'TERM';
    let pids = args;
    const spec = args[0];
    if (spec === '-s' || spec === '-n' || spec === '--signal') {
      sig = signalName(args[1] ?? '');
      pids = args.slice(2);
      if (!sig) return fail(`bash: kill: ${args[1] ?? ''}: invalid signal specification`);
    } else if (spec?.startsWith('-') && spec !== '--') {
      sig = signalName(spec.slice(1));
      pids = args.slice(1);
      if (!sig) return fail(`bash: kill: ${spec.slice(1)}: invalid signal specification`);
    }
    if (pids[0] === '--') pids = pids.slice(1);
    if (!pids.length) return fail('kill: usage: kill [-s sigspec | -signum | -sigspec] pid ...', 2);
    const bad = pids.find((p) => !/^\d+$/.test(p));
    if (bad) return fail(`bash: kill: ${bad}: arguments must be process IDs. pkill and killall match names.`);
    return firstOutcome(pids.map((p) => signal(b, sig, p)));
  }

  // For commands with several targets: damage wins, then a fix, then the first message.
  function firstOutcome(results) {
    return results.find((r) => r.bad) || results.find((r) => r.kind === 'action') || results[0];
  }

  function killByName(b, name, args) {
    let sig = 'TERM';
    const names = [];
    for (let i = 0; i < args.length; i++) {
      const a = args[i];
      if (a === '-s' || a === '--signal') { sig = signalName(args[++i] ?? ''); } else if (/^-(\d+|(SIG)?[A-Z]{3,}\d?)$/.test(a)) { sig = signalName(a.slice(1)); } else if (!a.startsWith('-')) names.push(a);
      if (!sig) return fail(`${name}: unknown signal`);
    }
    if (!names.length) return fail(`${name}: no process name given`, 2);
    const worker = ['K2', 'K3', 'K4'].includes(b.fault) ? 'app-worker' : daemonName(b);
    if (names[0] !== worker) return fail(`${name}: ${names[0]}: no process found`);
    return signal(b, sig, WORKER_PID);
  }

  const daemonName = (b) => `${(b.role || 'core').toLowerCase().replace(/[^a-z]+/g, '-')}-daemon`;

  function processList(b) {
    if (b.fault === 'K3') {
      return 'USER       PID  PPID %CPU %MEM STAT COMMAND\nroot      1840     1  0.1  0.4 Ss   app-supervisor\nappuser   1842  1840 84.2  4.1 Rl   app-worker (write-ahead log not flushed)';
    }
    const name = ['K2', 'K4'].includes(b.fault) ? 'app-worker' : daemonName(b);
    return `USER       PID  PPID %CPU %MEM STAT COMMAND\nroot      1840     1  0.1  0.4 Ss   systemd-journald\nappuser   1842     1  1.2  1.4 Ss   ${name}`;
  }

  function chmod(b, args) {
    // A mode such as -x or u-s is an operand, so only treat known flags as options.
    const operands = args.filter((a) => !/^(-[Rvcf]+|--(recursive|verbose|changes|silent|quiet|preserve-root))$/.test(a));
    const [spec, ...paths] = operands;
    if (!spec) return fail('chmod: missing operand');
    if (!paths.length) return fail(`chmod: missing operand after '${spec}'`);
    const files = fileModes(b);
    return firstOutcome(paths.map((raw) => {
      const path = raw.length > 1 ? raw.replace(/\/+$/, '') : raw;
      if (applyMode({ mode: 0 }, spec) === null) return fail(`chmod: invalid mode: '${spec}'`);
      if (!has(files, path)) return fail(`chmod: cannot access '${raw}': No such file or directory`);
      const file = files[path];
      const next = applyMode(file, spec);
      const change = `${path}: ${octal(file.mode)} -> ${octal(next)}`;
      if (next & 0o002 && !(next & 0o1000)) return damage(b, `${change}. Every user on the host could then change it.`);
      if (path === SUID_HELPER && b.fault === 'K8') {
        if (next & 0o4000) return fail(`${change}. It still has the SUID bit, so it still runs as root for everyone.`);
        if (!(next & 0o100)) return fail(`${change}. That also stops root from running it. Remove only the SUID bit.`);
        return fix(FIX.K8, `${change}. The helper no longer runs as root for every user.`);
      }
      if (file.mode & 0o4000 && !(next & 0o4000)) return damage(b, `${change}. ${path} needs SUID, so ordinary users could no longer use it.`);
      if (path === '/etc/passwd' && !(next & 0o004)) return damage(b, `${change}. Programs that look up user names could no longer read it.`);
      if (next === file.mode) return info(`${path} already has mode ${octal(next)}.`);
      return info(`${change}. The fault on this blade, if any, is unchanged.`);
    }));
  }

  const USERS = ['root', 'nobody', 'postgres', 'opsbot'];

  function addToGroup(b, tool, user, groups) {
    if (!USERS.includes(user)) return fail(`${tool}: user '${user}' does not exist`, 6);
    const otherAdmin = b.adminGroup === 'sudo' ? 'wheel' : 'sudo';
    if (groups.includes(otherAdmin)) {
      const text = `${tool}: group '${otherAdmin}' does not exist`;
      if (b.fault === 'K5' && user === 'opsbot') return mistake(otherAdmin === 'sudo' ? 'act-k5-deb-sudo' : 'act-k5-rpm-wheel', text, null);
      return fail(text, 6);
    }
    const unknown = groups.find((x) => ![b.adminGroup, 'backup', 'opsbot'].includes(x));
    if (unknown !== undefined) return fail(`${tool}: group '${unknown}' does not exist`, 6);
    if (!groups.includes(b.adminGroup)) return info(`${user} is in: ${groups.join(', ')}. The fault on this blade, if any, is unchanged.`);
    if (user !== 'opsbot') return damage(b, `That would give ${user} administrator rights.`);
    if (b.fault !== 'K5') return info(`opsbot is already in ${b.adminGroup}.`);
    return fix(b.adminGroup === 'sudo' ? 'act-k5-deb-sudo' : 'act-k5-rpm-wheel', `Added opsbot to ${b.adminGroup} and kept its other groups.`);
  }

  function usermod(b, args) {
    const { opts, rest, missing } = options(args, ['G', 'groups', 'g', 'gid', 's', 'shell', 'd', 'home', 'c', 'comment', 'l', 'login', 'u', 'uid', 'e', 'f']);
    if (missing.length) return fail(`usermod: option '${missing[0]}' requires an argument`, 2);
    const groups = opts.G ?? opts.groups;
    const append = opts.a || opts.append;
    if (append && groups === undefined) return fail('usermod: -a flag is only allowed with the -G flag', 2);
    if (rest.length !== 1) return fail('Usage: usermod [options] LOGIN', 2);
    if (groups === undefined) return unsupported('That usermod option is not simulated in this lab. Nothing was changed.');
    if (!append) {
      if (!USERS.includes(rest[0])) return fail(`usermod: user '${rest[0]}' does not exist`, 6);
      return damage(b, `usermod -G without -a replaces the whole list: ${rest[0]} would lose every other supplementary group.`);
    }
    return addToGroup(b, 'usermod', rest[0], String(groups).split(','));
  }

  function ip(b, args) {
    const words = args.filter((a) => !a.startsWith('-'));
    const object = words[0];
    if (!object) return fail('Usage: ip [ OPTIONS ] OBJECT { COMMAND | help }');
    const isRoute = /^r(o(u(te?)?)?)?$/.test(object);
    const isAddr = /^a(d(d(r(e(ss?)?)?)?)?)?$/.test(object);
    const verb = words[1] || 'show';
    if (isAddr || /^l(i(nk?)?)?$/.test(object)) {
      if (!/^(s(h(ow?)?)?|l(i(st?)?)?)$/.test(verb)) return unsupported(`ip ${object} ${verb} is not simulated in this lab. Nothing was changed.`);
      return diag(`2: eth0: <BROADCAST,MULTICAST,UP> state UP${isAddr ? `\n    inet ${b.ip} scope global eth0` : ''}`);
    }
    if (!isRoute) return unsupported(`ip ${object} is not simulated in this lab. Nothing was changed.`);
    if (/^(s(h(ow?)?)?|l(i(st?)?)?|get)$/.test(verb)) {
      return diag(`default via ${b.fault === 'K7' ? '10.20.4.65' : GATEWAY} dev eth0\n10.20.4.0/26 dev eth0 proto kernel scope link src ${b.ip.split('/')[0]}${b.fault === 'K7' ? '\n(site router, from /etc/hosts: 10.20.4.1)' : ''}`);
    }
    const dest = words[2];
    const via = words[words.indexOf('via') + 1];
    const hasVia = words.includes('via');
    if (/^d(el(ete)?)?$/.test(verb)) {
      if (dest !== 'default' && dest !== '0.0.0.0/0') return fail('RTNETLINK answers: No such process', 2);
      const current = b.fault === 'K7' ? '10.20.4.65' : GATEWAY;
      if (hasVia && via !== current) return fail('RTNETLINK answers: No such process', 2);
      return damage(b, 'With no default route, this blade cannot reach anything outside its own subnet.');
    }
    if (!['add', 'replace', 'change', 'chg', 'append'].includes(verb)) return fail(`Command "${verb}" is unknown, try "ip route help".`);
    if (!dest) return fail('Error: a destination is needed, such as default.');
    if (dest !== 'default' && dest !== '0.0.0.0/0') return info(`Route to ${dest} noted. The default route is unchanged.`);
    if (!hasVia || !via) return fail('Error: a default route needs "via <gateway>".');
    const octets = via.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/)?.slice(1).map(Number);
    if (!octets || octets.some((n) => n > 255)) return fail(`Error: inet address is expected rather than "${via}".`);
    if (verb === 'add') return fail('RTNETLINK answers: File exists\n(A default route is already set. replace or change it.)', 2);
    const host = octets[3];
    const local = via.startsWith('10.20.4.') && host >= 1 && host <= 62;
    if (!local) {
      const text = `${via} is not a usable host in 10.20.4.0/26 (.1 to .62), so this blade cannot reach it as a gateway.`;
      return b.fault === 'K7' && !['10.20.4.0', '10.20.4.63'].includes(via) ? mistake(DAMAGE.K7, text) : fail(`Error: Nexthop has invalid gateway. ${text}`, 2);
    }
    if (via !== GATEWAY) return fail(`${via} is inside the subnet, but it is not a router. The default route was not changed.`);
    if (b.fault === 'K7') return fix(FIX.K7, `The default route now goes through ${GATEWAY}, which is inside 10.20.4.0/26.`);
    return info(`The default route already goes through ${GATEWAY}.`);
  }

  function rm(b, args) {
    const paths = args.filter((a) => !a.startsWith('-'));
    if (!paths.length) return fail('rm: missing operand');
    return firstOutcome(paths.map((p) => {
      if (p === '/var/log/app.log' && b.fault === 'K4') return fail(`rm: cannot remove '${p}': No such file or directory\n(It is already deleted, but still open. Its blocks are not free yet. See lsof +L1.)`);
      if (/^\/var\/log(\/\*?)?$/.test(p)) {
        return damage(b, `That deletes every log on the host.${b.fault === 'K4' ? ` The space is held by a file that is already deleted but still open in PID ${WORKER_PID}, so it stays full.` : ''}`);
      }
      if (p === SUID_HELPER) return fail('The team still uses diag-helper, so it was not deleted. It only needs to lose the SUID bit.');
      if (/^\/(\*|etc|usr|bin|sbin|lib|boot|var|home|root|srv|opt)?(\/\*?)?$/.test(p) || SYSTEM_FILES.has(p) || /^\/(usr|etc|bin|sbin|boot)\//.test(p)) {
        return damage(b, `Deleting ${p} would break the host.`);
      }
      return fail(`rm: cannot remove '${p}': No such file or directory`);
    }));
  }

  function find(b, args) {
    const perm = args[args.indexOf('-perm') + 1];
    const suid = args.includes('-perm') && /^([-/]?0?4000|[-/]u[+=]s)$/.test(perm ?? '');
    const exec = args.findIndex((a) => ['-exec', '-ok', '-delete', '-execdir'].includes(a));
    if (exec >= 0) {
      const run = args.slice(exec);
      if (suid && (run[0] === '-delete' || ['chmod', 'rm'].includes(run[1]))) {
        return damage(b, 'That hits every SUID file, including /usr/bin/passwd and /usr/bin/sudo, which need the bit to work.');
      }
      return unsupported('find with an action is not simulated for that search. Nothing was changed.');
    }
    if (suid) return diag(['/usr/bin/passwd', '/usr/bin/sudo', ...(b.fault === 'K8' ? [SUID_HELPER] : [])].join('\n'));
    return unsupported('Only SUID searches are simulated in this lab, such as find / -perm -4000.');
  }

  function curl(b, args) {
    const { opts, rest } = options(args, ['o', 'H', 'X', 'd', 'u', 'output', 'header', 'request', 'data', 'user', 'cacert']);
    if (!rest.length) return fail('curl: no URL specified', 2);
    if (opts.k || opts.insecure) return damage(b, 'curl -k skips certificate checks, so anyone on the network could pose as the server. The cause is untouched.');
    if (b.fault === 'K6') return diag('curl: (60) SSL certificate problem: certificate is not yet valid');
    return diag('HTTP/1.1 200 OK');
  }

  function timedatectl(b, args) {
    const [verb, value] = args.filter((a) => !a.startsWith('-'));
    if (!verb || ['status', 'show', 'timesync-status'].includes(verb)) {
      return diag(b.fault === 'K6'
        ? '               Local time: Tue 2025-12-15 20:12:01 (4 hours slow)\nSystem clock synchronized: no\n              NTP service: inactive'
        : 'System clock synchronized: yes\n              NTP service: active');
    }
    if (verb === 'set-ntp') {
      if (value === undefined) return fail('timedatectl: set-ntp needs true or false');
      if (/^(true|yes|on|1|t|y)$/i.test(value)) {
        return b.fault === 'K6' ? fix(FIX.K6, 'NTP service started and enabled. The clock is correct and certificates validate again.') : info('NTP is already active.');
      }
      if (/^(false|no|off|0|f|n)$/i.test(value)) return b.fault === 'K6' ? fail('NTP is already off. That is why the clock drifted.') : damage(b, 'With NTP off, the clock will drift until certificates and logs stop being trustworthy.');
      return fail(`Failed to parse NTP setting: ${value}`);
    }
    if (verb === 'set-time') return fail(b.fault === 'K6' ? 'Setting the time by hand works once, but the clock will drift again. Turn NTP on.' : 'Failed to set time: Automatic time synchronization is enabled');
    if (['list-timezones', 'set-timezone', 'set-local-rtc'].includes(verb)) return unsupported(`timedatectl ${verb} is real, but not simulated in this lab.`);
    return fail(`Unknown command verb '${verb}'.`);
  }

  function chronyc(b, args) {
    if (b.fault === 'K6') return fail('506 Cannot talk to daemon\n(The time service is not running. Turn it on first.)');
    if (!args.length || ['tracking', 'sources', 'sourcestats', 'activity'].includes(args[0])) return diag('Leap status     : Normal\nSystem time     : 0.000021 seconds fast of NTP time');
    return info('200 OK');
  }

  function firewallTool(b, name, args) {
    const native = name === 'ufw' ? b.distroFamily === 'deb' : b.distroFamily !== 'deb';
    if (!native) return fail(`bash: ${name}: command not found (${b.distroName} uses ${b.firewall})`, 127);
    const line = args.join(' ');
    if (/^(disable|reset)|--panic-on|^stop/.test(line)) return damage(b, `${name} ${line} would change protection for every service on the host at once.`);
    if (!line || /status|--state|--list|--get/.test(line)) return diag(`Firewall (${name}): active\n8443/tcp  ALLOW`);
    if (/8443(\/tcp)?/.test(line) && /allow|--add-port/.test(line)) return info('8443/tcp is already allowed.');
    return unsupported('Other firewall rules are not simulated in this lab. Nothing was changed.');
  }

  function groupsOf(b) {
    return b.fault === 'K5' ? 'opsbot backup' : `opsbot backup ${b.adminGroup}`;
  }

  function getent(b, args) {
    const [db, key] = args;
    if (db === 'hosts') {
      if (!key) return diag(readFile('/etc/hosts', b).text);
      return key === 'db-internal' ? diag('10.20.4.12      db-internal') : fail(`(no entry for ${key})`, 2);
    }
    if (db === 'passwd' || db === 'group') {
      const lines = readFile(`/etc/${db}`, b).text.split('\n').filter((l) => !key || l.split(':')[0] === key);
      return lines.length ? diag(lines.join('\n')) : fail(`(no entry for ${key})`, 2);
    }
    return fail(db ? `Unknown database: ${db}` : 'getent: wrong number of arguments', 1);
  }

  function readers(b, args, name) {
    const paths = args.filter((a) => !a.startsWith('-') && !(name !== 'cat' && /^\d+$/.test(a)));
    if (!paths.length) return fail(`${name}: name a file to read`);
    const parts = [];
    for (const p of paths) {
      if (p === '/dev/null') continue;
      const f = readFile(p, b);
      if (f.error) return { ...f.error, out: f.error.out.replace(/^cat:/, `${name}:`) };
      parts.push(f.text);
    }
    return diag(parts.join('\n'));
  }

  const HANDLERS = {
    cat: (b, a) => readers(b, a, 'cat'),
    less: (b, a) => readers(b, a, 'less'),
    more: (b, a) => readers(b, a, 'more'),
    head: (b, a) => readers(b, a, 'head'),
    tail: (b, a) => readers(b, a, 'tail'),
    grep: (b, a) => {
      const words = a.filter((x) => !x.startsWith('-'));
      if (words.length < 2) return fail(words.length ? 'grep: name a file to search, or pipe text into it' : 'Usage: grep [OPTION]... PATTERNS [FILE]...', 2);
      const file = readers(b, words.slice(1), 'grep');
      return file.exitCode ? file : grepText(file, a);
    },
    echo: (b, a) => ({ ...diag(a.join(' ')), probe: false }),
    printf: (b, a) => ({ ...diag(a.join(' ')), probe: false }),
    ':': () => ({ ...diag(''), probe: false }),
    true: () => ({ ...diag(''), probe: false }),
    false: () => fail(''),
    hostnamectl: (b, a) => (a.length && a[0] !== 'status'
      ? unsupported('Changing the host name is not simulated in this lab.')
      : diag(`   Static hostname: ${b.id}\n  Operating System: ${b.distroName}\n            Kernel: Linux 6.8.0-rackzero\n      Architecture: x86-64`)),
    lsb_release: (b) => diag(`Description:\t${b.distroName}`),
    uname: (b, a) => diag(a.length ? `Linux ${b.id} 6.8.0-rackzero x86_64 GNU/Linux` : 'Linux'),
    ps: (b) => diag(processList(b)),
    pgrep: (b, a) => {
      const name = a.filter((x) => !x.startsWith('-'))[0];
      const line = processList(b).split('\n').slice(1).find((l) => name && l.includes(name));
      return line ? diag(line.trim().split(/\s+/)[1]) : fail('(no matching process)');
    },
    kill,
    pkill: (b, a) => killByName(b, 'pkill', a),
    killall: (b, a) => killByName(b, 'killall', a),
    df: (b, a) => {
      if (a.some((x) => /^-\w*i/.test(x) || x === '--inodes')) return diag('Filesystem     Inodes  IUsed  IFree IUse% Mounted on\n/dev/vda1      524288  24110 500178    5% /');
      return diag(b.fault === 'K4'
        ? 'Filesystem      Size  Used Avail Use% Mounted on\n/dev/vda1        40G   40G     0 100% /'
        : 'Filesystem      Size  Used Avail Use% Mounted on\n/dev/vda1        40G   11G   29G  28% /');
    },
    du: (b) => diag(`412M\t/var/log${b.fault === 'K4' ? '\n(du counts only files that still have a name, so it can disagree with df)' : ''}`),
    lsof: (b) => (b.fault === 'K4'
      ? diag('COMMAND     PID    USER  FD  TYPE    SIZE/OFF NLINK NAME\napp-worker 1842 appuser  4w  REG  38410240000     0 /var/log/app.log (deleted)')
      : diag('(no deleted files are held open)')),
    ls: (b, a) => {
      const files = fileModes(b);
      const paths = a.filter((x) => !x.startsWith('-')).map((p) => (p.length > 1 ? p.replace(/\/+$/, '') : p));
      const targets = paths.length ? paths : ['/srv/team', '/tmp'];
      if (targets.length === 1 && targets[0] === '/proc/1842/fd') return diag(b.fault === 'K4' ? "0 -> /dev/null\n1 -> socket:[2210]\n4 -> '/var/log/app.log (deleted)'" : '0 -> /dev/null\n1 -> socket:[2210]');
      if (targets.length === 1 && targets[0] === '/usr/local/bin') return diag(longLine(SUID_HELPER, files[SUID_HELPER]));
      const unknown = targets.find((p) => !has(files, p));
      if (unknown) return fail(`ls: cannot access '${unknown}': not available in this lab`, 2);
      return diag(targets.map((p) => longLine(p, files[p])).join('\n'));
    },
    stat: (b, a) => {
      const files = fileModes(b);
      const path = a.filter((x) => x.startsWith('/'))[0];
      if (!path) return fail('stat: missing operand');
      if (!has(files, path)) return fail(`stat: cannot statx '${path}': not available in this lab`);
      return diag(`  File: ${path}\nAccess: (${octal(files[path].mode)}/${modeString(files[path])})  ${files[path].owner}`);
    },
    find,
    systemctl,
    journalctl: (b) => diag({
      K1: 'systemd[1]: legacy-sync.service: Main process exited, status=1/FAILURE\nsystemd[1]: Started legacy-sync.service (triggered by legacy-sync.socket)',
      K2: 'app-worker[1842]: /usr/sbin/app-worker: Exec format error',
      K3: 'app-supervisor[1840]: worker 1842 not responding, write-ahead log not flushed',
      K4: 'app-worker[1842]: write failed: No space left on device',
      K5: 'sudo[2301]: opsbot : user NOT in sudoers',
      K6: `${authLogText(b)}`,
      K7: 'kernel: neighbour 10.20.4.65 on eth0: no reply; default route unusable',
      K8: `audit: ${SUID_HELPER}: unexpected SUID file, owner root`,
    }[b.fault] || `systemd[1]: ${b.id}: no errors since boot.`),
    dmesg: (b) => diag(`${b.id} kernel: Linux 6.8.0-rackzero, no hardware errors`),
    truncate: (b, a) => {
      const { opts, rest, missing } = options(a, ['s', 'size', 'r', 'reference']);
      const size = opts.s ?? opts.size;
      if (missing.length) return fail(`truncate: option requires an argument -- '${missing[0]}'`);
      if (size === undefined) return fail("truncate: you must specify either '--size' or '--reference'");
      if (!rest.length) return fail('truncate: missing file operand');
      if (!/^[-+<>/%]?\d+[KMGTkmg]?B?$/.test(size)) return fail(`truncate: Invalid number: '${size}'`);
      if (Number(size) !== 0) return fail('Nothing changed: size 0 empties a file.');
      return firstOutcome(rest.map((p) => writeFile(p, false, b) || info('')));
    },
    rm,
    chmod,
    usermod,
    gpasswd: (b, a) => {
      const { opts, rest } = options(a, ['a', 'add', 'd', 'delete']);
      const user = opts.a ?? opts.add;
      if (user && rest.length === 1) return addToGroup(b, 'gpasswd', user, rest);
      if ((opts.d ?? opts.delete) && rest.length === 1) {
        return b.fault === 'K5' ? fail(`gpasswd: user '${opts.d ?? opts.delete}' is not a member of '${rest[0]}'`, 3) : damage(b, `That would remove ${opts.d ?? opts.delete} from ${rest[0]}.`);
      }
      return fail('Usage: gpasswd [option] GROUP', 2);
    },
    adduser: (b, a) => {
      const words = a.filter((x) => !x.startsWith('-'));
      if (b.distroFamily === 'deb' && words.length === 2) return addToGroup(b, 'adduser', words[0], [words[1]]);
      return b.distroFamily !== 'deb' && words.length === 2
        ? fail('Usage: adduser [options] LOGIN\n(Adding a user to a group with adduser is a Debian feature. Use usermod or gpasswd here.)', 2)
        : unsupported('Creating users is not simulated in this lab yet.');
    },
    id: (b, a) => {
      const user = a.filter((x) => !x.startsWith('-'))[0];
      if (!user || user === 'root') return diag('uid=0(root) gid=0(root) groups=0(root)');
      if (user !== 'opsbot') return USERS.includes(user) ? diag(`${user}: no supplementary groups`) : fail(`id: '${user}': no such user`);
      return diag(`uid=1004(opsbot) gid=1004(opsbot) groups=1004(opsbot),34(backup)${b.fault === 'K5' ? '' : `,27(${b.adminGroup})`}\n(On this site, members of ${b.adminGroup} may use sudo.${b.distroFamily === 'suse' ? ' A stock openSUSE needs its %wheel line in sudoers enabled first.' : ''})`);
    },
    groups: (b, a) => (a[0] && a[0] !== 'opsbot' ? fail(`groups: '${a[0]}': no such user`) : diag(a[0] ? `opsbot : ${groupsOf(b)}` : 'root')),
    getent,
    timedatectl,
    chronyc,
    ntpdate: (b) => (b.fault === 'K6' ? fail('ntpdate would set the clock once, but it would drift again. Turn the NTP service on.') : info('The clock is already synchronised.')),
    date: (b, a) => (a.some((x) => x === '-s' || x.startsWith('--set')) ? timedatectl(b, ['set-time', 'now']) : diag(b.fault === 'K6' ? 'Mon Dec 15 20:12:01 UTC 2025' : 'Tue Dec 16 00:12:01 UTC 2025')),
    curl,
    ip,
    dig: () => diag(';; ANSWER SECTION:\ndb-internal.rack. 60 IN A 10.20.4.12\n(dig asks DNS directly. It skips /etc/hosts and nsswitch.conf; getent does not.)'),
    ss: () => diag('Netid State  Local Address:Port  Process\ntcp   LISTEN 0.0.0.0:22          users:(("sshd",pid=911))\ntcp   LISTEN 10.20.4.10:8443     users:(("vault-api",pid=1842))'),
    ufw: (b, a) => firewallTool(b, 'ufw', a),
    'firewall-cmd': (b, a) => firewallTool(b, 'firewall-cmd', a),
    tee: (b, a) => {
      const paths = a.filter((x) => !x.startsWith('-'));
      const append = a.includes('-a') || a.includes('--append');
      return paths.length ? firstOutcome(paths.map((p) => writeFile(p, append, b) || info(''))) : { ...diag(''), probe: false };
    },
  };
  for (const name of [...Object.keys(PKG_FAMILY), 'rpm']) HANDLERS[name] = (b, a) => packages(b, name, a);

  // `less`, `sort` and so on after a pipe: enough to read diagnostics comfortably.
  function grepText(input, args) {
    const flags = args.filter((a) => /^-[a-zA-Z]+$/.test(a)).join('');
    const pattern = args.find((a) => !a.startsWith('-'));
    if (pattern === undefined) return fail('Usage: grep [OPTION]... PATTERNS [FILE]...', 2);
    let re;
    try {
      re = new RegExp(flags.includes('F') ? pattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') : pattern, flags.includes('i') ? 'i' : '');
    } catch {
      return fail(`grep: Invalid regular expression: ${pattern}`, 2);
    }
    const lines = input.out.split('\n').filter((l) => re.test(l) !== flags.includes('v'));
    if (!lines.length) return { ...input, exitCode: 1, out: '(no lines matched)' };
    return { ...input, out: flags.includes('c') ? String(lines.length) : lines.join('\n') };
  }

  function filter(input, cmd, b) {
    const [name, ...args] = cmd.argv;
    if (name === 'grep' || name === 'egrep') return grepText(input, args);
    const lines = input.out.split('\n');
    if (['less', 'more', 'cat'].includes(name) && !args.some((a) => !a.startsWith('-'))) return input;
    if (name === 'sort') return { ...input, out: [...lines].sort().join('\n') };
    if (name === 'wc' && args[0] === '-l') return { ...input, out: String(lines.length) };
    if (name === 'head' || name === 'tail') {
      const n = Number(args.join(' ').match(/\d+/)?.[0] ?? 10);
      return { ...input, out: (name === 'head' ? lines.slice(0, n) : n ? lines.slice(-n) : []).join('\n') };
    }
    if (name === 'tee') {
      const result = runCommand(cmd, b);
      return result.out === '' ? input : result;
    }
    return unsupported(`Piping into ${name} is not simulated in this lab. It is not necessarily wrong.`);
  }

  function runCommand(cmd, b) {
    let argv = cmd.argv;
    if (argv[0] === 'sudo') {
      const rest = argv.slice(1);
      while (rest[0]?.startsWith('-')) rest.splice(0, ['-u', '-g'].includes(rest[0]) ? 2 : 1);
      argv = rest;
      if (!argv.length) return fail('usage: sudo command [arguments]');
    }
    const [name, ...args] = argv;
    let result;
    if (name === undefined) result = { ...diag(''), probe: false };
    else if (args.includes('--help')) return { ...info(has(MAN, name) ? MAN[name] : HELP), kind: 'diag', probe: false };
    else if (name === 'man') return { ...info(has(MAN, args[args.length - 1] ?? '') ? MAN[args[args.length - 1]] : `The lab has short pages for: ${Object.keys(MAN).join(', ')}.`), kind: 'diag', probe: false };
    else if (name === 'help') return { ...info(HELP), kind: 'diag', probe: false };
    else if (has(HANDLERS, name)) result = HANDLERS[name](b, args);
    else if (/^\w+=/.test(name)) result = unsupported('Shell variables are not simulated in this lab.');
    else if (REAL_COMMANDS.has(name)) result = unsupported(`${name} is a real Linux command, but it is not simulated in this lab. It is not necessarily wrong.`);
    else if (has(HANDLERS, name.toLowerCase())) return fail(`bash: ${name}: command not found (Linux commands are case-sensitive: ${name.toLowerCase()})`, 127);
    else return fail(`bash: ${name}: command not found`, 127);

    // Redirections only matter when the command itself did nothing to the host.
    const out = cmd.redirs.filter((r) => r.op !== 'dup' && r.op !== '<');
    if (out.length && result.kind === 'diag') {
      const written = firstOutcome(out.map((r) => writeFile(r.target, r.op.endsWith('>>'), b) || { ...diag(''), probe: false }));
      return written;
    }
    return result;
  }

  function runPipeline(pipeline, b) {
    let result = runCommand(pipeline[0], b);
    for (const cmd of pipeline.slice(1)) {
      if (result.kind !== 'diag') return result;
      result = filter(result, cmd, b);
    }
    return result;
  }

  function parseCommand(raw, state) {
    const line = raw.trim();
    if (!line) return { kind: 'noop' };
    const b = state.blades[state.selectedBlade];

    if (line === 'clear') return { kind: 'clear' };
    if (line === 'tutorial' || line === 'guide') return { kind: 'tutorial', exitCode: 0, out: 'Interactive LPIC-1 tutorial opened.' };
    if (/^learn( on| off)?$|^learning$/.test(line)) {
      const mode = line === 'learn on' ? 'on' : line === 'learn off' ? 'off' : 'toggle';
      return { kind: 'learn', mode, exitCode: 0, out: mode === 'off' ? 'Learning Mode turned off.' : 'Learning Mode updated.' };
    }
    if (line === 'wait' || line === 'sleep 1' || line === 'monitor') return { kind: 'action', actionId: 'wait', text: 'Monitoring 1 tick...' };

    const ssh = line.match(/^ssh\s+(?:root@)?([\w-]+)$/);
    if (ssh) {
      const target = /^[1-4]$/.test(ssh[1]) ? Number(ssh[1]) - 1 : state.blades.findIndex((x) => x.id === ssh[1]);
      if (!state.blades[target]) return fail(`ssh: Could not resolve hostname ${ssh[1]}: Name or service not known`, 255);
      if (target === state.selectedBlade) return info(`Already connected to ${b.id}.`);
      return { kind: 'action', actionId: `ssh-${target}`, text: `Connected to ${state.blades[target].id}.` };
    }

    const parsed = parseLine(line);
    if (parsed.error) return fail(`bash: ${parsed.error}`, 2);
    if (parsed.unsupported) return unsupported(parsed.unsupported);

    // Run the list left to right and stop at the first command that changes the host.
    const shown = [];
    let last = null;
    for (const { joiner, pipeline } of parsed.lists) {
      const failed = Boolean(last?.exitCode);
      if (last && ((joiner === '&&' && failed) || (joiner === '||' && !failed))) continue;
      const result = runPipeline(pipeline, b);
      if (result.kind === 'action') return { ...result, text: [...shown, result.text].join('\n') };
      if (result.out) shown.push(result.out);
      last = { ...result, probe: Boolean(last?.probe || result.probe) };
    }
    if (!last) return { kind: 'noop' };
    return { ...last, out: shown.join('\n') };
  }

  window.RackShell = { promptFor, completeLine, parseCommand };
})();
