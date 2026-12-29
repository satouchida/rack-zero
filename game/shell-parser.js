// LPIC-1 shell of a shift. The shell language (pipes, variables, loops) and the file and text tools come from sandbox.js.
// This file adds the admin commands, and lets all of them read and change the simulated host behind the selected blade.
(() => {
  const HOST = window.RackHost;
  const META = window.RACK_ZERO_META;
  const BOX = window.RackSandbox;

  const COMMAND_WORDS = [
    'cat', 'hint', 'hostnamectl', 'lsb_release', 'uname', 'ssh', 'clear', 'help', 'man', 'tutorial', 'learn',
    'ps', 'pgrep', 'top', 'renice', 'kill', 'pkill', 'killall', 'systemctl', 'journalctl', 'grep',
    'apt', 'apt-get', 'dpkg', 'dnf', 'yum', 'rpm', 'zypper',
    'df', 'du', 'lsof', 'ls', 'stat', 'chmod', 'truncate', 'rm',
    'usermod', 'useradd', 'passwd', 'gpasswd', 'id', 'groups', 'timedatectl', 'chronyc', 'date',
    'ip', 'getent', 'dig', 'ss', 'ufw', 'firewall-cmd', 'find',
    'tee', 'sudo', 'curl', 'ping', 'wait', 'sleep',
    'cd', 'pwd', 'cp', 'mv', 'mkdir', 'rmdir', 'touch', 'ln', 'file', 'less', 'head', 'tail', 'sort', 'uniq', 'wc', 'cut', 'tr', 'sed', 'awk', 'xargs',
    'tar', 'gzip', 'gunzip', 'echo', 'export', 'env', 'alias', 'history', 'which', 'type', 'free', 'uptime', 'lsblk', 'mount', 'who', 'whoami', 'hostname'
  ];

  // The working directory, variables, aliases and history of the login on this blade. Plain data, like the rest of the host.
  function shellOf(b, h) {
    h.shell ||= {
      cwd: '/root', umask: 0o022, status: 0, history: [], funcs: {},
      vars: { HOME: '/root', USER: 'root', LOGNAME: 'root', SHELL: '/bin/bash', PATH: '/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin', PWD: '/root', LANG: 'C.UTF-8', HOSTNAME: b.id, TERM: 'xterm-256color' },
      exported: ['HOME', 'USER', 'LOGNAME', 'SHELL', 'PATH', 'PWD', 'LANG', 'TERM'],
      aliases: b.distroId === 'debian-12' ? {} : { ll: 'ls -l' },
    };
    return h.shell;
  }

  function promptFor(blade) {
    if (!blade) return 'root@rack-zero:~# ';
    const cwd = blade.host?.shell?.cwd ?? '/root';
    const where = cwd === '/root' || cwd.startsWith('/root/') ? `~${cwd.slice(5)}` : cwd;
    // Red Hat's prompt shows only the last part of the path.
    if (blade.promptStyle === 'rhel') return `[root@${blade.id} ${where.split('/').pop() || '/'}]# `;
    if (blade.promptStyle === 'suse') return `${blade.id}:${where} # `;
    return `root@${blade.id}:${where}# `;
  }

  // Names a learner would see on this blade. PIDs are left out: they have to be looked up.
  function argumentWords(blade) {
    if (!blade) return [];
    const h = HOST.hostOf(blade);
    const here = `${shellOf(blade, h).cwd}/`.replace('//', '/');
    const near = Object.keys(h.files).filter((p) => p.startsWith(here) && !p.slice(here.length).includes('/')).map((p) => p.slice(here.length));
    return [...near, ...Object.keys(h.files), ...Object.keys(h.units), META.namesOf(blade).pkg, ...Object.keys(h.users), ...Object.keys(h.groups)];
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
        : [...new Set(argumentWords(state?.blades?.[state.selectedBlade]))];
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
      return `NAME="Fedora Linux"\nVERSION="41"\nID=fedora`;
    }
    return `NAME="openSUSE Leap"\nVERSION="15.6"\nID="opensuse-leap"\nID_LIKE="suse opensuse"`;
  }

  const MAN = {
    kill: 'KILL(1): kill <pid> sends SIGTERM (15), which lets the process clean up. -HUP (1) often means reload. -KILL (9) cannot be caught. A zombie (STAT Z) has already exited, so signals do nothing to it: only its parent can collect it. pkill and killall match by name.',
    renice: 'RENICE(1): renice -n <priority> -p <pid> changes the nice value of a running process. -20 is the highest priority and 19 the lowest.',
    ps: 'PS(1): ps aux lists every process with CPU, memory and state. ps -ef adds the parent PID (PPID). ps -eo pid,ppid,ni,stat,cmd picks the columns.',
    systemctl: 'SYSTEMCTL(1): enable and disable change what happens at boot. start and stop act now. --now does both. mask links a unit to /dev/null, so nothing can start it. status shows TriggeredBy. list-timers and list-sockets show other ways in.',
    journalctl: 'JOURNALCTL(1): -u <unit> filters by unit, -p err by priority, -b this boot. Works with or without rsyslog.',
    df: 'DF(1): df -h shows block space and df -i shows inodes. They run out separately.',
    du: 'DU(1): du -h <dir> adds up file sizes per directory, and du --inodes counts files. du cannot see files that are already deleted.',
    truncate: 'TRUNCATE(1): truncate -s <size> <file> sets the size of a file in place. Open files can also be reached at /proc/<pid>/fd/<n>.',
    lsof: 'LSOF(8): lists open files. lsof +L1 lists open files that no longer have a name.',
    chmod: 'CHMOD(1): 4000 is SUID, 2000 is SGID, 1000 is the sticky bit. u, g and o are user, group and others: u-s removes SUID, o-r removes read for others.',
    find: 'FIND(1): find <dir> -type f lists files, and -perm -4000 those with the SUID bit. -delete removes every match and -exec runs a command on them, so check the list first.',
    usermod: 'USERMOD(8): -aG <group>[,<group>] <user> adds supplementary groups. -G without -a replaces the whole list. -L locks and -U unlocks the password. gpasswd -a <user> <group> also adds.',
    useradd: 'USERADD(8): useradd -m <user> creates an account with a home directory. -G <group>[,<group>] sets supplementary groups, -s the shell.',
    passwd: 'PASSWD(1): passwd -S <user> shows the status (P usable, L locked). -l locks and -u unlocks. -d removes the password.',
    timedatectl: 'TIMEDATECTL(1): with no arguments shows clock, zone and NTP status. set-ntp <bool>, set-timezone <zone> and set-time <time> change them.',
    ip: 'IP(8): ip addr, ip link and ip route show addresses, interfaces and routes. ip link set <dev> up. ip route add|replace|del default via <gateway>: the gateway must be inside a directly attached subnet.',
    ss: 'SS(8): ss -tulnp lists listening TCP and UDP sockets, their addresses and owning processes.',
    apt: 'APT(8), DPKG(1) [Debian/Ubuntu]: dpkg -l lists packages, dpkg -S <path> finds the owning package, dpkg -V <pkg> verifies its files. apt install [--reinstall] <pkg>.',
    dnf: 'DNF(8), RPM(8) [Rocky/Fedora]: rpm -q <pkg> queries, rpm -qf <path> finds the owning package, rpm -V <pkg> verifies its files. dnf install|reinstall <pkg>.',
    zypper: 'ZYPPER(8) [openSUSE]: rpm -V <pkg> verifies, zypper se <pkg> searches, zypper in [-f] <pkg> installs; -f installs again.',
  };
  Object.assign(MAN, {
    ls: 'LS(1): ls lists the current directory, ls <dir> another one. -l adds mode, owner, size and date, -a also shows names that start with a dot, -h prints sizes such as 41M, -d shows the directory itself. An empty directory prints nothing.',
    cd: 'CD (bash builtin): cd <dir> changes the directory, cd alone goes home, cd .. goes up and cd - goes back. pwd prints where you are.',
    cp: 'CP(1): cp <from> <to> copies a file. -r copies directories, -p keeps mode, owner and times.',
    mv: 'MV(1): mv <from> <to> moves or renames. A program that has the file open keeps writing to it.',
    rm: 'RM(1): rm <file> removes a name. -r removes directories with everything in them, -f asks nothing. There is no undo.',
    mkdir: 'MKDIR(1): mkdir <dir> makes a directory, -p also makes the missing parents. rmdir removes an empty one.',
    cat: 'CAT(1): cat <file> prints files. less shows them page by page, head and tail print the first or last lines (-n <count>).',
    grep: 'GREP(1): grep <pattern> <file> prints matching lines. -i ignores case, -v inverts, -n adds line numbers, -r searches directories, -E uses extended regular expressions.',
    sort: 'SORT(1): sort orders lines. -n by number, -r reversed, -k <n> by column, -u without repeats. uniq -c counts repeated lines that follow each other.',
    wc: 'WC(1): wc -l counts lines, -w words, -c bytes.',
    cut: 'CUT(1): cut -d: -f1 <file> prints the first field of each line, with : between fields.',
    awk: 'AWK(1): awk \'{print $2}\' prints the second column. The lab runs only simple programs with print.',
    sed: 'SED(1): sed \'s/old/new/g\' <file> prints the text with replacements. -i changes the file, -n with p prints chosen lines.',
    tar: 'TAR(1): tar -czf <archive> <files> packs, -tf lists and -xf unpacks. -z is gzip, -j bzip2, -J xz, -C <dir> the target directory.',
    chown: 'CHOWN(1): chown <user>:<group> <file> changes the owner. -R goes into directories.',
  });
  Object.assign(MAN, { less: MAN.cat, more: MAN.cat, head: MAN.cat, tail: MAN.cat, uniq: MAN.sort, pwd: MAN.cd, rmdir: MAN.mkdir, egrep: MAN.grep, chgrp: MAN.chown });
  Object.assign(MAN, { dpkg: MAN.apt, 'apt-get': MAN.apt, rpm: MAN.dnf, yum: MAN.dnf, pkill: MAN.kill, killall: MAN.kill, gpasswd: MAN.usermod, top: MAN.ps });

  const HELP = 'This terminal is a simulation, not a real Linux machine. It has its own files, processes and services, and runs a chosen set of commands.\nFiles: ls cd pwd cat less head tail cp mv rm mkdir touch ln chmod chown find tar gzip du df\nText: grep sort uniq wc cut tr sed awk, with pipes, > and >>, variables, $(...), loops\nSystem: systemctl journalctl ps kill renice free lsblk id usermod passwd timedatectl ip ss, and the package tools of this distro\nLooking around costs nothing. `man <cmd>` explains a command and `hint` gives the next hint for this blade.\nTab completes, Up/Down recalls history, `ssh <blade>` switches host, `tutorial`, `learn`, and `wait` passes 1 tick if the shift has a clock.';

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

  // ---- Options ----------------------------------------------------------------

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

  // ---- Results --------------------------------------------------------------

  const diag = (out) => ({ kind: 'diag', exitCode: 0, probe: true, out });
  const plain = (out = '') => ({ kind: 'diag', exitCode: 0, probe: false, out });
  const info = (out) => ({ kind: 'info', exitCode: 0, out });
  // The host changed. Like the real tools, most of these print nothing.
  const done = (out = '') => ({ kind: 'info', exitCode: 0, out, changed: true });
  const fail = (out, exitCode = 1) => ({ kind: 'error', exitCode, out });
  const unsupported = (out) => ({ kind: 'unsupported', exitCode: 0, out });
  const notSimulated = (what) => unsupported(`${what} is not simulated in this lab. Nothing was changed.`);

  const actionFor = (b, wanted) => META.FAULT_CATALOG[b.fault].actions.find((a) => {
    const follows = a.kind === 'follow' || a.family === b.distroFamily || Boolean(a.families?.includes(b.distroFamily));
    return follows === wanted;
  }).id;

  // A command that would break the host. It costs points while a fault is open, and is refused otherwise.
  // The host itself is left as it was, so the shift can go on. `text` is what the terminal prints.
  function damage(x, reason, text = '') {
    const actionId = x.b.fault && (META.FAULT_CATALOG[x.b.fault].actions.find((a) => a.kind === 'violate')?.id || actionFor(x.b, false));
    const out = `${text}${text ? '\n' : ''}[LAB] ${reason} The lab undid it.`;
    if (actionId) return { kind: 'action', actionId, text: out, reason, bad: true };
    return fail(`[LAB GUARD] Not run. ${reason}`);
  }

  // Runs one step per target. Damage wins, then the first failure, then the combined output.
  function each(targets, step) {
    const results = [];
    for (const t of targets) {
      const r = step(t);
      if (r.bad) return r;
      results.push(r);
    }
    const failed = results.find((r) => r.exitCode);
    const out = results.map((r) => r.out).filter(Boolean).join('\n');
    return { ...(failed || results[0]), out, changed: results.some((r) => r.changed) };
  }

  const has = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key);
  const operands = (args) => args.filter((a) => !a.startsWith('-'));
  const clean = (path) => (path.length > 1 ? path.replace(/\/+$/, '') : path);

  // ---- Files ----------------------------------------------------------------

  function modeString({ mode, dir }) {
    const bits = ['r', 'w', 'x', 'r', 'w', 'x', 'r', 'w', 'x'].map((ch, i) => (mode & (0o400 >> i) ? ch : '-'));
    if (mode & 0o4000) bits[2] = bits[2] === 'x' ? 's' : 'S';
    if (mode & 0o2000) bits[5] = bits[5] === 'x' ? 's' : 'S';
    if (mode & 0o1000) bits[8] = bits[8] === 'x' ? 't' : 'T';
    return (dir ? 'd' : '-') + bits.join('');
  }

  const octal = (mode) => mode.toString(8).padStart(4, '0');
  function human(bytes) {
    for (const [unit, size] of [['G', HOST.GB], ['M', 1024 ** 2], ['K', 1024]]) {
      if (bytes >= size) return `${bytes >= 10 * size ? Math.ceil(bytes / size) : (bytes / size).toFixed(1)}${unit}`;
    }
    return String(bytes);
  }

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

  const now = (h) => HOST.EPOCH + h.drift * 3600000;
  const ZONES = { UTC: 0, 'Etc/UTC': 0, 'Asia/Tokyo': 9, 'America/New_York': -5, 'Europe/Berlin': 1, 'Europe/London': 0 };
  const ZONE_ABBR = { UTC: 'UTC', 'Etc/UTC': 'UTC', 'Asia/Tokyo': 'JST', 'America/New_York': 'EST', 'Europe/Berlin': 'CET', 'Europe/London': 'GMT' };
  function stamp(ms) {
    const d = new Date(ms);
    const [wd, day, mon] = d.toUTCString().replace(',', '').split(' ');
    return { wd, day, mon, year: d.getUTCFullYear(), iso: d.toISOString().slice(0, 10), time: d.toISOString().slice(11, 19) };
  }
  function logTime(h) {
    const t = stamp(now(h) + ZONES[h.zone] * 3600000);
    return `${t.mon} ${t.day} ${t.time}`;
  }
  const journalLines = ({ b, h }) => h.journal.map((line) => `${logTime(h)} ${b.id} ${line}`);

  function lockedHash(u) {
    return `${u.locked ? '!' : ''}$y$j9T$kZ3xhash`;
  }

  // Files whose text follows from the rest of the host.
  function fileText(x, path) {
    const { b, h, n } = x;
    const gid = (g) => 1000 + Object.keys(h.groups).indexOf(g);
    switch (path) {
      case '/etc/os-release': return osReleaseOutput(b);
      case '/etc/hosts': return `127.0.0.1    localhost\n${n.gw}    site-router\n${neighbour(n)}   db-internal`;
      case '/etc/passwd': return Object.entries(h.users).map(([name, u]) => `${name}:x:${u.uid}:${u.uid}:${name}:${name === 'root' ? '/root' : `/home/${name}`}:${u.shell}`).join('\n');
      case '/etc/group': return Object.entries(h.groups).map(([g, m]) => `${g}:x:${g === 'root' ? 0 : gid(g)}:${m.join(',')}`).join('\n');
      case '/etc/shadow': return Object.entries(h.users).map(([name, u]) => `${name}:${u.uid === 65534 ? '*' : lockedHash(u)}:20435:0:99999:7:::`).join('\n');
      case '/etc/sudoers': return {
        deb: 'root    ALL=(ALL:ALL) ALL\n%sudo   ALL=(ALL:ALL) ALL',
        rhel: 'root    ALL=(ALL)       ALL\n%wheel  ALL=(ALL)       ALL',
        suse: "# Changed for this rack, so that wheel decides who may use sudo:\n# Defaults targetpw   # ask for the password of the target user i.e. root\n# ALL   ALL=(ALL) ALL   # WARNING! Only use this together with 'Defaults targetpw'!\nroot    ALL=(ALL) ALL\n%wheel  ALL=(ALL) ALL",
      }[b.distroFamily];
      case '/etc/hostname': return b.id;
      default: return h.files[path].log ? journalLines(x).join('\n') : h.files[path].text ?? '(binary or empty file)';
    }
  }

  // The exact content of a file, with the line end that the texts above leave out.
  function textOf(x, path) {
    const f = x.h.files[path];
    if (f.dev) return '';
    if (f.raw) return f.text;
    if (f.text === undefined && !f.log && !WRITTEN.has(path)) return f.size ? '(binary file)\n' : '';
    const text = fileText(x, path);
    return `${text}${text ? '\n' : ''}${f.extra ?? ''}`;
  }

  // Files that fileText() builds from the host. The accounts can only be changed with their own tools here.
  const ACCOUNTS = new Set(['/etc/passwd', '/etc/group', '/etc/shadow', '/etc/sudoers']);
  const WRITTEN = new Set([...ACCOUNTS, '/etc/os-release', '/etc/hosts', '/etc/hostname']);

  // Where a learner may put files without touching the system.
  const isPrivate = (path) => /^\/(root|tmp|home|opt|mnt|media|srv|var\/tmp)(\/|$)/.test(path);
  const isService = (x, path) => path.startsWith(`/var/log/${x.n.pkg}/`) || path.startsWith(`/var/spool/${x.n.pkg}/`);
  const isFull = (h) => HOST.diskUsed(h) >= HOST.DISK_SIZE;
  const FULL = 'write error: No space left on device';

  // Ends the typed line with a result such as damage. The message of the thrown error is never shown.
  function halt(x, result) {
    x.stop = result;
    throw new BOX.ShellError('stopped');
  }

  function setText(x, path, text) {
    const { h } = x;
    const f = h.files[path];
    const old = textOf(x, path);
    if (f.dev || text === old) return;
    const grows = text.startsWith(old);
    if (text.length > old.length && isFull(h)) throw new BOX.ShellError(FULL);
    if (f.mine) Object.assign(f, { text, raw: true, size: text.length });
    else if (path.startsWith('/var/log/')) {
      if (grows && f.log) f.extra = (f.extra ?? '') + text.slice(old.length);
      else Object.assign(f, { text, raw: true, log: false, size: text ? (grows ? f.size : 0) + text.length - (grows ? old.length : 0) : 0 });
    } else if (text === '') halt(x, damage(x, `That empties ${path}, a file the system depends on.`));
    else if (ACCOUNTS.has(path)) halt(x, notSimulated(`Editing ${path} by hand`));
    else if (WRITTEN.has(path)) {
      if (!grows) halt(x, notSimulated(`Rewriting ${path}`));
      f.extra = (f.extra ?? '') + text.slice(old.length);
    } else if (f.text === undefined) halt(x, damage(x, `That overwrites the program ${path}.`));
    else Object.assign(f, { text, raw: true });
    if (!isPrivate(path)) x.changed = true;
  }

  // The blade's files in the form that sandbox.js expects of st.fs: a Map from path to node.
  function filesOf(x) {
    const { h } = x;
    const views = new Map();
    const moved = new Map();
    const view = (path) => {
      const f = h.files[path];
      const seen = views.get(f);
      if (seen) { seen.path = path; return seen; }
      const v = {
        get t() { return f.link !== undefined ? 'l' : f.dir ? 'd' : f.dev ? 'c' : 'f'; },
        get c() { return f.link ?? (f.dir ? '' : textOf(x, v.path)); },
        set c(text) { setText(x, v.path, text); },
        get mode() { return f.mode; },
        set mode(mode) { f.mode = mode; },
        get own() { return f.owner; },
        set own(name) { if (name !== f.owner) { if (!f.mine) halt(x, notSimulated(`Changing the owner of ${v.path}`)); f.owner = name; } },
        get grp() { return f.group; },
        set grp(name) { if (name !== f.group) { if (!f.mine) halt(x, notSimulated(`Changing the group of ${v.path}`)); f.group = name; } },
        get size() { return f.link ? f.link.length : f.mine || f.size >= 1e5 || f.dir || (f.text === undefined && !f.log && !WRITTEN.has(v.path)) ? f.size : textOf(x, v.path).length; },
        set size(size) { /* follows from the content */ },
      };
      Object.defineProperty(v, 'path', { value: path, writable: true });
      Object.defineProperty(v, 'file', { value: f });
      views.set(f, v);
      return v;
    };
    const get = (path) => {
      if (has(h.files, path)) return view(path);
      const m = path.match(/^\/proc\/(\d+)(\/fd(\/\d+)?)?$/);
      if (!m || !h.procs.some((p) => p.pid === Number(m[1]))) return undefined;
      const plainNode = { mode: 0o555, own: 'root', grp: 'root', size: 0 };
      if (!m[3]) return { ...plainNode, t: 'd', c: '' };
      const open = openFile(h, path);
      if (!open) return undefined;
      if (!open.deleted) return get(open.path);
      return {
        ...plainNode, t: 'f', size: open.size,
        get c() { return open.size ? '(log text)\n' : ''; },
        set c(text) {
          if (text !== '' && isFull(h)) throw new BOX.ShellError(FULL);
          if (text === '') open.size = 0;
          x.changed = true;
        },
      };
    };
    return {
      get,
      has: (path) => get(path) !== undefined,
      keys: () => Object.keys(h.files),
      values: () => Object.keys(h.files).map(view),
      delete(path) {
        if (!has(h.files, path)) return false;
        const f = h.files[path];
        if (path === HOST.helperPath(x.n)) halt(x, damage(x, `The team still uses ${path}. It only has the wrong rights.`));
        if (!f.mine && !isService(x, path)) halt(x, damage(x, `Deleting ${path} breaks something that depends on it.`));
        // A program that has the file open keeps the space until it closes it.
        const fds = h.procs.flatMap((p) => p.fds).filter((fd) => fd.path === path && !fd.deleted);
        moved.set(f, { path, fds, text: f.dir ? '' : textOf(x, path) });
        for (const fd of fds) Object.assign(fd, { deleted: true, size: f.size });
        delete h.files[path];
        if (!isPrivate(path)) x.changed = true;
        return true;
      },
      set(path, node) {
        const old = h.files[path];
        const from = node.file;
        if (old && !old.mine && old !== from) halt(x, notSimulated(`Replacing ${path}`));
        if (from) {
          const was = moved.get(from);
          for (const fd of was?.fds ?? []) { delete fd.size; Object.assign(fd, { path, deleted: false }); }
          if (was && !isService(x, path)) Object.assign(from, { mine: true, ...(from.dir ? {} : { text: was.text, raw: true, log: false }) });
          h.files[path] = from;
        } else {
          const size = node.t === 'd' ? 4096 : node.size >= 1e5 ? node.size : node.c.length;
          if (node.t !== 'd' && size && isFull(h)) throw new BOX.ShellError(FULL);
          const root = (name) => (name === 'lab' ? 'root' : name);
          h.files[path] = {
            mode: node.mode, size, owner: root(node.own), group: root(node.grp), mine: !isService(x, path),
            ...(node.t === 'd' ? { dir: true } : node.t === 'l' ? { link: node.c } : { text: node.c, raw: true }),
          };
        }
        if (!isPrivate(path)) x.changed = true;
      },
      [Symbol.iterator]: () => Object.keys(h.files).map((p) => [p, view(p)])[Symbol.iterator](),
    };
  }

  // Resolves /proc/<pid>/fd/<n> to the open file behind it.
  function openFile(h, path) {
    const m = path.match(/^\/proc\/(\d+)\/fd\/(\d+)$/);
    return m && h.procs.find((p) => p.pid === Number(m[1]))?.fds.find((f) => f.fd === Number(m[2]));
  }

  const childrenOf = (h, path) => {
    const base = path === '/' ? '/' : `${path}/`;
    return Object.keys(h.files).filter((p) => p !== '/' && p.startsWith(base) && !p.slice(base.length).includes('/')).sort();
  };

  // Only for what is not a plain directory: the open files of a process, and the session directory with its many files.
  function ls(x, args) {
    const { h } = x;
    const { opts, rest } = options(args);
    if (rest.length > 1) return null;
    const path = x.at(rest[0] ?? '.');
    const pid = path.match(/^\/proc\/(\d+)\/fd$/)?.[1];
    if (pid) {
      const p = h.procs.find((q) => q.pid === Number(pid));
      return p ? diag(['0 -> /dev/null', ...p.fds.map((f) => `${f.fd} -> ${f.path}${f.deleted ? ' (deleted)' : ''}`)].join('\n')) : null;
    }
    const count = has(h.files, path) && !opts.d ? h.files[path].entries : 0;
    if (!count) return null;
    const names = childrenOf(h, path).map((p) => p.slice(path.length + 1));
    names.push(opts.l ? '-rw------- 1 www www 0 sess_0a1f3c' : 'sess_0a1f3c', `... (${count} session files)`);
    return { ...diag(names.join('\n')), lines: names.length - 2 + count };
  }

  // The session files are only a number here, so names for them are read as "all of them". Other files go to the common rm.
  function rm(x, args) {
    const { h, n } = x;
    const { opts, rest } = options(args);
    const sessions = `/var/spool/${n.pkg}/sessions`;
    if ((opts.r || opts.R || opts.recursive) && rest.some((p) => x.at(p) === '/')) return fail("rm: it is dangerous to operate recursively on '/'\nrm: use --no-preserve-root to override this failsafe");
    if ((opts.r || opts.R || opts.recursive) && rest.some((p) => x.at(p) === '/var/log')) return damage(x, 'That deletes every log on the host.');
    if (rest.length !== 1 || !/^sess[\w]*\*$|^\*$/.test(rest[0].split('/').pop()) || x.at(rest[0].replace(/[^/]*$/, '') || '.') !== sessions || !has(h.files, sessions)) return null;
    if (h.files[sessions].entries > 100000) return fail('bash: /usr/bin/rm: Argument list too long', 126);
    h.files[sessions].entries = 0;
    return done();
  }

  function chmod(x, args) {
    const { b, h, n } = x;
    // A mode such as -x is an operand, so only known flags are options.
    const isFlag = (a) => /^(-[Rvcf]+|--(recursive|verbose|changes|silent|quiet|preserve-root))$/.test(a);
    const recursive = args.some((a) => isFlag(a) && /R|recursive/.test(a));
    const [spec, ...paths] = args.filter((a) => !isFlag(a));
    if (!spec) return fail('chmod: missing operand');
    if (!paths.length) return fail(`chmod: missing operand after '${spec}'`);
    return each(paths, (typed) => {
      const path = x.at(typed);
      if (applyMode({ mode: 0 }, spec) === null) return fail(`chmod: invalid mode: '${spec}'`);
      if (!has(h.files, path)) return fail(`chmod: cannot access '${typed}': No such file or directory`);
      const file = h.files[path];
      const next = applyMode(file, spec);
      if (file.mine) {
        for (const p of recursive ? BOX.tree(x.st, path) : [path]) h.files[p].mode = applyMode(h.files[p], spec);
        return plain(args.some((a) => /^-\w*v/.test(a)) ? `mode of '${typed}' changed to ${octal(next)}` : '');
      }
      if (recursive && file.dir) return damage(x, `A recursive mode change on ${path} gives directories, programs and secrets the same mode.`);
      if (next & 0o002 && !(next & 0o1000)) return damage(x, `Mode ${octal(next)} lets every user change ${path}.`);
      if (/^\/usr\/bin\/(passwd|sudo|su)$/.test(path) && !(next & 0o4000)) return damage(x, `${path} needs SUID, so ordinary users could no longer use it.`);
      if (['/etc/passwd', '/etc/group', '/etc/hosts', '/etc/os-release', '/etc/nsswitch.conf'].includes(path) && !(next & 0o004)) {
        return damage(x, `Ordinary programs need to read ${path}.`);
      }
      if (file.dir && (file.mode & 0o011) & ~next) return damage(x, `Without the execute bit, users cannot enter ${path}.`);
      if (path === HOST.binPath(n) && !(next & 0o100)) return damage(x, `${path} could no longer run.`);
      if (path === '/etc/shadow' && b.distroFamily === 'deb' && !(next & 0o040) && next !== 0o600 && next !== 0) return damage(x, 'Tools in the shadow group could no longer check passwords.');
      file.mode = next;
      return done(args.some((a) => /^-\w*v/.test(a)) ? `mode of '${path}' changed to ${octal(next)}` : '');
    });
  }

  function find(x, args) {
    const { h, n } = x;
    const typed = args[0] && !/^[-(!]/.test(args[0]) ? args[0] : '.';
    const start = x.at(typed);
    if (!has(h.files, start)) return fail(`find: '${typed}': No such file or directory`);
    const shown = (p) => (p === start ? typed : `${typed.replace(/\/$/, '')}/${p.slice(start === '/' ? 1 : start.length + 1)}`);
    const value = (flag) => (args.includes(flag) ? args[args.indexOf(flag) + 1] ?? '' : undefined);
    const known = ['-perm', '-type', '-name', '-size', '-user', '-xdev', '-mount', '-delete', '-exec', '-print', '-print0', '-ls', '-maxdepth', '-mtime', '-mmin', '-links', '-path'];
    const exec = args.indexOf('-exec');
    const tests = (exec < 0 ? args : args.slice(0, exec)).filter((a) => /^-[a-z]/.test(a) && !/^-[ugo]?[+=]/.test(a) && !/^-u[+=]?s$/.test(a));
    const odd = tests.find((a) => !known.includes(a));
    // The common find knows more tests, but not the many session files.
    if (args.some((a) => ['!', '(', '-o', '-or', '-not', '-a', '-and', '-iname', '-group', '-empty', '-mindepth'].includes(a)) || (args[1] && !args[1].startsWith('-') && !args[0].startsWith('-'))) return null;
    if (odd) return /^-(newer|nouser|nogroup|regex|inum|ok|execdir|atime|ctime|amin|cmin|prune|depth|printf)$/.test(odd) ? notSimulated(`find ${odd}`) : fail(`find: unknown predicate \`${odd}'`);
    const type = value('-type');
    const name = value('-name');
    const size = value('-size')?.match(/^([+-]?)(\d+)([ckMG]?)$/);
    const perm = value('-perm');
    const depth = value('-maxdepth');
    const user = value('-user');
    if (args.includes('-size') && !size) return fail(`find: invalid -size type \`${value('-size')}'`);
    let bits = null;
    if (perm !== undefined) {
      const spec = perm.replace(/^[-/]/, '');
      bits = applyMode({ mode: 0 }, spec);
      if (bits === null) return fail(`find: invalid mode '${perm}'`);
    }
    const nameRe = name !== undefined && new RegExp(`^${name.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.')}$`);
    const base = start === '/' ? '/' : `${start}/`;
    const hits = Object.keys(h.files).filter((p) => (p === start || p.startsWith(base))).filter((p) => {
      const f = h.files[p];
      if (type && type !== (f.dir ? 'd' : f.link !== undefined ? 'l' : f.dev ? 'c' : 'f')) return false;
      if (depth !== undefined && (p === start ? 0 : p.slice(base.length).split('/').length) > Number(depth)) return false;
      if (user !== undefined && f.owner !== user) return false;
      // Everything outside the session directory is new, so "older than" finds nothing there.
      if (/^\+/.test(value('-mtime') ?? value('-mmin') ?? '')) return false;
      if (nameRe && !nameRe.test(p.slice(p.lastIndexOf('/') + 1))) return false;
      if (bits !== null) {
        if (perm[0] === '-' ? (f.mode & bits) !== bits : perm[0] === '/' ? !(f.mode & bits) : f.mode !== bits) return false;
      }
      if (size) {
        const want = Number(size[2]) * ({ c: 1, k: 1024, M: 1024 ** 2, G: HOST.GB }[size[3]] ?? 512);
        if (size[1] === '+' ? f.size <= want : size[1] === '-' ? f.size >= want : f.size !== want) return false;
      }
      return true;
    }).sort();
    const sessions = `/var/spool/${n.pkg}/sessions`;
    const plainFiles = type !== 'd' && (!nameRe || nameRe.test('sess_0a1f3c')) && bits === null && !(size && size[1] === '+');
    const count = plainFiles && (sessions === start || sessions.startsWith(base)) ? h.files[sessions]?.entries || 0 : 0;

    const run = exec >= 0 ? args.slice(exec + 1).filter((a) => !['{}', '+', ';'].includes(a)) : null;
    if (exec >= 0 && !['+', ';'].includes(args[args.length - 1])) return fail("find: missing argument to `-exec'");
    if (args.includes('-delete') || run?.[0] === 'rm') return deleteFound(x, hits, sessions, count);
    if (run) {
      const cmd = args.slice(exec + 1, args.length - 1);
      const calls = args[args.length - 1] === '+' ? (hits.length ? [cmd.flatMap((w) => (w === '{}' ? hits.map(shown) : [w]))] : []) : hits.map((p) => cmd.map((w) => w.replaceAll('{}', shown(p))));
      const raw = { out: '', err: '', code: 0 };
      for (const call of calls) {
        const r = BOX.invoke(x.st, call, '');
        raw.out += r.out;
        raw.err += r.err;
        if (x.stop) break;
      }
      return { raw };
    }
    const out = args.includes('-ls') ? hits.map((p) => `${modeString(h.files[p])} ${h.files[p].owner} ${h.files[p].size} ${shown(p)}`) : hits.map(shown);
    if (count) out.push(`${shown(sessions)}/sess_0a1f3c`, `... (${count} session files)`);
    return { ...diag(out.join('\n')), lines: hits.length + count, found: { hits, sessions, count } };
  }

  function deleteFound(x, hits, sessions, count) {
    // Directories go last, so that they are empty by then.
    for (const p of [...hits].reverse()) if (!x.h.files[p].dir || hits.length > 1) x.st.fs.delete(p);
    if (count) x.h.files[sessions].entries = 0;
    return done();
  }

  function du(x, args) {
    const { h } = x;
    const { opts, rest } = options(args, ['d', 'max-depth']);
    const depth = opts.s ? 0 : Number(opts.d ?? opts['max-depth'] ?? 9);
    return each(rest.length ? rest : ['.'], (raw) => {
      const roots = [x.at(raw)];
      if (!has(h.files, roots[0])) return fail(`du: cannot access '${raw}': No such file or directory`);
      const total = (dirPath) => Object.keys(h.files).filter((p) => p === dirPath || p.startsWith(dirPath === '/' ? '/' : `${dirPath}/`))
        .reduce((sum, p) => sum + (opts.inodes ? 1 + (h.files[p].entries || 0) : h.files[p].size), 0);
      const level = (p, root) => (p === root ? 0 : p.slice(root === '/' ? 1 : root.length + 1).split('/').length);
      const lines = roots.flatMap((root) => Object.keys(h.files)
        .filter((p) => p === root || (p.startsWith(root === '/' ? '/' : `${root}/`) && (h.files[p].dir || opts.a) && level(p, root) <= depth))
        .sort((p, q) => (p === root ? 1 : q === root ? -1 : p < q ? 1 : -1))
        .map((p) => `${opts.inodes ? total(p) : opts.h ? human(total(p)) : Math.ceil(total(p) / 1024)}\t${p === root ? raw : `${raw.replace(/\/$/, '')}/${p.slice(root === '/' ? 1 : root.length + 1)}`}`));
      return diag(lines.join('\n'));
    });
  }

  function df(x, args) {
    const { h } = x;
    const head = (cols) => `Filesystem      ${cols} Mounted on`;
    if (args.some((a) => /^-\w*i/.test(a) || a === '--inodes')) {
      const used = HOST.inodesUsed(h);
      return diag(`${head('Inodes   IUsed   IFree IUse%')}\n/dev/vda1      ${HOST.INODES} ${String(used).padStart(7)} ${String(HOST.INODES - used).padStart(7)} ${String(Math.ceil((used / HOST.INODES) * 100)).padStart(4)}% /`);
    }
    const used = HOST.diskUsed(h);
    return diag(`${head(' Size  Used Avail Use%')}\n/dev/vda1        40G ${human(used).padStart(5)} ${human(HOST.DISK_SIZE - used).padStart(5)} ${String(Math.ceil((used / HOST.DISK_SIZE) * 100)).padStart(3)}% /`);
  }

  function lsof(x, args) {
    const rows = [];
    const pid = args.includes('-p') ? Number(args[args.indexOf('-p') + 1]) : null;
    const path = args.find((a) => a.startsWith('/'));
    const onlyDeleted = args.includes('+L1');
    for (const p of x.h.procs) {
      for (const f of p.fds) {
        if ((onlyDeleted && !f.deleted) || (pid && p.pid !== pid) || (path && !f.path.startsWith(clean(path)))) continue;
        const size = f.deleted ? f.size : x.h.files[f.path]?.size ?? 0;
        rows.push(`${p.name.slice(0, 10).padEnd(10)} ${String(p.pid).padEnd(5)} ${p.user.padEnd(4)} ${f.fd}w  REG  253,1 ${String(size).padStart(11)} ${f.deleted ? 0 : 1}  ${f.path}${f.deleted ? ' (deleted)' : ''}`);
      }
    }
    return rows.length ? diag(`COMMAND    PID   USER FD  TYPE DEVICE   SIZE/OFF NLINK NAME\n${rows.join('\n')}`) : { ...diag('(no output)'), exitCode: 1 };
  }

  // ---- Services -------------------------------------------------------------

  const SYSTEMCTL_READ = ['status', 'list-units', 'list-unit-files', 'cat', 'show', 'is-active', 'is-enabled', 'is-failed', 'list-dependencies', 'list-sockets', 'list-timers'];
  const SYSTEMCTL_WRITE = ['mask', 'unmask', 'enable', 'disable', 'start', 'stop', 'restart', 'try-restart', 'reload', 'kill'];
  // Rocky 9 and Debian 12 ship systemd 252, Ubuntu 24.04 has 255 and Fedora 41 has 256. Their wording differs a little.
  const linkMade = (b, link, target) => (b.distroId === 'fedora-41' ? `Created symlink '${link}' → '${target}'.` : `Created symlink ${link} → ${target}.`);
  const linkGone = (b, link) => (b.distroId === 'fedora-41' ? `Removed '${link}'.` : `Removed "${link}".`);
  const wantsDir = (name) => `/etc/systemd/system/${name.endsWith('.socket') ? 'sockets' : name.endsWith('.timer') ? 'timers' : 'multi-user'}.target.wants`;
  const stillTriggered = (b, name, trigger) => (['ubuntu-24.04', 'fedora-41'].includes(b.distroId)
    ? `Stopping '${name}', but its triggering units are still active:\n${trigger}`
    : `Warning: Stopping ${name}, but it can still be activated by:\n  ${trigger}`);

  const enabledWord = (u) => (u.masked ? 'masked' : u.enabled ? 'enabled' : 'disabled');

  function unitName(x, raw) {
    const name = /\.(service|socket|target|timer|mount)$/.test(raw) ? raw : `${raw}.service`;
    // Debian and Ubuntu call the unit ssh, and accept sshd as an alias.
    return name === 'sshd.service' && x.b.distroFamily === 'deb' ? 'ssh.service' : name;
  }

  function unitStatus(x, name) {
    const u = x.h.units[name];
    const mark = u.active === 'failed' ? '×' : u.active === 'active' ? '●' : '○';
    const state = u.active === 'failed' ? 'failed (Result: exit-code)' : u.active === 'active' ? `active (${name.endsWith('.service') ? 'running' : name.endsWith('.timer') ? 'waiting' : 'listening'})` : 'inactive (dead)';
    const t = u.trigger && x.h.units[u.trigger];
    return [u.masked ? `${mark} ${name}` : `${mark} ${name} - ${u.desc}`,
      `     Loaded: ${u.masked ? `masked (Reason: Unit ${name} is masked.)` : `loaded (/usr/lib/systemd/system/${name}; ${enabledWord(u)})`}`,
      `     Active: ${state}`,
      ...(t ? [`TriggeredBy: ${t.active === 'active' ? '●' : '○'} ${u.trigger}`] : []),
      ...(u.triggers ? [`   Triggers: ● ${u.triggers}`] : []),
      ...(u.pid && u.active === 'active' ? [`   Main PID: ${u.pid}`] : []),
    ].join('\n');
  }

  function systemctl(x, args) {
    const { b, h, n } = x;
    const { opts, rest } = options(args, ['t', 'type', 'p', 'property', 'n', 'lines', 's', 'signal', 'state']);
    const verb = rest[0] || 'list-units';
    const names = rest.slice(1).map((r) => unitName(x, r));
    const all = Object.keys(h.units);

    if (SYSTEMCTL_READ.includes(verb)) {
      const unknown = names.find((u) => !has(h.units, u));
      if (unknown && (verb === 'is-active' || verb === 'is-failed')) return { ...diag('inactive'), exitCode: 4 };
      if (unknown && verb === 'is-enabled' && ['ubuntu-24.04', 'fedora-41'].includes(b.distroId)) return { ...diag('not-found'), exitCode: 4 };
      if (unknown) return fail(verb === 'is-enabled' ? `Failed to get unit file state for ${unknown}: No such file or directory` : `Unit ${unknown} could not be found.`, verb === 'is-enabled' ? 1 : 4);
      if (verb === 'is-active' || verb === 'is-enabled' || verb === 'is-failed') {
        if (!names.length) return fail('Too few arguments.');
        const words = names.map((u) => (verb === 'is-enabled' ? enabledWord(h.units[u]) : h.units[u].active));
        const good = verb === 'is-enabled' ? 'enabled' : verb === 'is-failed' ? 'failed' : 'active';
        return { ...diag(words.join('\n')), exitCode: words.includes(good) ? 0 : verb === 'is-active' ? 3 : 1 };
      }
      if (verb === 'cat' && names.length) return diag(names.map((u) => `# /usr/lib/systemd/system/${u}\n[Unit]\nDescription=${h.units[u].desc}`).join('\n\n'));
      if (names.length) return { ...diag(names.map((u) => unitStatus(x, u)).join('\n\n')), exitCode: names.some((u) => h.units[u].active !== 'active') ? 3 : 0 };
      const failed = all.filter((u) => h.units[u].active === 'failed');
      if (verb === 'status' && !opts.failed) return diag(`● ${b.id}\n    State: ${failed.length ? 'degraded' : 'running'}\n   Failed: ${failed.length} units`);
      const kind = opts.t || opts.type || (verb === 'list-timers' ? 'timer' : verb === 'list-sockets' ? 'socket' : '');
      const onlyFailed = opts.failed || opts.state === 'failed';
      const shown = all.filter((u) => (!kind || u.endsWith(`.${kind}`)) && (!onlyFailed || h.units[u].active === 'failed')
        && (opts.a || opts.all || opts.failed || verb !== 'list-units' || h.units[u].active !== 'inactive'));
      if (!shown.length) return diag('0 units listed.');
      return diag(shown.map((u) => `${u.padEnd(30)} ${verb === 'list-unit-files' ? enabledWord(h.units[u]) : h.units[u].active.padEnd(8)}${h.units[u].triggers ? ` -> ${h.units[u].triggers}` : ''}`).join('\n'));
    }
    if (verb === 'daemon-reload' || verb === 'reset-failed') return plain();
    if (!SYSTEMCTL_WRITE.includes(verb)) {
      return ['isolate', 'get-default', 'set-default', 'reboot', 'poweroff', 'rescue', 'edit', 'emergency', 'halt'].includes(verb)
        ? notSimulated(`systemctl ${verb}`) : fail(`Unknown command verb '${verb}'.`);
    }
    if (!names.length) return fail('Too few arguments.');
    const unknown = names.find((u) => !has(h.units, u));
    if (unknown && verb === 'mask') return fail(`Unit ${unknown} does not exist, proceeding anyway.\n[LAB] The real command makes the link all the same. Check the name: no such unit is on this host.`);
    if (unknown && ['enable', 'disable', 'unmask'].includes(verb)) return fail(`Failed to ${verb} unit: Unit file ${unknown} does not exist.`);
    if (unknown) return fail(`Failed to ${verb} ${unknown}: Unit ${unknown} not ${verb === 'stop' || verb === 'kill' ? 'loaded' : 'found'}.`, 5);

    const own = `${n.pkg}.service`;
    const listener = META.LISTENERS[n.listener].unit;
    const takesDown = ['mask', 'disable', 'stop', 'kill'].includes(verb);
    return each(names, (name) => {
      const u = h.units[name];
      const retired = Boolean(u.trigger || u.triggers) || name === listener;
      if (takesDown && !retired) {
        // The time service may be off already, and turning an unneeded thing off twice is harmless.
        if (u.active !== 'active' && !u.enabled && verb !== 'mask') return plain();
        return damage(x, `${name} is needed on this host, and that command takes it down.`);
      }
      if (u.trigger && verb === 'disable') {
        return damage(x, `${name} has no boot link to remove. ${u.trigger} is what starts it.`);
      }
      const start = () => {
        if (u.masked) return fail(`Failed to ${verb} ${name}: Unit ${name} is masked.`);
        if (u.trigger) return fail(`Job for ${name} failed because the control process exited with error code.`);
        if (name === own) {
          if (h.pkg.file !== 'ok') return fail(`Job for ${name} failed because the control process exited with error code.`);
          HOST.startService(h, n, u.active === 'active' ? 40 : 0);
        }
        u.active = 'active';
        if (name === HOST.timeUnit(b)) h.drift = 0;
        return done();
      };
      const wants = `${wantsDir(name)}/${name}`;
      const links = (made) => (made ? linkMade(b, wants, `/usr/lib/systemd/system/${name}`) : linkGone(b, wants));
      switch (verb) {
        case 'mask':
          u.masked = true;
          if (opts.now) u.active = 'inactive';
          return done(linkMade(b, `/etc/systemd/system/${name}`, '/dev/null'));
        case 'unmask':
          u.masked = false;
          return done(linkGone(b, `/etc/systemd/system/${name}`));
        case 'enable': {
          if (u.masked) return fail(`Failed to enable unit: Unit file /etc/systemd/system/${name} is masked.`);
          const out = u.enabled ? '' : links(true);
          u.enabled = true;
          if (!opts.now) return done(out);
          const r = start();
          return { ...r, out: [out, r.out].filter(Boolean).join('\n') };
        }
        case 'disable': {
          const out = u.enabled ? links(false) : '';
          u.enabled = false;
          if (opts.now) u.active = 'inactive';
          return done(out);
        }
        case 'stop': case 'kill':
          if (u.trigger && u.active !== 'active') return done(h.units[u.trigger].active === 'active' ? stillTriggered(b, name, u.trigger) : '');
          u.active = 'inactive';
          return done();
        case 'reload':
          if (name === own) return signalled(x, 'HUP', h.procs.find((p) => p.role === 'master'));
          return plain();
        case 'try-restart':
          return u.active === 'active' ? start() : plain();
        default:
          return start();
      }
    });
  }

  function journalctl(x, args) {
    const { opts, rest, missing } = options(args, ['u', 'unit', 'p', 'priority', 'n', 'lines', 'S', 'since', 'U', 'until', 'g', 'grep']);
    if (missing.length) return fail(`journalctl: option requires an argument -- '${missing[0]}'`);
    if (rest.length) return fail(`Failed to add match '${rest[0]}': Invalid argument`);
    let lines = journalLines(x);
    const name = opts.u ?? opts.unit;
    if (name !== undefined) lines = lines.filter((l) => l.includes(String(name).replace(/\.service$/, '')));
    const n = Number(opts.n ?? opts.lines);
    if (n) lines = lines.slice(-n);
    return diag(lines.join('\n') || '-- No entries --');
  }

  // ---- Packages -------------------------------------------------------------

  const PKG_FAMILY = { apt: 'deb', 'apt-get': 'deb', 'apt-cache': 'deb', dpkg: 'deb', dnf: 'rhel', yum: 'rhel', zypper: 'suse' };

  function packages(x, name, args) {
    const { b, h, n } = x;
    const family = PKG_FAMILY[name];
    if (name === 'rpm' ? b.distroFamily === 'deb' : family !== b.distroFamily) {
      const text = `bash: ${name}: command not found`;
      const changes = args.some((a) => /^(install|reinstall|in|remove|update|upgrade)$/.test(a));
      if (b.fault === 'K2' && family && changes) {
        const actionId = META.FAULT_CATALOG.K2.actions.find((a) => a.family === family).id;
        return { kind: 'action', actionId, text, reason: `${b.distroName} does not have ${name}. Check which package tools a distro uses first.`, bad: true };
      }
      return fail(text, 127);
    }
    const low = name === 'dpkg' || name === 'rpm';
    const { opts, rest } = options(args, low ? [] : ['t', 'c', 'o', 'repo']);
    const bin = HOST.binPath(n);
    const isOurs = (p) => p === n.pkg;
    const broken = h.pkg.file !== 'ok';
    const version = `2.4.1-1${b.distroFamily === 'deb' ? '' : '.x86_64'}`;
    const dpkgCheck = opts.V || opts.verify;
    const notInstalled = (p) => (name === 'dpkg' ? (dpkgCheck ? `dpkg: package '${p}' is not installed` : `dpkg-query: no packages found matching ${p}`) : name === 'rpm' ? `package ${p} is not installed` : family === 'suse' ? `No provider of '${p}' found.` : family === 'rhel' ? `No match for argument: ${p}\nError: No packages marked for removal.` : `E: Unable to locate package ${p}`);

    if (low) {
      const target = rest[0];
      const owner = target?.startsWith('/') ? target === bin : isOurs(target) && h.pkg.installed;
      if (opts.r || opts.P || opts.e || opts.remove || opts.purge || opts.erase) {
        return isOurs(target) && h.pkg.installed ? damage(x, `That uninstalls ${n.pkg}, which this host needs.`) : fail(notInstalled(target ?? ''));
      }
      if (opts.V || opts.verify) {
        if (target && !(isOurs(target) && h.pkg.installed)) return fail(notInstalled(target));
        if (!h.pkg.installed || !broken) return plain();
        const flags = h.pkg.file === 'missing' ? 'missing    ' : name === 'rpm' ? 'S.5....T.   ' : '??5??????  ';
        return { ...diag(`${flags} ${bin}`), exitCode: 1 };
      }
      const query = name === 'dpkg' ? ['S', 'l', 'L', 's', 'search', 'list', 'listfiles', 'status'] : ['q', 'query'];
      if (!query.some((q) => opts[q])) return notSimulated(`That ${name} operation`);
      if (name === 'rpm' && opts.a) return diag(['bash-5.1.8', 'openssh-server-8.7', ...(h.pkg.installed ? [`${n.pkg}-${version}`] : []), 'systemd-252'].join('\n'));
      if (!target) return name === 'dpkg' && opts.l ? diag(`ii  bash  5.2  amd64${h.pkg.installed ? `\nii  ${n.pkg}  ${version}  amd64` : ''}\nii  systemd  252  amd64`) : fail(name === 'dpkg' ? 'dpkg-query: error: this command needs an argument' : 'rpm: no arguments given for query');
      if (!owner) return fail(target.startsWith('/') ? (name === 'dpkg' ? `dpkg-query: no path found matching pattern ${target}` : (has(h.files, target) ? `file ${target} is not owned by any package` : `error: file ${target}: No such file or directory`)) : notInstalled(target));
      if (opts.L || opts.listfiles || (name === 'rpm' && opts.l)) return diag(bin);
      if (opts.S || opts.search) return diag(`${n.pkg}: ${bin}`);
      if (opts.s || opts.status) return diag(`Package: ${n.pkg}\nStatus: install ok installed\nVersion: ${version}`);
      return diag(name === 'dpkg' ? `ii  ${n.pkg}  ${version}  amd64` : `${n.pkg}-${version}`);
    }

    const verb = rest[0];
    const pkgs = rest.slice(1);
    if (!verb) return fail(`${name}: missing command`);
    if (['search', 'se', 'show', 'info', 'if', 'list', 'policy', 'repolist', 'lr', 'repos', 'provides', 'wp'].includes(verb)) {
      if (pkgs.length && !pkgs.some((p) => isOurs(p) || p === bin)) return fail(`${name}: no matches found for ${pkgs[0]}`);
      return diag(`${n.pkg}  ${version}  ${h.pkg.installed ? 'installed' : 'available'}`);
    }
    if (['remove', 'purge', 'erase', 'rm'].includes(verb)) {
      if (pkgs.some(isOurs) && h.pkg.installed) return damage(x, `That uninstalls ${n.pkg}, which this host needs.`);
      if (family === 'deb' && pkgs.some(isOurs)) return info(`Package '${n.pkg}' is not installed, so not removed`);
      return pkgs.length ? fail(notInstalled(pkgs[0])) : fail(`${name} ${verb}: no package named`);
    }
    if (['update', 'refresh', 'ref', 'makecache', 'check-update', 'clean', 'autoremove'].includes(verb) && !pkgs.length) return info(name === 'zypper' ? 'All repositories have been refreshed.' : 'Reading package lists... Done');
    if (['upgrade', 'update', 'full-upgrade', 'dist-upgrade', 'up', 'dup'].includes(verb)) return info('Nothing to do. All packages are up to date.');
    if (!['install', 'in', 'reinstall'].includes(verb)) return fail(family === 'deb' ? `E: Invalid operation ${verb}` : family === 'suse' ? `Unknown command '${verb}'` : `No such command: ${verb}. Please use /usr/bin/${name} --help`, family === 'deb' ? 100 : 1);
    if (!pkgs.length) return fail(`${name} ${verb}: no package named`);
    const other = pkgs.find((p) => !isOurs(p));
    if (other) return fail(name === 'apt' || name === 'apt-get' ? `E: Unable to locate package ${other}` : family === 'suse' ? `'${other}' not found in package names. Trying capabilities.\nNo provider of '${other}' found.` : `No match for argument: ${other}\nError: Unable to find a match: ${other}`, family === 'deb' ? 100 : family === 'suse' ? 104 : 1);
    // apt installs a missing package here. dnf refuses.
    if (verb === 'reinstall' && !h.pkg.installed && family === 'rhel') return fail(`Package ${n.pkg} available, but not installed.\nError: No packages marked for reinstall.`);
    const forced = verb === 'reinstall' ? name !== 'zypper' : name === 'zypper' ? opts.f || opts.force : opts.reinstall;
    if (verb === 'reinstall' && !forced) return fail("Unknown command 'reinstall'");
    if (h.pkg.installed && !forced) return info(family === 'deb' ? `${n.pkg} is already the newest version (${version}).` : family === 'suse' ? `'${n.pkg}' is already installed.\nNothing to do.` : `Package ${n.pkg}-${version} is already installed.\nNothing to do.`);
    const verbing = h.pkg.installed ? 'Reinstalling' : 'Installing';
    h.pkg = { installed: true, file: 'ok' };
    h.files[bin] = { mode: 0o755, size: 1843200, owner: 'root', group: 'root' };
    h.units[`${n.pkg}.service`] ||= { desc: n.pkg, active: 'inactive', enabled: true, masked: false };
    HOST.startService(h, n, 40);
    return done(family === 'deb' ? `Unpacking ${n.pkg} (${version}) ...\nSetting up ${n.pkg} (${version}) ...` : `${verbing}: ${n.pkg}-${version}\nComplete!`);
  }

  // ---- Processes ------------------------------------------------------------

  const SIGNALS = { 0: 'TEST', 1: 'HUP', 2: 'INT', 3: 'QUIT', 9: 'KILL', 10: 'USR1', 12: 'USR2', 15: 'TERM', 17: 'CHLD', 18: 'CONT', 19: 'STOP' };
  function signalName(raw) {
    const s = String(raw).toUpperCase().replace(/^SIG/, '');
    if (/^\d+$/.test(s)) return has(SIGNALS, s) ? SIGNALS[s] : null;
    return Object.values(SIGNALS).includes(s) && s !== 'TEST' ? s : null;
  }

  function signalled(x, sig, p) {
    const { h, n } = x;
    if (sig === 'TEST' || p.stat === 'Z' || p.pid === 1) return plain();
    const ends = ['TERM', 'INT', 'QUIT', 'KILL'].includes(sig);
    if (p.role === 'job') {
      if (ends || sig === 'STOP') return damage(x, 'That stops the nightly backup, which must finish.');
      return plain();
    }
    if (!p.role) return ends || sig === 'STOP' ? damage(x, `${p.name} is healthy, and this host needs it.`) : plain();
    if (sig === 'KILL') return damage(x, `SIGKILL cannot be caught, so ${n.pkg} (PID ${p.pid}) had no chance to save its work.`);
    if (sig === 'STOP') return damage(x, `That freezes ${n.pkg}.`);
    if (ends) {
      // systemd restarts the parent, and the parent restarts its worker.
      if (p.role === 'master') HOST.startService(h, n, 40);
      else {
        const zombies = h.procs.filter((q) => q.stat === 'Z');
        const master = h.procs.find((q) => q.role === 'master');
        HOST.startService(h, n);
        h.procs.find((q) => q.role === 'master').pid = master.pid;
        Object.assign(HOST.worker(h), { pid: p.pid + 9, ppid: master.pid });
        h.units[`${n.pkg}.service`].pid = master.pid;
        h.procs.push(...zombies);
      }
      return done();
    }
    // On SIGHUP the service reopens its logs, as many daemons do.
    if (sig === 'HUP') {
      const w = HOST.worker(h);
      if (w && !w.stuck) {
        w.fds = [{ fd: w.fds[0].fd, path: `/var/log/${n.pkg}/access.log` }];
        return done();
      }
    }
    return plain();
  }

  function kill(x, args) {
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
    if (!pids.length) return fail('kill: usage: kill [-s sigspec | -n signum | -sigspec] pid | jobspec ... or kill -l [sigspec]', 2);
    return each(pids, (raw) => {
      if (!/^\d+$/.test(raw)) return fail(`bash: kill: ${raw}: arguments must be process or job IDs`);
      const p = x.h.procs.find((q) => q.pid === Number(raw));
      return p ? signalled(x, sig, p) : fail(`bash: kill: (${raw}) - No such process`);
    });
  }

  function killByName(x, name, args) {
    let sig = 'TERM';
    const names = [];
    for (let i = 0; i < args.length; i++) {
      const a = args[i];
      if (a === '-s' || a === '--signal') sig = signalName(args[++i] ?? '');
      else if (/^-(\d+|(SIG)?[A-Z]{3,}\d?)$/.test(a)) sig = signalName(a.slice(1));
      else if (!a.startsWith('-')) names.push(a);
      if (!sig) return fail(`${name}: unknown signal`);
    }
    if (!names.length) return fail(name === 'pkill' ? 'pkill: no matching criteria specified' : 'Usage: killall [OPTION]... [--] NAME...', 2);
    const match = (p) => (name === 'killall' ? p.name === names[0] : p.name.includes(names[0]));
    const found = x.h.procs.filter(match);
    if (!found.length) return name === 'pkill' ? { ...plain(), exitCode: 1 } : fail(`${names[0]}: no process found`);
    // The parent restarts everything below it, so one signal to it covers the group.
    return each([found.find((p) => p.role === 'master') || found[0]], (p) => signalled(x, sig, p));
  }

  function renice(x, args) {
    const { opts, rest, missing } = options(args.map((a, i) => (i === 0 && /^-\d+$/.test(a) ? ` ${a}` : a)), ['n', 'p', 'priority', 'pid', 'u', 'g']);
    if (opts.u || opts.g) return notSimulated('renice by user or group');
    if (missing.length) return fail(`renice: option requires an argument -- '${missing[0]}'`);
    const words = rest.map((a) => a.trim());
    const value = opts.n ?? opts.priority ?? words.shift();
    const pids = [opts.p ?? opts.pid, ...words].filter((a) => a !== undefined);
    if (value === undefined || !pids.length) return fail('renice: not enough arguments');
    if (!/^[-+]?\d+$/.test(value)) return fail(`renice: invalid priority '${value}'`);
    return each(pids, (raw) => {
      const p = x.h.procs.find((q) => q.pid === Number(raw));
      if (!p) return fail(`renice: failed to get priority for ${raw} (process ID): No such process`);
      const old = p.ni;
      p.ni = Math.max(-20, Math.min(19, Number(value)));
      return done(`${p.pid} (process ID) old priority ${old}, new priority ${p.ni}`);
    });
  }

  const PS_COLUMNS = {
    pid: ['PID', (p) => p.pid], ppid: ['PPID', (p) => p.ppid], user: ['USER', (p) => p.user], ni: ['NI', (p) => p.ni], stat: ['STAT', (p) => p.stat],
    '%cpu': ['%CPU', (p) => p.cpu], '%mem': ['%MEM', (p) => p.mem], comm: ['COMMAND', (p) => p.name], cmd: ['CMD', (p) => p.cmd], args: ['COMMAND', (p) => p.cmd],
  };
  const PS_ALIAS = { nice: 'ni', state: 'stat', s: 'stat', pcpu: '%cpu', pmem: '%mem', uname: 'user', command: 'args' };
  function processTable(procs, columns) {
    const rows = [columns.map((c) => PS_COLUMNS[c][0]), ...procs.map((p) => columns.map((c) => String(PS_COLUMNS[c][1](p))))];
    const width = columns.map((_, i) => Math.max(...rows.map((r) => r[i].length)));
    return rows.map((r) => r.map((cell, i) => (i === r.length - 1 ? cell : /^(USER|STAT|COMMAND|CMD)$/.test(rows[0][i]) ? cell.padEnd(width[i]) : cell.padStart(width[i]))).join(' ')).join('\n');
  }

  function ps(x, args) {
    let procs = [...x.h.procs].sort((p, q) => p.pid - q.pid);
    const sort = args.map((a) => a.match(/^--sort=?(-?)(.+)$/)).find(Boolean);
    const pid = args.findIndex((a) => /^-?p$/.test(a));
    if (pid >= 0 && args[pid + 1]) procs = procs.filter((p) => args[pid + 1].split(',').includes(String(p.pid)));
    if (sort) {
      const key = PS_ALIAS[sort[2]] || sort[2];
      if (!has(PS_COLUMNS, key)) return fail(`error: unknown sort specifier`);
      procs.sort((p, q) => (sort[1] ? -1 : 1) * (PS_COLUMNS[key][1](p) - PS_COLUMNS[key][1](q)));
    }
    const at = args.findIndex((a) => /^-?\w*o$/.test(a));
    if (at >= 0) {
      const columns = (args[at + 1] || '').split(',').map((c) => PS_ALIAS[c] || c);
      const bad = columns.find((c) => !has(PS_COLUMNS, c));
      return bad !== undefined ? fail(`error: unknown user-defined format specifier "${bad}"`) : diag(processTable(procs, columns));
    }
    const flags = args.filter((a) => !a.startsWith('--')).join('');
    if (/l/.test(flags)) return diag(processTable(procs, ['user', 'pid', 'ppid', 'ni', 'stat', 'cmd']));
    if (/f/.test(flags) && !/u/.test(flags)) return diag(processTable(procs, ['user', 'pid', 'ppid', 'cmd']));
    if (!args.length) return diag('  PID TTY      CMD\n 2210 pts/0    bash\n 2391 pts/0    ps');
    return diag(processTable(procs, ['user', 'pid', '%cpu', '%mem', 'stat', 'args']));
  }

  function load(h) {
    const busy = h.procs.reduce((sum, p) => sum + p.cpu * (p.ni >= 5 ? 0.2 : 1), 0) / 100;
    return `load average: ${(busy * 4 + 0.05).toFixed(2)}, ${(busy * 3.6 + 0.05).toFixed(2)}, ${(busy * 2.9 + 0.05).toFixed(2)}`;
  }

  // ---- Users and groups -----------------------------------------------------

  function wrongAdminGroup(x, tool, user, groups) {
    const { b, h, n } = x;
    const other = b.adminGroup === 'sudo' ? 'wheel' : 'sudo';
    if (!groups.includes(other) || has(h.groups, other)) return null;
    const text = `${tool}: group '${other}' does not exist`;
    if (b.fault !== 'K5' || user !== n.user) return fail(text, 6);
    const actionId = META.FAULT_CATALOG.K5.actions.find((a) => a.families && !a.families.includes(b.distroFamily)).id;
    return { kind: 'action', actionId, text, reason: `${b.distroName} has no ${other} group. Check which group gives admin rights there.`, bad: true };
  }

  const groupsOf = (h, user) => Object.keys(h.groups).filter((g) => h.groups[g].includes(user));

  function setGroups(x, tool, user, groups, append) {
    const { b, h } = x;
    const wrong = wrongAdminGroup(x, tool, user, groups);
    if (wrong) return wrong;
    const unknown = groups.find((g) => !has(h.groups, g));
    if (unknown !== undefined) return fail(`${tool}: group '${unknown}' does not exist`, 6);
    const lost = append ? [] : groupsOf(h, user).filter((g) => !groups.includes(g));
    if (lost.length) return damage(x, `Without -a, ${user} loses the groups that are not in the list: ${lost.join(', ')}.`);
    if (groups.includes(b.adminGroup) && user === 'nobody') return damage(x, 'That gives nobody, the account for untrusted services, admin rights.');
    for (const g of groups) if (!h.groups[g].includes(user)) h.groups[g].push(user);
    return done();
  }

  function usermod(x, args) {
    const { h } = x;
    const { opts, rest, missing } = options(args, ['G', 'groups', 'g', 'gid', 's', 'shell', 'd', 'home', 'c', 'comment', 'l', 'login', 'u', 'uid', 'e', 'f', 'p']);
    if (missing.length) return fail(`usermod: option requires an argument -- '${missing[0]}'`, 2);
    const groups = opts.G ?? opts.groups;
    if ((opts.a || opts.append) && groups === undefined) return fail('usermod: -a flag is only allowed with the -G flag', 2);
    if (rest.length !== 1) return fail('Usage: usermod [options] LOGIN', 2);
    const user = rest[0];
    if (!has(h.users, user)) return fail(`usermod: user '${user}' does not exist`, 6);
    const lock = opts.L || opts.lock;
    const unlock = opts.U || opts.unlock;
    if (groups === undefined && !lock && !unlock) return notSimulated('That usermod option');
    if (groups !== undefined) {
      const r = setGroups(x, 'usermod', user, String(groups).split(','), opts.a || opts.append);
      if (r.exitCode || r.bad) return r;
    }
    return lock || unlock ? setLock(x, user, Boolean(lock)) : done();
  }

  function setLock(x, user, locked, out = '') {
    if (locked) return damage(x, `That locks ${user} out of this host.`);
    x.h.users[user].locked = false;
    return done(out);
  }

  function passwd(x, args) {
    const { opts, rest } = options(args, ['n', 'x', 'w', 'i']);
    const user = rest[0] || 'root';
    if (!has(x.h.users, user)) return fail(`passwd: user '${user}' does not exist`);
    if (opts.S || opts.status) {
      const { locked } = x.h.users[user];
      // RHEL 9 has its own passwd. Fedora 41, SUSE, Debian and Ubuntu use the one from shadow-utils.
      return diag(x.b.distroId === 'rocky-9'
        ? `${user} ${locked ? 'LK' : 'PS'} 2025-12-13 0 99999 7 -1 (${locked ? 'Password locked.' : 'Password set, SHA512 crypt.'})`
        : `${user} ${locked ? 'L' : 'P'} 2025-12-13 0 99999 7 -1`);
    }
    if (opts.u || opts.unlock) return setLock(x, user, false, x.b.distroId === 'rocky-9' ? `Unlocking password for user ${user}.\npasswd: Success` : 'passwd: password changed.');
    if (opts.l || opts.lock) return setLock(x, user, true);
    if (opts.d || opts.delete) return damage(x, `A blank password lets anyone log in as ${user}.`);
    return notSimulated('Typing a new password');
  }

  // RHEL and SUSE set HOME_MODE 0700, Ubuntu 0750. Debian 12 leaves useradd at 0755, but its adduser uses 0700.
  const homeMode = (b, tool) => (b.distroId === 'ubuntu-24.04' ? 0o750 : b.distroId === 'debian-12' && tool === 'useradd' ? 0o755 : 0o700);

  function useradd(x, args, tool = 'useradd') {
    const { b, h } = x;
    const { opts, rest, missing } = options(args, ['G', 'groups', 'g', 'gid', 's', 'shell', 'd', 'home-dir', 'c', 'comment', 'u', 'uid', 'e', 'f', 'k', 'p']);
    if (missing.length) return fail(`${tool}: option requires an argument -- '${missing[0]}'`, 2);
    if (rest.length !== 1) return fail(`Usage: ${tool} [options] LOGIN`, 2);
    const user = rest[0];
    if (!/^[a-z_][a-z0-9_-]*$/.test(user)) return fail(`${tool}: invalid user name '${user}'`, 3);
    if (has(h.users, user)) return fail(`${tool}: user '${user}' already exists`, 9);
    const groups = opts.G ?? opts.groups;
    if (groups !== undefined) {
      const r = setGroups(x, tool, user, String(groups).split(','), true);
      if (r.exitCode || r.bad) return r;
    }
    // useradd leaves the password unset, so nobody can log in with one yet. SSH keys still work.
    h.users[user] = { uid: 1005 + Object.keys(h.users).length, shell: opts.s ?? opts.shell ?? (b.distroFamily === 'deb' && tool === 'useradd' ? '/bin/sh' : '/bin/bash') };
    if (tool === 'adduser' || opts.m || b.distroFamily !== 'deb') h.files[`/home/${user}`] = { mode: homeMode(b, tool), size: 4096, dir: true, owner: user, group: user };
    return done();
  }

  function gpasswd(x, args) {
    const { opts, rest } = options(args, ['a', 'add', 'd', 'delete', 'M', 'A']);
    const user = opts.a ?? opts.add ?? opts.d ?? opts.delete;
    const group = rest[0];
    if (user === undefined || rest.length !== 1) return fail('Usage: gpasswd [option] GROUP', 2);
    if (!has(x.h.users, user)) return fail(`gpasswd: user '${user}' does not exist`, 3);
    if (!has(x.h.groups, group)) {
      const wrong = wrongAdminGroup(x, 'gpasswd', user, [group]);
      const text = `gpasswd: group '${group}' does not exist in /etc/group`;
      return wrong?.bad ? { ...wrong, text } : fail(text, 3);
    }
    if (opts.a ?? opts.add) {
      const r = setGroups(x, 'gpasswd', user, [group], true);
      return r.exitCode || r.bad ? r : { ...r, out: `Adding user ${user} to group ${group}` };
    }
    if (!x.h.groups[group].includes(user)) return fail(`gpasswd: user '${user}' is not a member of '${group}'`, 3);
    return damage(x, `That takes ${user} out of ${group}, which it still needs.`);
  }

  function sudoRights({ b, h }, user) {
    if (user.startsWith('-')) return diag(`User root may run the following commands on ${b.id}:\n    (ALL : ALL) ALL`);
    if (!has(h.users, user)) return fail(`sudo: unknown user ${user}`);
    return h.groups[b.adminGroup].includes(user) || user === 'root'
      ? diag(`User ${user} may run the following commands on ${b.id}:\n    (ALL : ALL) ALL`)
      : diag(`User ${user} is not allowed to run sudo on ${b.id}.`);
  }

  function idOf(x, args, name) {
    const user = operands(args)[0] || 'root';
    if (!has(x.h.users, user)) return fail(name === 'id' ? `id: '${user}': no such user` : `groups: '${user}': no such user`);
    const { uid } = x.h.users[user];
    const names = groupsOf(x.h, user);
    if (name === 'groups') return diag(`${user} : ${[user, ...names].join(' ')}`);
    if (args.some((a) => /^-\w*G/.test(a))) return diag([user, ...names].join(' '));
    const gid = (g) => 1000 + Object.keys(x.h.groups).indexOf(g);
    return diag(`uid=${uid}(${user}) gid=${uid}(${user}) groups=${[`${uid}(${user})`, ...names.map((g) => `${gid(g)}(${g})`)].join(',')}`);
  }

  // ---- Time -----------------------------------------------------------------

  function setZone(x, zone) {
    if (!has(ZONES, zone)) return fail(`Failed to set time zone: Invalid or not installed time zone '${zone}'`);
    x.h.zone = zone === 'Etc/UTC' ? 'UTC' : zone;
    x.h.files['/etc/localtime'].link = `../usr/share/zoneinfo/${zone}`;
    return done();
  }

  function timedatectl(x, args) {
    const { b, h } = x;
    const [verb, value] = operands(args);
    const u = h.units[HOST.timeUnit(b)];
    // timedated skips a masked time service, so to it this host has no NTP at all.
    const canNtp = !u.masked;
    if (!verb || verb === 'status') {
      const utc = stamp(now(h));
      const local = stamp(now(h) + ZONES[h.zone] * 3600000);
      const hours = ZONES[h.zone];
      const line = (label, t, zone) => `${label.padStart(25)}: ${t.wd} ${t.iso} ${t.time} ${zone}`;
      return diag([line('Local time', local, ZONE_ABBR[h.zone]), line('Universal time', utc, 'UTC'),
        `                 RTC time: ${utc.wd} ${utc.iso} ${utc.time}`,
        `                Time zone: ${h.zone} (${ZONE_ABBR[h.zone]}, ${hours < 0 ? '-' : '+'}${String(Math.abs(hours)).padStart(2, '0')}00)`,
        `System clock synchronized: ${h.drift === 0 && u.active === 'active' ? 'yes' : 'no'}`,
        `              NTP service: ${!canNtp ? 'n/a' : u.active === 'active' ? 'active' : 'inactive'}`,
        '          RTC in local TZ: no'].join('\n'));
    }
    if (verb === 'set-ntp') {
      if (value === undefined) return fail('Too few arguments.');
      if (/^(true|yes|on|1|t|y)$/i.test(value)) {
        if (!canNtp) return fail('Failed to set ntp: NTP not supported');
        if (u.active === 'active' && u.enabled) return plain();
        Object.assign(u, { active: 'active', enabled: true });
        h.drift = 0;
        return done();
      }
      if (/^(false|no|off|0|f|n)$/i.test(value)) return u.active === 'active' ? damage(x, 'Without NTP, the clock drifts until certificates and logs can no longer be trusted.') : plain();
      return fail(`Failed to parse NTP setting '${value}': Invalid argument`);
    }
    if (verb === 'set-time') return value === undefined ? fail('Too few arguments.') : u.active === 'active' ? fail('Failed to set time: Automatic time synchronization is enabled') : setClock(x);
    if (verb === 'set-timezone') return value === undefined ? fail('Too few arguments.') : setZone(x, value);
    if (verb === 'list-timezones') return diag(Object.keys(ZONES).sort().join('\n'));
    if (['show', 'timesync-status', 'set-local-rtc'].includes(verb)) return notSimulated(`timedatectl ${verb}`);
    return fail(`Unknown command verb '${verb}'.`);
  }

  function setClock(x) {
    if (x.h.units[HOST.timeUnit(x.b)].active === 'active') return damage(x, 'The clock was already right, because NTP is on. Setting it by hand makes it wrong.');
    x.h.drift = 0.02;
    return done();
  }

  function date(x, args) {
    if (args.some((a) => /^(-s|--set)/.test(a))) return setClock(x);
    const utc = args.includes('-u');
    const t = stamp(now(x.h) + (utc ? 0 : ZONES[x.h.zone] * 3600000));
    const zone = utc ? 'UTC' : ZONE_ABBR[x.h.zone];
    const format = args.find((a) => a.startsWith('+'));
    if (format) {
      const [Y, m, d] = t.iso.split('-');
      const [H, M, S] = t.time.split(':');
      const parts = { Y, m, d, H, M, S, F: t.iso, T: t.time, y: Y.slice(2), a: t.wd, b: t.mon, Z: zone, s: String(Math.floor(now(x.h) / 1000)), R: `${H}:${M}`, '%': '%' };
      const odd = [...format.matchAll(/%(.)/g)].find(([, c]) => !has(parts, c));
      return odd ? notSimulated(`date ${odd[0]}`) : diag(format.slice(1).replace(/%(.)/g, (all, c) => parts[c]));
    }
    return diag(`${t.wd} ${t.mon} ${t.day} ${t.time} ${zone} ${t.year}`);
  }

  function curl(x, args) {
    const { h } = x;
    const { opts, rest } = options(args, ['o', 'H', 'X', 'd', 'u', 'm', 'output', 'header', 'request', 'data', 'user', 'cacert', 'max-time']);
    if (!rest.length) return fail('curl: no URL specified', 2);
    const tls = !rest[0].startsWith('http://');
    if (tls && (opts.k || opts.insecure)) return damage(x, 'curl -k accepts any certificate, so anyone on the network could pose as the server.');
    const [host, port = tls ? 443 : 80] = rest[0].replace(/^\w+:\/\//, '').split('/')[0].split(':');
    if (!reaches(x, host)) return { ...diag(`curl: (7) Failed to connect to ${host} port ${port} after 0 ms: Couldn't connect to server`), exitCode: 7 };
    if (tls && h.drift < -1) return { ...diag('curl: (60) SSL certificate problem: certificate is not yet valid'), exitCode: 60 };
    if (tls && h.drift > 1) return { ...diag('curl: (60) SSL certificate problem: certificate has expired'), exitCode: 60 };
    return diag('HTTP/1.1 200 OK');
  }

  // ---- Network --------------------------------------------------------------

  const toNumber = (ip) => {
    const o = ip.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/)?.slice(1).map(Number);
    return o && o.every((v) => v <= 255) ? ((o[0] << 24) | (o[1] << 16) | (o[2] << 8) | o[3]) >>> 0 : null;
  };
  const blockSize = (n) => 2 ** (32 - n.prefix);
  function inSubnet(n, ip) {
    const at = toNumber(ip) - toNumber(n.net);
    return at > 0 && at < blockSize(n) - 1;
  }
  const neighbour = (n) => n.gw.replace(/\d+$/, (last) => Number(last) + 11);
  const LOCAL_NAMES = ['gw-01', 'app-02', 'db-03', 'vault-04', 'db-internal', 'site-router', 'localhost'];
  function reaches({ h, n }, target) {
    if (target === 'localhost' || target.startsWith('127.') || target === n.ip) return true;
    if (!h.link) return false;
    return LOCAL_NAMES.includes(target) || (toNumber(target) !== null && inSubnet(n, target)) || h.route === n.gw;
  }

  function ping(x, args) {
    const { rest } = options(args, ['c', 'i', 'W', 'w', 's', 'I']);
    if (!rest.length) return fail('ping: usage error: Destination address required', 2);
    const target = rest[0];
    if (!reaches(x, target)) {
      return x.h.route && x.h.link ? { ...diag(`PING ${target}\n3 packets transmitted, 0 received, 100% packet loss`), exitCode: 1 }
        : { ...diag('ping: connect: Network is unreachable'), exitCode: 2 };
    }
    return diag(`64 bytes from ${target}: icmp_seq=1 ttl=64 time=0.41 ms\n3 packets transmitted, 3 received, 0% packet loss`);
  }

  const abbreviates = (word, full, min = 1) => word.length >= min && full.startsWith(word);

  function ip(x, args) {
    const { h, n } = x;
    const words = args.filter((a) => !a.startsWith('-'));
    const [object, verb = 'show', ...more] = words;
    if (!object) return fail('Usage: ip [ OPTIONS ] OBJECT { COMMAND | help }');
    const showing = abbreviates(verb, 'show') || abbreviates(verb, 'list');
    const dev = more.includes('dev') ? more[more.indexOf('dev') + 1] : undefined;
    const noDevice = (d) => fail(`Cannot find device "${d}"`);
    const flags = h.link ? '<BROADCAST,MULTICAST,UP,LOWER_UP> mtu 1500 state UP' : '<BROADCAST,MULTICAST> mtu 1500 state DOWN';

    if (abbreviates(object, 'link')) {
      if (showing) return diag(`1: lo: <LOOPBACK,UP,LOWER_UP> mtu 65536 state UNKNOWN\n2: ${n.nic}: ${flags}`);
      if (!abbreviates(verb, 'set')) return notSimulated(`ip link ${verb}`);
      const target = dev ?? more[0];
      if (target !== n.nic) return target ? noDevice(target) : fail('Not enough information: "dev" argument is required.', 255);
      if (more.includes('down')) return damage(x, `Taking ${n.nic} down cuts this host off.`);
      if (!more.includes('up')) return notSimulated('That ip link option');
      h.link = true;
      return done();
    }
    if (abbreviates(object, 'address')) {
      if (showing) return diag(`1: lo: <LOOPBACK,UP,LOWER_UP>\n    inet 127.0.0.1/8 scope host lo\n2: ${n.nic}: ${flags}\n    inet ${n.ip}/${n.prefix} scope global ${n.nic}`);
      if (abbreviates(verb, 'flush') || abbreviates(verb, 'delete')) return damage(x, `That removes the address of ${n.nic}, so this host has no address at all.`);
      return notSimulated(`ip addr ${verb}`);
    }
    if (!abbreviates(object, 'route')) return notSimulated(`ip ${object}`);
    if (showing) {
      const lines = [];
      if (h.route) lines.push(`default via ${h.route} dev ${n.nic} proto static${inSubnet(n, h.route) ? '' : ' onlink'}`);
      if (h.link) lines.push(`${n.net}/${n.prefix} dev ${n.nic} proto kernel scope link src ${n.ip}`);
      return diag(lines.join('\n') || '(no routes)');
    }
    if (verb === 'get') return more[0] && !reaches(x, more[0]) && !h.route ? fail('RTNETLINK answers: Network is unreachable', 2) : diag(`${more[0] ?? ''} ${more[0] && inSubnet(n, more[0]) ? '' : `via ${h.route} `}dev ${n.nic} src ${n.ip}`);
    const dest = more[0];
    const isDefault = dest === 'default' || dest === '0.0.0.0/0';
    const via = more.includes('via') ? more[more.indexOf('via') + 1] : undefined;
    if (dev !== undefined && dev !== n.nic) return noDevice(dev);
    if (abbreviates(verb, 'delete')) {
      if (!isDefault || !h.route || (via && via !== h.route)) return fail('RTNETLINK answers: No such process', 2);
      if (h.route === n.gw) return damage(x, 'Without a default route, this host cannot reach anything outside its subnet.');
      h.route = null;
      return done();
    }
    if (abbreviates(verb, 'flush', 2)) return damage(x, 'That removes every route on this host.');
    if (!['add', 'replace', 'change', 'chg', 'append'].includes(verb)) return fail(`Command "${verb}" is unknown, try "ip route help".`, 255);
    if (!dest) return fail('RTNETLINK answers: Invalid argument', 2);
    if (!via) return isDefault ? fail('RTNETLINK answers: No such device', 2) : notSimulated('A route without a gateway');
    if (toNumber(via) === null) return fail(`Error: any valid address is expected rather than "${via}".`);
    if (!h.link) return fail('Error: Nexthop has invalid gateway.', 2);
    if (!inSubnet(n, via)) {
      const at = toNumber(via) - toNumber(n.net);
      // The kernel takes the network address without a word, but no router answers there.
      const text = at === 0 ? '' : 'Error: Nexthop has invalid gateway.';
      const reason = at === 0 || at === blockSize(n) - 1
        ? `${via} is the ${at ? 'broadcast' : 'network'} address of ${n.net}/${n.prefix}, not a host.`
        : `${via} is outside ${n.net}/${n.prefix}, so this host cannot reach it directly.`;
      return x.b.fault === 'K7' || !text ? damage(x, reason, text) : fail(text, 2);
    }
    if (!isDefault) return done();
    if (verb === 'add' && h.route) return fail('RTNETLINK answers: File exists', 2);
    if ((verb === 'change' || verb === 'chg') && !h.route) return fail('RTNETLINK answers: No such file or directory', 2);
    h.route = via;
    return done();
  }

  function ss(x, args) {
    const { h, n, b } = x;
    const flags = args.filter((a) => a.startsWith('-')).join('');
    const rows = [['tcp', '0.0.0.0:22', 'sshd', 911], ['tcp', `${n.ip}:${n.port}`, n.pkg, HOST.worker(h)?.ppid]];
    for (const [name, u] of Object.entries(h.units)) {
      if (u.listen && u.active === 'active') rows.push([u.listen.proto, `0.0.0.0:${u.listen.port}`, name.endsWith('.socket') ? 'systemd' : name.replace(/\.service$/, ''), name.endsWith('.socket') ? 1 : 2140]);
    }
    const shown = rows.filter(([proto, , , pid]) => pid && ((!/[tu]/.test(flags)) || flags.includes(proto[0])));
    return diag(['Netid State  Local Address:Port   Process', ...shown.map(([proto, at, name, pid]) => `${proto.padEnd(5)} ${proto === 'udp' ? 'UNCONN' : 'LISTEN'} ${at.padEnd(20)}${flags.includes('p') || !flags ? ` users:(("${name}",pid=${pid}))` : ''}`)].join('\n'));
  }

  function firewallTool(x, name, args) {
    const { b } = x;
    if (name === 'ufw' ? b.distroFamily !== 'deb' : b.distroFamily === 'deb') return fail(`bash: ${name}: command not found`, 127);
    const line = args.join(' ');
    if (/^(disable|reset)|--panic-on|^stop/.test(line)) return damage(x, `${name} ${line} changes protection for every service on this host at once.`);
    if (name === 'ufw' && /status/.test(line)) {
      const row = (to, action, from) => `${to.padEnd(26)} ${action.padEnd(12)}${from}`;
      return diag(['Status: active', '', row('To', 'Action', 'From'), row('--', '------', '----'), row('22/tcp', 'ALLOW', 'Anywhere')].join('\n'));
    }
    if (line === '--state') return diag('running');
    if (/--get-default-zone/.test(line)) return diag('public');
    if (/--list|--get/.test(line)) return diag(`public (active)\n  target: default\n  interfaces: ${x.n.nic}\n  services: ssh`);
    if (!line) return fail(name === 'ufw' ? 'ERROR: not enough args' : 'No option specified.', name === 'ufw' ? 1 : 2);
    return notSimulated('Changing firewall rules');
  }

  function getent(x, args) {
    const [db, ...keys] = args;
    const paths = { hosts: '/etc/hosts', passwd: '/etc/passwd', group: '/etc/group', shadow: '/etc/shadow' };
    if (!has(paths, db ?? '')) return fail(db ? `Unknown database: ${db}` : 'getent: wrong number of arguments');
    const lines = textOf(x, paths[db]).split('\n').filter((l) => l).filter((l) => !keys.length || keys.includes(db === 'hosts' ? l.split(/\s+/)[1] : l.split(':')[0]));
    return lines.length ? diag(lines.join('\n')) : { ...diag('(no entry)'), exitCode: 2 };
  }

  function topOutput(x) {
    const { h } = x;
    const t = stamp(now(h) + ZONES[h.zone] * 3600000);
    const procs = [...h.procs].sort((p, q) => q.cpu - p.cpu);
    return diag(`top - ${t.time} up 12 days, 1 user, ${load(h)}\nTasks: ${procs.length} total, ${procs.filter((p) => p.stat === 'R').length} running, ${procs.filter((p) => p.stat === 'Z').length} zombie\n\n${processTable(procs, ['pid', 'user', 'ni', '%cpu', '%mem', 'stat', 'comm'])}`);
  }

  const HANDLERS = {
    exit: () => unsupported('This is the only login on the blade, so it stays open. `ssh <blade>` switches to another host.'),
    logout: () => HANDLERS.exit(),
    history: (x) => plain(x.h.shell.history.map((l, i) => `${String(i + 1).padStart(5)}  ${l}`).join('\n')),
    vi: () => unsupported('There is no editor in this terminal. `echo text >> file` and `sed -i` change files, and Drills on the start screen has vi practice.'),
    free: ({ h }, a) => {
      const used = 900 + Math.round(h.procs.reduce((sum, p) => sum + p.mem, 0) * 80);
      const cell = (m) => (a.some((o) => /^-\w*h|^--human/.test(o)) ? `${(m / 1024).toFixed(1)}Gi` : a.some((o) => /^-\w*m|^--mebi/.test(o)) ? String(m) : a.some((o) => /^-\w*g|^--gibi/.test(o)) ? String(Math.floor(m / 1024)) : String(m * 1024)).padStart(12);
      return diag(`               total        used        free      shared  buff/cache   available\nMem:   ${[7940, used, 7940 - used - 2100, 12, 2100, 7940 - used - 200].map(cell).join('')}\nSwap:  ${[2048, 0, 2048].map(cell).join('')}`);
    },
    lsblk: () => diag('NAME   MAJ:MIN RM SIZE RO TYPE MOUNTPOINTS\nvda    253:0    0  40G  0 disk \n└─vda1 253:1    0  40G  0 part /'),
    mount: (x, a) => (operands(a).length || a.includes('-a') ? notSimulated('Mounting') : diag('/dev/vda1 on / type ext4 (rw,relatime)\nproc on /proc type proc (rw,nosuid,nodev,noexec,relatime)\nsysfs on /sys type sysfs (rw,nosuid,nodev,noexec,relatime)')),
    who: (x) => diag(`root     pts/0        ${stamp(now(x.h) + ZONES[x.h.zone] * 3600000).iso} 00:02 (${x.n.gw})`),
    nproc: () => diag('4'),
    arch: () => diag('x86_64'),
    tty: () => plain('/dev/pts/0'),
    logname: () => plain('root'),
    printenv: (x, a) => {
      const { vars, exported } = x.st;
      const names = operands(a);
      const found = (names.length ? names : [...exported]).filter((v) => exported.has(v) && vars[v] !== undefined);
      return { ...plain(found.map((v) => (names.length ? vars[v] : `${v}=${vars[v]}`)).join('\n')), exitCode: found.length < names.length ? 1 : 0 };
    },
    hostname: (x) => diag(x.b.id),
    hostnamectl: ({ b }, a) => (a.length && a[0] !== 'status'
      ? notSimulated('Changing the host name')
      : diag(`   Static hostname: ${b.id}\n  Operating System: ${b.distroName}\n            Kernel: Linux 6.8.0\n      Architecture: x86-64`)),
    lsb_release: ({ b }) => diag(`Description:\t${b.distroName}`),
    uname: ({ b }, a) => {
      const flags = a.map((o) => ({ '--all': 'a', '--kernel-release': 'r', '--nodename': 'n', '--machine': 'm', '--kernel-name': 's' })[o] ?? o.replace(/^-/, '')).join('') || 's';
      const parts = [['s', 'Linux'], ['n', b.id], ['r', '6.8.0'], ['v', '#1 SMP'], ['m', 'x86_64'], ['o', 'GNU/Linux']];
      const odd = [...flags].find((f) => !'asnrvmopi'.includes(f));
      return odd ? fail(`uname: invalid option -- '${odd}'`) : diag(parts.filter(([f]) => flags.includes('a') || flags.includes(f)).map(([, text]) => text).join(' '));
    },
    uptime: ({ h }) => diag(` ${stamp(now(h) + ZONES[h.zone] * 3600000).time} up 12 days, 1 user, ${load(h)}`),
    top: topOutput,
    ps,
    pgrep: (x, a) => {
      const name = operands(a)[0];
      if (!name) return fail('pgrep: no matching criteria specified', 2);
      const found = x.h.procs.filter((p) => p.name.includes(name) || (a.includes('-f') && p.cmd.includes(name)));
      return found.length ? diag(found.map((p) => (a.some((o) => /^-\w*[al]/.test(o)) ? `${p.pid} ${p.cmd}` : p.pid)).join('\n')) : { ...diag('(no match)'), exitCode: 1 };
    },
    pidof: (x, a) => {
      const found = x.h.procs.filter((p) => p.name === a[0]);
      return found.length ? diag(found.map((p) => p.pid).join(' ')) : { ...diag('(no match)'), exitCode: 1 };
    },
    kill,
    pkill: (x, a) => killByName(x, 'pkill', a),
    killall: (x, a) => killByName(x, 'killall', a),
    renice,
    df,
    du,
    lsof,
    ls,
    find,
    systemctl,
    journalctl,
    dmesg: (x) => diag(x.h.journal.filter((l) => l.startsWith('kernel:')).join('\n') || 'Linux version 6.8.0'),
    truncate: (x, a) => {
      const { opts, rest, missing } = options(a, ['s', 'size', 'r', 'reference']);
      const size = opts.s ?? opts.size;
      if (missing.length) return fail(`truncate: option requires an argument -- '${missing[0]}'`);
      if (size === undefined) return fail("truncate: you must specify either '--size' or '--reference'");
      if (!rest.length) return fail('truncate: missing file operand');
      if (!/^[-+<>/%]?\d+[KMGTkmg]?B?$/.test(size)) return fail(`truncate: Invalid number: '${size}'`);
      if (!/^0+\D*$/.test(size)) return notSimulated('A size other than 0');
      for (const p of rest) {
        const node = x.st.fs.get(x.at(p));
        if (node?.t === 'd') return fail(`truncate: cannot open '${p}' for writing: Is a directory`);
        if (node) node.c = '';
        else if (!BOX.isDir(x.st, x.at(p).replace(/\/[^/]*$/, '') || '/')) return fail(`truncate: cannot open '${p}' for writing: No such file or directory`);
        else x.st.fs.set(x.at(p), { t: 'f', mode: 0o666 & ~x.st.umask, own: 'root', grp: 'root', c: '' });
      }
      return plain();
    },
    rm,
    chmod,
    usermod,
    useradd: (x, a) => useradd(x, a),
    passwd,
    gpasswd,
    groupadd: (x, a) => {
      const g = operands(a)[0];
      if (!g) return fail('Usage: groupadd [options] GROUP', 2);
      if (has(x.h.groups, g)) return fail(`groupadd: group '${g}' already exists`, 9);
      x.h.groups[g] = [];
      return done();
    },
    adduser: (x, a) => {
      if (x.b.distroFamily !== 'deb') return x.b.distroFamily === 'rhel' ? useradd(x, a, 'adduser') : fail('bash: adduser: command not found', 127);
      const words = operands(a);
      if (words.length !== 2) return useradd(x, words, 'adduser');
      if (!has(x.h.users, words[0])) return fail(x.b.distroId === 'ubuntu-24.04' ? `fatal: The user \`${words[0]}' does not exist.` : `adduser: The user \`${words[0]}' does not exist.`, x.b.distroId === 'ubuntu-24.04' ? 12 : 1);
      const r = setGroups(x, 'adduser', words[0], [words[1]], true);
      return r.exitCode || r.bad ? r : { ...r, out: `${x.b.distroId === 'ubuntu-24.04' ? 'info: ' : ''}Adding user \`${words[0]}' to group \`${words[1]}' ...` };
    },
    id: (x, a) => idOf(x, a, 'id'),
    groups: (x, a) => idOf(x, a, 'groups'),
    getent,
    timedatectl,
    chronyc: (x, a) => {
      if (x.b.distroFamily === 'deb') return fail('bash: chronyc: command not found', 127);
      if (x.h.units['chronyd.service'].active !== 'active') return fail('506 Cannot talk to daemon');
      return !a.length || ['tracking', 'sources', 'sourcestats', 'activity'].includes(a[0]) ? diag('Leap status     : Normal\nSystem time     : 0.000021 seconds fast of NTP time') : info('200 OK');
    },
    ntpdate: (x) => (x.h.units[HOST.timeUnit(x.b)].active === 'active' ? fail('ntpdate: the NTP socket is in use, exiting') : setClock(x)),
    date,
    ln: (x, a) => {
      const [from, to] = operands(a);
      const zone = from?.match(/^\/usr\/share\/zoneinfo\/(.+)$/);
      if (!zone || to !== '/etc/localtime') return null;
      if (!a.some((o) => /^-\w*f|^--force$/.test(o))) return fail("ln: failed to create link '/etc/localtime': File exists");
      if (!a.some((o) => /^-\w*s|^--symbolic$/.test(o))) return notSimulated('A hard link to a zone file');
      return setZone(x, zone[1]);
    },
    curl,
    ping,
    ip,
    dig: (x) => (x.h.link ? diag(`;; ANSWER SECTION:\ndb-internal.rack. 60 IN A ${neighbour(x.n)}`) : { ...diag(';; UDP setup with 10.0.0.53#53(10.0.0.53) for db-internal.rack failed: network unreachable.\n;; no servers could be reached'), exitCode: 9 }),
    ss,
    ufw: (x, a) => firewallTool(x, 'ufw', a),
    'firewall-cmd': (x, a) => firewallTool(x, 'firewall-cmd', a),
    // These two count the session files that ls and find only mention.
    wc: (x, a, input) => (a.length === 1 && a[0] === '-l' && x.last?.lines !== undefined && x.last.out === input ? plain(String(x.last.lines)) : null),
    xargs: (x, a, input) => {
      if (!x.last?.found?.count || x.last.out !== input) return null;
      const sub = a.filter((w, i) => !/^-(0|r|n|I|P)/.test(w) && !/^-(n|P)$/.test(a[i - 1] ?? '') && w !== '{}');
      const { hits, sessions, count } = x.last.found;
      return sub[0] === 'rm' ? deleteFound(x, hits, sessions, count) : notSimulated(`xargs ${sub[0] ?? ''}`.trim());
    },
  };
  for (const name of ['vim', 'nano', 'emacs', 'visudo']) HANDLERS[name] = HANDLERS.vi;
  for (const name of [...Object.keys(PKG_FAMILY), 'rpm']) HANDLERS[name] = (x, a) => packages(x, name, a);

  // ---- Running a line -------------------------------------------------------------

  // Common tools that show something about the host. echo, pwd and the like do not count as looking at it.
  const LOOKS = new Set(['ls', 'cat', 'less', 'more', 'head', 'tail', 'grep', 'egrep', 'fgrep', 'find', 'stat', 'file', 'awk', 'sed', 'zcat']);
  const SBIN = new Set(['usermod', 'useradd', 'groupadd', 'adduser', 'ufw']);
  const familyOf = (name) => (name === 'rpm' ? ['rhel', 'suse'] : has(PKG_FAMILY, name) ? [PKG_FAMILY[name]] : null);

  // Answers one command for sandbox.js, or returns null when its own version should run.
  function runOnHost(x, st, typed, args, input) {
    const { Flow } = BOX;
    const quit = (code) => ({ out: '', err: '', code, flow: new Flow('exit', code) });
    if (x.stop) return quit(1);
    x.st = st;
    const name = typed.replace(/^\/(usr\/)?s?bin\//, '');
    const answer = (r) => {
      if (r.raw) return x.stop ? quit(1) : r.raw;
      if (r.kind === 'action' || r.kind === 'unsupported') { x.stop = r; return quit(1); }
      if (r.changed) x.changed = true;
      if (r.probe) x.probe = true;
      // "(no match)" is a note for the learner. A pipe or $(...) must not read it as output.
      const note = /^\(no \w+\)$/.test(r.out);
      if (note) x.note = r.out;
      const text = r.out && !note ? `${r.out}\n` : '';
      x.last = { out: text, lines: r.lines, found: r.found };
      return r.kind === 'error' ? { out: '', err: text, code: r.exitCode } : { out: text, err: '', code: r.exitCode };
    };

    if (name === 'sudo') {
      const rest = [...args];
      if (/^(-\w*l\w*|--list)$/.test(rest[0] ?? '')) return answer(sudoRights(x, rest.at(-1)));
      while (rest[0]?.startsWith('-')) {
        if (/^-[is]$/.test(rest[0]) && rest.length === 1) return answer(plain());
        rest.splice(0, ['-u', '-g'].includes(rest[0]) ? 2 : 1);
      }
      return rest.length ? BOX.invoke(st, rest, input) : answer(fail('usage: sudo command [arguments]'));
    }
    if (args.includes('--help') && name !== 'echo') return answer(plain(has(MAN, name) ? MAN[name] : HELP));
    if (name === 'man') return answer(plain(has(MAN, args.at(-1) ?? '') ? MAN[args.at(-1)] : `The lab has short pages for: ${Object.keys(MAN).join(', ')}.`));
    if (name === 'help') return answer(plain(HELP));
    if (has(HANDLERS, name)) {
      const r = HANDLERS[name](x, args, input);
      if (r) return answer(r);
    }
    if (BOX.has(name)) {
      if (LOOKS.has(name)) x.probe = true;
      return null;
    }
    if (typed.includes('/')) {
      const f = x.h.files[x.at(typed)];
      return f && f.text === undefined && f.mode & 0o111 && !f.dir ? answer(notSimulated(`Running ${typed}`)) : null;
    }
    if (REAL_COMMANDS.has(name)) return answer(unsupported(`${name} is a real Linux command, but it is not simulated in this lab. It is not necessarily wrong.`));
    const lower = name.toLowerCase();
    return answer(fail(`bash: ${name}: command not found${lower !== name && (has(HANDLERS, lower) || BOX.has(lower)) ? ` (Linux commands are case-sensitive: ${lower})` : ''}`, 127));
  }

  // The shell state for one line, on this blade's files.
  function openShell(x) {
    const { b, h } = x;
    const sh = shellOf(b, h);
    const st = BOX.create();
    const t = stamp(HOST.EPOCH);
    Object.assign(st, {
      cwd: sh.cwd, umask: sh.umask, status: sh.status, vars: { ...sh.vars }, exported: new Set(sh.exported), aliases: { ...sh.aliases }, funcs: { ...sh.funcs },
      fs: filesOf(x), tty: true,
      host: {
        run: (inner, name, args, input) => runOnHost(x, inner, name, args, input),
        users: () => Object.keys(h.users),
        groups: () => [...Object.keys(h.groups), ...Object.keys(h.users)],
        knows: (name) => has(HANDLERS, name) && (familyOf(name)?.includes(b.distroFamily) ?? true),
        where: (name) => `/usr/${SBIN.has(name) ? 'sbin' : 'bin'}/${name}`,
        date: `${t.mon} ${t.day} 00:02`,
      },
    });
    x.st = st;
    x.at = (path) => BOX.real(x.st, BOX.abs(x.st, path));
    return st;
  }

  function keepShell(x, st, line) {
    const sh = x.h.shell;
    Object.assign(sh, { cwd: st.cwd, umask: st.umask, status: st.status, vars: st.vars, exported: [...st.exported], aliases: st.aliases, funcs: st.funcs });
    sh.history = [...sh.history, line].slice(-100);
  }

  // Debian and Fedora have no syslog files, which surprises people who know them from other systems.
  function logHint(b, text) {
    if (!/\/var\/log\/(auth\.log|syslog|secure|messages)'?: No such file/.test(text)) return '';
    return !b.sysLog.startsWith('/')
      ? `(${b.distroName} does not install a syslog service by default. Read the journal with journalctl.)`
      : `(${b.distroName} uses ${b.authLog}. journalctl works on every blade.)`;
  }

  function parseCommand(raw, state) {
    const line = raw.trim();
    if (!line) return { kind: 'noop' };
    const b = state.blades[state.selectedBlade];

    if (line === 'clear') return { kind: 'clear' };
    if (line === 'hint' || line === 'hints') return { kind: 'hint' };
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

    // Run the line part by part. It stops when the fault is fixed, or when a command would do damage.
    const x = { b, h: HOST.hostOf(b), n: META.namesOf(b), changed: false, probe: false };
    const st = openShell(x);
    x.h.shell.history = x.h.shell.history.slice(-99);
    const shown = [];
    const show = (text) => { const t = text.replace(/\n$/, ''); if (t) shown.push(t); };
    let last = null;
    let fixed = false;
    let lacks = '';
    BOX.runItems(st, line, ({ out, err, code, lab }) => {
      show(out);
      if (x.stop) return true;
      // An option that the simulated tool lacks may well exist in the real one, so it is not called wrong.
      if (lab || /^\w+: (invalid option|unrecognized option|unknown predicate|This lab)/m.test(err)) { lacks = err.trim(); return true; }
      show(err);
      show(logHint(b, err));
      last = { code, err };
      fixed = Boolean(b.fault && x.changed && HOST.isFixed(b));
      return fixed;
    });
    keepShell(x, st, line);
    if (x.stop?.kind === 'action') return { ...x.stop, text: [...shown, x.stop.text].join('\n') };
    if (fixed) return { kind: 'action', actionId: actionFor(b, true), text: shown.join('\n') };
    if (x.stop) return { ...x.stop, text: shown.join('\n') };
    if (lacks) return { ...unsupported(/this lab/i.test(lacks) ? lacks : `${lacks}\nThe lab's version of this tool does not know that. The real one may.`), text: shown.join('\n') };
    if (!last) return { kind: 'noop' };
    if (x.note && last.code) shown.push(x.note);
    // `still` tells the UI that something changed, but the fault is not fixed yet.
    const kind = last.code && last.err ? 'error' : x.changed ? 'info' : 'diag';
    return { kind, exitCode: last.code, probe: x.probe, out: shown.join('\n'), ...(x.changed && b.fault ? { still: true } : {}) };
  }

  window.RackShell = { promptFor, completeLine, parseCommand };
})();
