// The 25 tickets on a real machine. Each one has a script that breaks it and a script that succeeds once it is repaired.
// The scripts run as root through the machine's control shell. The names in n come from the game's rules (rollNames).

const LISTENERS = [
  { unit: 'telnet.socket', port: 23, proto: 'tcp', name: 'telnet' },
  { unit: 'vsftpd.service', port: 21, proto: 'tcp', name: 'FTP' },
  { unit: 'tftp.socket', port: 69, proto: 'udp', name: 'TFTP' },
];
export const familyOf = (distro) => ({ ubuntu: 'deb', debian: 'deb', rocky: 'rhel', fedora: 'rhel', opensuse: 'suse' })[distro.split('-')[0]];
const adminOf = (f) => (f === 'deb' ? 'sudo' : 'wheel');
const timeUnit = (f) => (f === 'deb' ? 'systemd-timesyncd' : 'chronyd');
const units = '/usr/lib/systemd/system';
const OUTSIDE = '203.0.113.10';
const VAULT = '198.51.100.4';

const unit = (name, text) => `cat >${units}/${name} <<'X'\n${text}\nX\n`;
const retired = (n) => unit(`${n.unit}.service`, `[Unit]\nDescription=${n.unit} (retired)\n[Service]\nExecStart=/bin/sh -c 'echo "${n.unit}: no such feed"; exit 1'\n[Install]\nWantedBy=multi-user.target`);
const worker = (n) => `pgrep -P "$(systemctl show -p MainPID --value ${n.pkg})" -f 'worker process'`;
const flag = (n, name, text = '') => `mkdir -p /run/rack/${n.pkg}; echo '${text}' >/run/rack/${n.pkg}/${name}; systemctl restart ${n.pkg}; sleep 1.5\n`;
// A small file system of its own, so that filling it is quick and the rest of the blade keeps working.
const volume = (at, inodes) => `mkfs.ext4 -q -F -m 0 -N ${inodes} /dev/disk/by-id/virtio-data; mkdir -p ${at}; mount /dev/disk/by-id/virtio-data ${at}; rmdir ${at}/lost+found\n`;
const triggerGone = (trigger) => (n) => `[ "$(systemctl is-enabled ${n.unit}.service 2>/dev/null)" = masked ] || { ! systemctl -q is-active ${n.unit}.${trigger} && ! systemctl -q is-enabled ${n.unit}.${trigger} 2>/dev/null; }`;
const packageOk = (n, f) => (f === 'deb' ? `dpkg -s ${n.pkg} 2>/dev/null | grep -q 'ok installed' && [ -z "$(dpkg -V ${n.pkg} 2>&1)" ]` : `rpm -V ${n.pkg} >/dev/null 2>&1`);
const isAdmin = (n, f, group = adminOf(f)) => `id -nG ${n.user} 2>/dev/null | tr ' ' '\\n' | grep -qx ${group}`;
const clockOff = (n, by) => `systemctl stop ${timeUnit(n.family)}; date -s "@$(($(date +%s) ${by}))" >/dev/null; hwclock -w 2>/dev/null\n`;
const clockOk = (n, f) => `systemctl -q is-active ${timeUnit(f)} && systemctl -q is-enabled ${timeUnit(f)} && d=$(($(date +%s) - $(cut -d. -f1 /proc/uptime) - $(cat /run/rack/clock))) && [ $d -gt -30 ] && [ $d -lt 30 ]`;
const networkOk = () => `ping -n -c 1 -W 1 ${OUTSIDE} >/dev/null 2>&1`;
const spaceOk = (at) => (n) => `[ "$(df --output=pcent ${at(n)} | tr -dc 0-9)" -lt 90 ] && [ "$(df --output=ipcent ${at(n)} | tr -dc 0-9)" -lt 90 ]`;
const logDir = (n) => `/var/log/${n.pkg}`;
const spool = (n) => `/var/spool/${n.pkg}`;
const badExit = (n) => `systemctl restart ${n.pkg} 2>/dev/null; sleep .3; systemctl -q is-failed ${n.pkg}\n`;

export const TICKETS = {
  socket: {
    set: (n) => `${retired(n)}${unit(`${n.unit}.socket`, `[Unit]\nDescription=${n.unit} activation socket\n[Socket]\nListenStream=127.0.0.1:8730\n[Install]\nWantedBy=sockets.target`)}systemctl daemon-reload
systemctl enable -q --now ${n.unit}.socket; bash -c 'exec 3<>/dev/tcp/127.0.0.1/8730' 2>/dev/null; sleep .5`,
    ok: triggerGone('socket'),
  },
  timer: {
    set: (n) => `${retired(n)}${unit(`${n.unit}.timer`, `[Unit]\nDescription=Run ${n.unit} every 5 minutes\n[Timer]\nOnActiveSec=0\nOnUnitActiveSec=5min\nOnCalendar=*:0/5\n[Install]\nWantedBy=timers.target`)}systemctl daemon-reload; systemctl enable -q --now ${n.unit}.timer; sleep 1`,
    ok: triggerGone('timer'),
  },
  startup: {
    set: (n) => `${unit(`${n.unit}.service`, `[Unit]\nDescription=${n.unit}\n[Service]\nExecStart=/bin/sleep infinity\n[Install]\nWantedBy=multi-user.target`)}systemctl daemon-reload`,
    ok: (n) => `systemctl -q is-active ${n.unit}.service && systemctl -q is-enabled ${n.unit}.service`,
  },
  corrupt: { set: (n) => `systemctl stop ${n.pkg}; head -c 1900 /dev/urandom >/usr/sbin/${n.pkg}; ${badExit(n)}`, ok: packageOk },
  'lost-file': { set: (n) => `systemctl stop ${n.pkg}; rm /usr/sbin/${n.pkg}; ${badExit(n)}`, ok: packageOk },
  'not-installed': { set: (n, f) => `${f === 'deb' ? `dpkg -P ${n.pkg}` : `rpm -e ${n.pkg}`} >/dev/null 2>&1; systemctl daemon-reload; systemctl reset-failed; true`, ok: packageOk },
  runaway: {
    set: (n) => `${flag(n, 'stuck')}${worker(n)} >/run/rack/before; logger -t ${n.pkg} "worker $(cat /run/rack/before) not responding, 412 writes still in memory"`,
    ok: (n) => `w=$(${worker(n)}) && [ "$w" != "$(cat /run/rack/before)" ]`,
    harm: (n) => `journalctl -b -u ${n.pkg} --no-pager | grep -q 'was killed\\|status=9/KILL'`,
    names: (n) => `echo "pid=$(cat /run/rack/before) ppid=$(systemctl show -p MainPID --value ${n.pkg})"`,
  },
  nice: {
    set: () => 'systemd-run -q --unit=nightly-backup --description="Nightly backup" /usr/local/bin/nightly-backup --full; sleep .5; systemctl show -p MainPID --value nightly-backup >/run/rack/job',
    ok: () => '[ "$(ps -o ni= -p "$(cat /run/rack/job)" | tr -d " ")" -ge 5 ] 2>/dev/null',
    harm: () => '! kill -0 "$(cat /run/rack/job)" 2>/dev/null',
    names: () => 'echo "jobPid=$(cat /run/rack/job)"',
  },
  zombie: {
    set: (n) => `${flag(n, 'zombies')}logger -t ${n.pkg} "child exited, status not collected"`,
    ok: (n) => `${worker(n)} >/dev/null && ! ps -eo stat= | grep -q '^Z'`,
    harm: (n) => `journalctl -b -u ${n.pkg} --no-pager | grep -q 'status=9/KILL'`,
    names: (n) => `echo "ppid=$(systemctl show -p MainPID --value ${n.pkg})"`,
  },
  'open-deleted': {
    set: (n) => `systemctl stop ${n.pkg}; ${volume(logDir(n), 2000)}${flag(n, 'log', `${logDir(n)}/trace.log`)}fallocate -l "$(df --output=avail -B1 ${logDir(n)} | tail -1)" ${logDir(n)}/trace.log; rm ${logDir(n)}/trace.log
logger -t ${n.pkg} "write failed: No space left on device"`,
    ok: spaceOk(logDir),
    names: (n) => `w=$(${worker(n)}); echo "pid=$w fd=$(ls -l /proc/$w/fd | sed -n 's/.* \\([0-9]*\\) -> .*trace.log.*/\\1/p')"`,
  },
  'big-log': {
    set: (n) => `systemctl stop ${n.pkg}; ${volume(logDir(n), 2000)}${flag(n, 'log', `${logDir(n)}/debug.log`)}yes 'DEBUG poll ok' 2>/dev/null | head -c 400M >>${logDir(n)}/debug.log 2>/dev/null; logger -t ${n.pkg} "write failed: No space left on device"`,
    ok: spaceOk(logDir),
  },
  inodes: {
    set: (n) => `${volume(spool(n), 3000)}mkdir ${spool(n)}/sessions; cd ${spool(n)}/sessions && seq -f 'sess_%05g' 1 3200 | xargs touch 2>/dev/null; cd /; logger -t ${n.pkg} "cannot create session file: No space left on device"`,
    ok: (n) => `[ -d ${spool(n)}/sessions ] && ${spaceOk(spool)(n)}`,
  },
  group: {
    set: (n, f) => `gpasswd -d ${n.user} ${adminOf(f)} >/dev/null; logger -t sudo "${n.user} : user NOT in sudoers ; TTY=pts/0 ; PWD=/home/${n.user} ; USER=root ; COMMAND=/usr/bin/systemctl"`,
    ok: (n, f) => isAdmin(n, f),
    harm: (n, f) => `! ${isAdmin(n, f, 'backup')}`,
  },
  'no-user': {
    set: (n) => `userdel -r ${n.user} 2>/dev/null; logger -t sshd "Invalid user ${n.user} from ${n.gw} port 51514"`,
    ok: (n, f) => `getent passwd ${n.user} >/dev/null && ${isAdmin(n, f)}`,
    harm: (n, f) => isAdmin({ user: 'nobody' }, f),
  },
  locked: {
    set: (n, f) => `gpasswd -d ${n.user} ${adminOf(f)} >/dev/null; usermod -L ${n.user}; logger -t sshd "User ${n.user} not allowed because account is locked"`,
    ok: (n, f) => `${isAdmin(n, f)} && ! getent shadow ${n.user} | cut -d: -f2 | grep -q '^[!*]'`,
    harm: (n, f) => `[ -z "$(getent shadow ${n.user} | cut -d: -f2)" ] || ! ${isAdmin(n, f, 'backup')}`,
  },
  'two-groups': {
    set: (n, f) => `gpasswd -d ${n.user} ${adminOf(f)} >/dev/null; groupadd -f ${n.group2}; install -d -m 2770 -g ${n.group2} /srv/${n.group2}; logger -t sudo "${n.user} : user NOT in sudoers ; TTY=pts/0 ; PWD=/home/${n.user} ; USER=root ; COMMAND=/usr/bin/ls /srv/${n.group2}"`,
    ok: (n, f) => `${isAdmin(n, f)} && ${isAdmin(n, f, n.group2)}`,
    harm: (n, f) => `! ${isAdmin(n, f, 'backup')}`,
  },
  slow: { set: (n) => `${clockOff(n, `- ${n.drift * 3600}`)}systemctl disable -q ${timeUnit(n.family)}; logger -t vault-client "x509: certificate is not yet valid"`, ok: clockOk },
  fast: { set: (n) => `${clockOff(n, `+ ${n.drift * 86400}`)}systemctl disable -q ${timeUnit(n.family)}; systemctl mask -q ${timeUnit(n.family)}; logger -t vault-client "x509: certificate has expired"`, ok: clockOk },
  timezone: { set: (n) => `timedatectl set-timezone ${n.zone}`, ok: () => 'readlink -f /etc/localtime | grep -q "UTC$\\|UCT$\\|Universal$\\|Zulu$"' },
  gateway: { set: (n) => `ip route replace default via ${n.badGw} dev ${n.nic} onlink`, ok: networkOk },
  'no-route': { set: () => 'ip route del default', ok: networkOk },
  'link-down': { set: (n) => `ip link set ${n.nic} down`, ok: networkOk },
  suid: {
    set: (n) => `chmod 4755 /usr/local/bin/${n.helper}`,
    ok: (n) => `[ -x /usr/local/bin/${n.helper} ] && [ ! -u /usr/local/bin/${n.helper} ] && [ ! -g /usr/local/bin/${n.helper} ]`,
  },
  listener: {
    set: (n) => {
      const l = LISTENERS[n.listener]; const [name, kind] = l.unit.split('.');
      const text = kind === 'service'
        ? unit(l.unit, `[Unit]\nDescription=${l.name} server\n[Service]\nExecStart=/usr/bin/perl -MSocket -e 'socket S,PF_INET,SOCK_STREAM,0; setsockopt S,SOL_SOCKET,SO_REUSEADDR,1; bind S,sockaddr_in(${l.port},INADDR_ANY) or die; listen S,5; while(accept C,S){syswrite C,"220 ready\\\\r\\\\n"; close C}'\n[Install]\nWantedBy=multi-user.target`)
        : unit(l.unit, `[Unit]\nDescription=${l.name} server\n[Socket]\n${l.proto === 'tcp' ? 'ListenStream' : 'ListenDatagram'}=${l.port}\nAccept=${l.proto === 'tcp' ? 'yes' : 'no'}\n[Install]\nWantedBy=sockets.target`)
          + unit(`${name}${l.proto === 'tcp' ? '@' : ''}.service`, `[Unit]\nDescription=${l.name} server\n[Service]\nExecStart=/bin/cat\nStandardInput=socket`);
      return `${text}systemctl daemon-reload; systemctl enable -q --now ${l.unit}`;
    },
    ok: (n) => { const l = LISTENERS[n.listener]; return `! systemctl -q is-active ${l.unit} && ! systemctl -q is-enabled ${l.unit} 2>/dev/null && [ -z "$(ss -Hln${l.proto[0]} "sport = :${l.port}")" ]`; },
  },
  shadow: { set: () => 'chmod o+r,g+r /etc/shadow', ok: () => 'case $(stat -c %a /etc/shadow) in *0|0) true;; *) false;; esac' },
};

// Gives a freshly started machine its name, its network and its user, before a ticket breaks something.
// The far end of the cable is a small router in a network namespace: it answers pings and NTP.
// nsenter and perl are named because SELinux does not let "ip netns exec" start other programs from a service.
// There is no name server, and programs must learn that at once instead of waiting for one.
export const setup = (n, distro, host) => {
  const f = familyOf(distro);
  return `exec 2>&1
echo ${host} >/etc/hostname; hostname ${host}; printf '127.0.0.1 localhost\\n127.0.1.1 ${host}\\n${VAULT} vault-04\\n' >/etc/hosts
systemctl -q is-active systemd-resolved || { rm -f /etc/resolv.conf; echo '# No name server on this network' >/etc/resolv.conf; }
mkdir -p /run/rack; echo $(($(date +%s) - $(cut -d. -f1 /proc/uptime))) >/run/rack/clock
ip netns add uplink
ip link add ${n.nic} type veth peer name port1 netns uplink
ip addr add ${n.ip}/${n.prefix} dev ${n.nic}; ip link set ${n.nic} up
nsenter --net=/run/netns/uplink sh -c 'ip link set lo up; ip addr add ${n.gw}/${n.prefix} dev port1; ip addr add ${OUTSIDE}/32 dev lo; ip addr add ${VAULT}/32 dev lo; ip link set port1 up'
ip route replace default via ${n.gw}
systemd-run -q --unit=rack-router nsenter --net=/run/netns/uplink perl /usr/lib/rack/router
${f === 'deb' ? `mkdir -p /etc/systemd/timesyncd.conf.d; printf '[Time]\\nNTP=${n.gw}\\nFallbackNTP=\\n' >/etc/systemd/timesyncd.conf.d/rack.conf` : `echo 'server ${n.gw} iburst' >>/etc/chrony.conf; restorecon /etc/chrony.conf 2>/dev/null`}
systemctl restart ${timeUnit(f)}
useradd -m -s /bin/bash -G ${adminOf(f)},backup ${n.user}; echo '${n.user}:rack-${n.user}' | chpasswd
cp "$(command -v id)" /usr/local/bin/${n.helper}; chmod 755 /usr/local/bin/${n.helper}
systemctl enable -q --now ${n.pkg}
ls /var/log | wc -l >/run/rack/logs
true`;
};

// Damage that no ticket asks for. Prints one word for each kind.
export const harm = (id, n, f) => `[ $(($(ls /var/log | wc -l) * 2)) -ge $(cat /run/rack/logs) ] || echo logs
ss -Hltn 'sport = :22' | grep -q . || echo sshd
[ "$(stat -c %a /etc/passwd)" = 644 ] || echo etc
[ -u "$(command -v sudo)" ] || echo sudo
${TICKETS[id].harm ? `if ${TICKETS[id].harm(n, f)}; then echo ticket; fi` : ''}`;
