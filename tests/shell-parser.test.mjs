// Run with: node --test "tests/*.test.mjs"
// Drives the real parser and rules together: a typed command only "fixes" a fault
// when the rules tag the action it maps to as K?:follow.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const window = {};
const context = vm.createContext({ window, TextEncoder });
for (const file of ['rules.js', 'host.js', 'sandbox.js', 'shell-parser.js']) {
  vm.runInContext(fs.readFileSync(new URL(`../game/${file}`, import.meta.url), 'utf8'), context);
}
const { GAME_RULES: RULES, RackShell: SHELL, RackHost: HOST, RACK_ZERO_META: META } = window;
const FAMILIES = ['deb', 'rhel', 'suse'];

// `fault` is a code such as K3, or a code and an incident such as K3/zombie.
function stateFor(what, distro, n) {
  const [fault, incident] = what?.split('/') ?? [null];
  const d = META.DISTROS.find((x) => x.id === distro || x.family === distro);
  return {
    selectedBlade: 0,
    blades: [{
      ...META.BLADE_META[0],
      distroId: d.id, distroName: d.name, distroShort: d.shortName, distroFamily: d.family,
      adminGroup: d.adminGroup, authLog: d.authLog, sysLog: d.sysLog, firewall: d.firewall,
      promptStyle: d.promptStyle, fault, incident, n,
    }],
  };
}

const run = (fault, distro, cmd) => runOn(stateFor(fault, distro), cmd);

function runOn(state, cmd) {
  const result = SHELL.parseCommand(cmd, state);
  const tags = result.kind === 'action' ? RULES.tags(state, { id: result.actionId }) : [];
  const verdict = tags.some((t) => t.endsWith(':follow')) ? 'fix'
    : tags.some((t) => t.endsWith(':violate')) ? 'penalty' : result.kind;
  return { ...result, verdict };
}

const table = (name, verdictOk, rows) => {
  for (const [fault, distro, cmd] of rows) {
    test(`${name}: [${fault ?? 'healthy'}/${distro}] ${cmd}`, () => {
      const r = run(fault, distro, cmd);
      assert.ok(verdictOk(r), `got ${r.verdict}: ${r.text ?? r.out}`);
    });
  }
};

table('correct fix is accepted', (r) => r.verdict === 'fix', [
  ['K1', 'deb', 'systemctl mask legacy-sync.service'],
  ['K1', 'deb', 'systemctl mask legacy-sync'],
  ['K1', 'deb', 'sudo systemctl mask legacy-sync.service'],
  ['K1', 'deb', 'systemctl --now mask legacy-sync.service'],
  ['K1', 'deb', 'systemctl mask --now legacy-sync.service legacy-sync.socket'],
  ['K1', 'deb', 'systemctl disable --now legacy-sync.socket'],
  ['K2', 'deb', 'apt install --reinstall app-worker'],
  ['K2', 'deb', 'sudo apt install --reinstall app-worker'],
  ['K2', 'deb', 'apt-get install --reinstall -y app-worker'],
  ['K2', 'rhel', 'dnf reinstall app-worker'],
  ['K2', 'rhel', 'sudo dnf reinstall -y app-worker'],
  ['K2', 'rhel', 'yum reinstall app-worker'],
  ['K2', 'suse', 'zypper in -f app-worker'],
  ['K2', 'suse', 'zypper install --force app-worker'],
  ['K3', 'deb', 'kill 1842'],
  ['K3', 'deb', 'kill -15 1842'],
  ['K3', 'deb', 'kill -TERM 1842'],
  ['K3', 'deb', 'kill -SIGTERM 1842'],
  ['K3', 'deb', 'kill -s TERM 1842'],
  ['K3', 'deb', 'kill -s 15 1842'],
  ['K3', 'deb', 'pkill app-worker'],
  ['K3', 'deb', 'killall app-worker'],
  ['K3', 'deb', 'systemctl restart app-worker'],
  ['K4', 'deb', 'truncate -s 0 /proc/1842/fd/4'],
  ['K4', 'deb', 'sudo truncate --size=0 /proc/1842/fd/4'],
  ['K4', 'deb', 'truncate -s0 /proc/1842/fd/4'],
  ['K4', 'deb', ': > /proc/1842/fd/4'],
  ['K4', 'deb', '> /proc/1842/fd/4'],
  ['K4', 'deb', 'cat /dev/null > /proc/1842/fd/4'],
  ['K4', 'deb', 'systemctl restart app-worker'],
  ['K5', 'deb', 'usermod -aG sudo opsbot'],
  ['K5', 'deb', 'usermod -a -G sudo opsbot'],
  ['K5', 'deb', 'usermod --append --groups sudo opsbot'],
  ['K5', 'deb', 'usermod -G sudo -a opsbot'],
  ['K5', 'deb', 'gpasswd -a opsbot sudo'],
  ['K5', 'deb', 'adduser opsbot sudo'],
  ['K5', 'rhel', 'usermod -aG wheel opsbot'],
  ['K5', 'suse', 'sudo usermod -aG wheel opsbot'],
  ['K6', 'deb', 'timedatectl set-ntp true'],
  ['K6', 'deb', 'timedatectl set-ntp yes'],
  ['K6', 'deb', 'timedatectl set-ntp 1'],
  ['K6', 'deb', 'systemctl enable --now systemd-timesyncd'],
  ['K6', 'rhel', 'systemctl enable --now chronyd'],
  ['K7', 'deb', 'ip route replace default via 10.20.4.1'],
  ['K7', 'deb', 'ip r replace default via 10.20.4.1 dev eth0'],
  ['K7', 'deb', 'sudo ip route change default via 10.20.4.1'],
  ['K8', 'deb', 'chmod u-s /usr/local/bin/diag-helper'],
  ['K8', 'rhel', 'chmod 0755 /usr/local/bin/diag-helper'],
  ['K8', 'suse', 'chmod 755 /usr/local/bin/diag-helper'],
]);

const notFix = (r) => r.verdict !== 'fix' && !/resolved|repaired|cleanly/i.test(`${r.text ?? ''}${r.out ?? ''}`);
table('wrong command is not a fix', notFix, [
  ['K1', 'deb', 'systemctl mask sshd.service'],
  ['K1', 'deb', 'systemctl mask'],
  ['K1', 'deb', 'echo nofail mount'],
  ['K1', 'deb', 'echo systemctl mask legacy-sync.service'],
  ['K1', 'deb', 'systemctl mask typo.service'],
  ['K1', 'deb', 'systemctl stop legacy-sync.service'],
  ['K1', 'deb', 'systemctl stop legacy-sync.socket'],
  ['K2', 'deb', 'apt remove app-worker'],
  ['K2', 'deb', 'apt update'],
  ['K2', 'deb', 'apt install app-worker'],
  ['K2', 'deb', 'apt install --reinstall nginx'],
  ['K2', 'deb', 'dpkg -V app-worker'],
  ['K2', 'rhel', 'dnf remove -y app-worker'],
  ['K2', 'suse', 'zypper refresh'],
  ['K2', 'suse', 'zypper in app-worker'],
  ['K3', 'deb', 'kill -15 1'],
  ['K3', 'deb', 'kill -15 99999'],
  ['K3', 'deb', 'kill -HUP 1842'],
  ['K3', 'deb', 'kill'],
  ['K3', 'deb', 'echo hi 2>&1'],
  ['K4', 'deb', 'truncate -s 0 /etc/passwd'],
  ['K4', 'deb', 'chmod 600 /etc/passwd'],
  ['K4', 'deb', 'truncate'],
  ['K4', 'deb', 'truncate -s 0 /var/log/app.log'],
  ['K4', 'deb', 'chmod 2770 /srv/team'],
  ['K4', 'deb', 'echo hi >> /proc/1842/fd/4'],
  ['K5', 'deb', 'usermod -aG sudo nobody'],
  ['K5', 'deb', 'usermod -aG sudo'],
  ['K5', 'deb', 'usermod -aG sudo opsbott'],
  ['K5', 'rhel', 'gpasswd -d opsbot wheel'],
  ['K6', 'deb', 'chronyc burst'],
  ['K6', 'deb', 'timedatectl set-ntp false'],
  ['K6', 'deb', 'timedatectl set-ntp'],
  ['K7', 'deb', 'ip route del default via 10.20.4.1'],
  ['K7', 'deb', 'ip route replace default via 10.20.4.10'],
  ['K7', 'deb', 'ip route replace default via 10.20.4.63'],
  ['K7', 'deb', 'ip route replace 10.9.0.0/24 via 10.20.4.1'],
  ['K8', 'deb', 'ufw allow 23/tcp'],
  ['K8', 'deb', 'ufw allow 8443/tcp'],
  ['K8', 'rhel', 'firewall-cmd --panic-on'],
  ['K8', 'rhel', 'chmod u-s /usr/bin/passwd'],
  ['K8', 'deb', 'chmod 4755 /usr/local/bin/diag-helper'],
]);

table('damaging command costs points', (r) => r.verdict === 'penalty' && r.reason, [
  ['K1', 'deb', 'systemctl mask sshd.service'],
  ['K2', 'deb', 'apt remove app-worker'],
  ['K2', 'rhel', 'dnf remove -y app-worker'],
  ['K2', 'suse', 'zypper rm app-worker'],
  ['K4', 'deb', 'truncate -s 0 /etc/passwd'],
  ['K5', 'deb', 'usermod -aG sudo nobody'],
  ['K8', 'deb', 'ip route del default'],
  ['K8', 'rhel', 'chmod u-s /usr/bin/passwd'],
  ['K8', 'deb', 'chmod 777 /usr/local/bin/diag-helper'],
  ['K8', 'rhel', 'firewall-cmd --panic-on'],
]);

table('designed misconception still costs points', (r) => r.verdict === 'penalty', [
  ['K1', 'deb', 'systemctl disable legacy-sync.service'],
  ['K2', 'rhel', 'apt install --reinstall app-worker'],
  ['K2', 'deb', 'dnf reinstall app-worker'],
  ['K3', 'deb', 'kill -9 1842'],
  ['K3', 'deb', 'kill -s KILL 1842'],
  ['K3', 'deb', 'pkill -9 app-worker'],
  ['K4', 'deb', 'rm -rf /var/log/*'],
  ['K5', 'deb', 'usermod -G sudo opsbot'],
  ['K5', 'rhel', 'usermod -aG sudo opsbot'],
  ['K6', 'deb', 'curl -k https://vault-04:8443/'],
  ['K6', 'deb', 'curl -sk https://vault-04:8443/'],
  ['K7', 'deb', 'ip route replace default via 10.20.4.65'],
  ['K8', 'deb', 'find / -perm -4000 -exec chmod u-s {} +'],
]);

test('no damaging command changes a healthy blade', () => {
  for (const cmd of ['rm -rf /etc', 'truncate -s 0 /etc/passwd', 'chmod 777 /srv/team', 'apt remove app-worker', 'kill -9 1842']) {
    const r = run(null, 'deb', cmd);
    assert.equal(r.kind, 'error', cmd);
  }
});

test('healthy hosts do not claim their own tools or groups are missing', () => {
  assert.doesNotMatch(run(null, 'deb', 'ufw allow 8443/tcp').out, /not found/);
  assert.doesNotMatch(run(null, 'deb', 'usermod -aG sudo opsbot').out, /does not exist/);
  assert.match(run(null, 'rhel', 'ufw allow 8443/tcp').out, /not found/);
  assert.match(run(null, 'rhel', 'usermod -aG sudo opsbot').out, /does not exist/);
});

test('real commands the lab lacks are not called wrong', () => {
  for (const cmd of ['crontab -e', 'fsck /dev/sdb1', 'diff a b', 'lsmod', 'lspci', 'lsusb', 'ssh-keygen']) {
    const r = run(null, 'deb', cmd);
    assert.equal(r.kind, 'unsupported', cmd);
    assert.match(r.out, /not simulated/);
  }
  assert.match(run(null, 'deb', 'frobnicate').out, /command not found/);
});

const everyIncident = Object.entries(META.INCIDENTS).flatMap(([rule, list]) => list.map((inc) => ({ rule, inc, what: `${rule}/${inc.id}` })));

test('every button command does what its button says, for every incident, distro and set of names', () => {
  for (const { rule, what } of everyIncident) {
    for (const distro of META.DISTROS) {
      for (const seed of [0, 1, 2, 3, 4, 5]) {
        const names = seed ? META.rollNames(seed, seed % 4, seed) : undefined;
        for (const action of META.FAULT_CATALOG[rule].actions) {
          const state = stateFor(what, distro.id, names);
          assert.equal(HOST.isFixed(state.blades[0]), false, `${what} starts broken`);
          const { cmd, label } = META.describeAction(state.blades[0], action);
          assert.ok(label && !/undefined/.test(cmd), `${what}: ${cmd}`);
          const button = RULES.tags(state, { id: action.id })[0].split(':')[1];
          const typed = runOn(state, cmd);
          assert.equal(typed.verdict, button === 'follow' ? 'fix' : 'penalty', `${what} on ${distro.id}: ${cmd}\n${typed.text ?? typed.out}`);
        }
      }
    }
  }
});

test('one command claims only one repair', () => {
  const text = (f, cmd) => run(f, 'deb', cmd).text;
  assert.doesNotMatch(text('K1', 'systemctl mask legacy-sync.service'), /fstab|nofail/);
  assert.doesNotMatch(text('K3', 'kill 1842'), /zombie|reap|stderr/i);
  assert.doesNotMatch(text('K4', 'truncate -s 0 /proc/1842/fd/4'), /inode|2770|sticky/i);
  assert.doesNotMatch(text('K5', 'usermod -aG sudo opsbot'), /cron/i);
  assert.doesNotMatch(text('K7', 'ip route replace default via 10.20.4.1'), /hosts/);
  assert.doesNotMatch(text('K8', 'chmod u-s /usr/local/bin/diag-helper'), /firewall|port/i);
});

test('K3 shows no zombie, and K4 is a block shortage rather than an inode shortage', () => {
  assert.doesNotMatch(run('K3', 'deb', 'ps aux').out, /defunct/);
  assert.match(run('K4', 'deb', 'df -h').out, /100%/);
  assert.doesNotMatch(run('K4', 'deb', 'df -i').out, /100%/);
  assert.match(run('K4', 'deb', 'lsof +L1').out, /deleted/);
  assert.match(SHELL.parseCommand('man kill', stateFor(null, 'deb')).out, /parent/);
});

test('log files match the distro', () => {
  assert.equal(run(null, 'ubuntu-24.04', 'cat /var/log/auth.log').exitCode, 0);
  assert.equal(run(null, 'debian-12', 'cat /var/log/auth.log').exitCode, 1);
  assert.match(run(null, 'debian-12', 'cat /var/log/auth.log').out, /journalctl/);
  assert.equal(run(null, 'rocky-9', 'cat /var/log/auth.log').exitCode, 1);
  assert.equal(run(null, 'rocky-9', 'cat /var/log/secure').exitCode, 0);
});

test('a slow clock makes certificates not yet valid', () => {
  assert.match(run('K6', 'deb', 'timedatectl').out, /synchronized: no\n.*NTP service: inactive/);
  assert.match(run('K6', 'deb', 'curl https://vault-04:8443/').out, /not yet valid/);
});

test('command lists and pipes', () => {
  assert.equal(run('K1', 'deb', 'systemctl status ssh && systemctl mask legacy-sync.service').verdict, 'fix');
  assert.notEqual(run('K8', 'deb', 'frobnicate && chmod u-s /usr/local/bin/diag-helper').verdict, 'fix');
  assert.equal(run('K8', 'deb', 'frobnicate; chmod u-s /usr/local/bin/diag-helper').verdict, 'fix');
  assert.equal(run('K8', 'deb', 'frobnicate || chmod u-s /usr/local/bin/diag-helper').verdict, 'fix');
  assert.notEqual(run('K8', 'deb', 'ls /tmp || chmod u-s /usr/local/bin/diag-helper').verdict, 'fix');
  const piped = run('K3', 'deb', 'ps aux | grep app-worker');
  assert.match(piped.out, /app-worker/);
  assert.doesNotMatch(piped.out, /USER +PID/);
  assert.equal(run('K3', 'deb', 'ps aux | wc -l').out.trim(), String(run('K3', 'deb', 'ps aux').out.split('\n').length));
  assert.equal(run('K1', 'deb', "echo 'systemctl mask legacy-sync.service; true'").verdict, 'diag');
});

test('odd input never throws and never fixes anything', () => {
  const odd = ['&&', '|', ';', '>', '> ', "'", '"abc', 'sudo', 'sudo -u opsbot id', 'ls |', '| ls', 'kill -s', 'kill -', 'chmod', 'chmod u-s',
    'chmod zz /tmp', 'ip', 'ip route', 'ip route replace', 'ip route replace default via', 'usermod', 'usermod -G', 'usermod -a opsbot', 'find', 'grep', 'grep x',
    'cat', 'cat /nope', 'rm', 'constructor', '__proto__', 'toString', 'man constructor', 'systemctl', 'systemctl constructor', 'cat constructor', 'timedatectl foo', '\\', '$(rm -rf /)', 'a=1'];
  for (const fault of [null, ...Object.keys(META.FAULT_CATALOG)]) {
    for (const distro of FAMILIES) {
      for (const cmd of odd) {
        const r = run(fault, distro, cmd);
        assert.ok(r.kind, cmd);
        assert.notEqual(r.verdict, 'fix', `${fault} ${cmd}`);
        if (r.kind !== 'action' && r.kind !== 'noop') assert.equal(typeof r.out, 'string', cmd);
      }
    }
  }
});

// Types the lines in order on one blade and returns the verdict of each.
function session(what, distro, lines) {
  const state = stateFor(what, distro);
  return lines.map((cmd) => runOn(state, cmd));
}

test('a fault can be fixed in steps, and only the last step counts', () => {
  const steps = [
    ['K1/socket', 'deb', ['systemctl disable legacy-sync.socket', 'systemctl stop legacy-sync.socket']],
    ['K1/socket', 'deb', ['systemctl mask legacy-sync.socket', 'systemctl stop legacy-sync.socket']],
    ['K1/startup', 'rhel', ['systemctl start legacy-sync', 'systemctl enable legacy-sync']],
    ['K1/timer', 'suse', ['systemctl stop legacy-sync.timer', 'systemctl disable legacy-sync.timer']],
    ['K4/big-log', 'deb', ['rm /var/log/app-worker/debug.log', 'systemctl restart app-worker']],
    ['K4/inodes', 'deb', ['rm -rf /var/spool/app-worker/sessions', 'mkdir /var/spool/app-worker/sessions']],
    ['K5/no-user', 'rhel', ['useradd -m opsbot', 'usermod -aG wheel opsbot']],
    ['K5/locked', 'suse', ['passwd -u opsbot', 'gpasswd -a opsbot wheel']],
    ['K5/two-groups', 'deb', ['usermod -aG webops opsbot', 'usermod -aG sudo opsbot']],
    ['K6/slow', 'rhel', ['systemctl start chronyd', 'systemctl enable chronyd']],
    ['K7/gateway', 'deb', ['ip route del default', 'ip route add default via 10.20.4.1']],
    ['K7/link-down', 'deb', ['ip link set eth0 up', 'ip route add default via 10.20.4.1']],
    ['K8/listener', 'deb', ['systemctl stop telnet.socket', 'systemctl disable telnet.socket']],
  ];
  for (const [what, distro, lines] of steps) {
    const [first, second] = session(what, distro, lines);
    assert.ok(first.kind === 'info' && first.still, `${what}: ${lines[0]} gave ${first.verdict}`);
    assert.equal(second.verdict, 'fix', `${what}: ${lines[1]}`);
  }
});

test('other valid routes fix a fault too', () => {
  for (const [what, distro, cmd] of [
    ['K3/zombie', 'deb', 'kill 1840'], ['K3/nice', 'deb', 'renice 15 1877'], ['K3/nice', 'deb', 'renice -n 19 -p 1877'],
    ['K4/open-deleted', 'deb', 'kill -HUP 1840'], ['K4/inodes', 'deb', 'find /var/spool/app-worker/sessions -type f | xargs rm'],
    ['K4/inodes', 'deb', 'find /var/spool/app-worker/sessions -type f -exec rm {} +'], ['K4/big-log', 'deb', ': > /var/log/app-worker/debug.log'],
    ['K5/two-groups', 'deb', 'usermod -G backup,sudo,webops opsbot'], ['K6/timezone', 'suse', 'ln -sf /usr/share/zoneinfo/UTC /etc/localtime'],
    ['K8/shadow', 'deb', 'chmod 640 /etc/shadow'], ['K8/shadow', 'rhel', 'chmod 0 /etc/shadow'], ['K8/suid', 'deb', 'find /usr/local -perm -4000 -exec chmod u-s {} +'],
  ]) assert.equal(run(what, distro, cmd).verdict, 'fix', `${what}: ${cmd}`);
});

test('commands that do not reach the cause leave the fault open', () => {
  for (const [what, distro, cmd] of [
    ['K2/lost-file', 'deb', 'systemctl restart app-worker'], ['K2/lost-file', 'rhel', 'dnf install app-worker'], ['K2/not-installed', 'rhel', 'dnf reinstall app-worker'],
    ['K3/zombie', 'deb', 'kill -9 1853'], ['K3/zombie', 'deb', 'kill 1842'], ['K4/inodes', 'deb', 'rm /var/spool/app-worker/sessions/*'],
    ['K4/inodes', 'deb', 'truncate -s 0 /var/log/app-worker/access.log'], ['K4/big-log', 'deb', 'rm /var/log/app-worker/debug.log'],
    ['K6/slow', 'deb', 'date -s "2025-12-16 00:12"'], ['K6/timezone', 'deb', 'timedatectl set-ntp true'], ['K6/fast', 'rhel', 'timedatectl set-ntp true'], ['K7/gateway', 'deb', 'ip route add default via 10.20.4.1'],
    ['K7/link-down', 'deb', 'ip route add default via 10.20.4.1'], ['K8/listener', 'deb', 'systemctl disable telnet.socket'],
  ]) assert.ok(['info', 'error', 'diag'].includes(run(what, distro, cmd).verdict), `${what}: ${cmd}`);
});

test('diagnostics show the cause, and the change after a repair step', () => {
  assert.match(run('K3/zombie', 'deb', 'ps -ef').out, /1840 \[app-worker\] <defunct>/);
  assert.match(run('K4/inodes', 'deb', 'df -i').out, /100%/);
  assert.doesNotMatch(run('K4/inodes', 'deb', 'df -h').out, /100%/);
  assert.match(run('K5/locked', 'deb', 'passwd -S opsbot').out, /^opsbot L/);
  assert.match(run('K6/fast', 'deb', 'curl https://vault-04:8443/').out, /expired/);
  assert.match(run('K8/listener', 'deb', 'ss -tulnp').out, /0\.0\.0\.0:23 /);
  const [, , after] = session('K4/big-log', 'deb', ['df -h', 'rm /var/log/app-worker/debug.log', 'lsof +L1']);
  assert.match(after.out, /debug\.log \(deleted\)/);
});

test('looking around never prints the fix', () => {
  const look = ['systemctl status', 'journalctl', 'ps aux', 'ps -ef', 'df -h', 'df -i', 'lsof +L1', 'id opsbot', 'timedatectl', 'ip route', 'ip addr', 'ss -tulnp', 'find / -perm -4000', 'ls -l /etc/shadow', 'help'];
  for (const { what } of everyIncident) {
    const state = stateFor(what, 'deb');
    const answer = META.fixCommand(state.blades[0]);
    for (const cmd of look) assert.ok(!runOn(state, cmd).out.includes(answer), `${what}: ${cmd}`);
  }
});

test('hints lead up to the command without giving it away', () => {
  for (const { what } of everyIncident) {
    for (const distro of META.DISTROS) {
      const lesson = HOST.lessonOf(stateFor(what, distro.id).blades[0]);
      assert.equal(lesson.hints.length, 3, what);
      for (const h of lesson.hints) assert.ok(!h.includes(lesson.answer) && !/undefined/.test(h), `${what}: ${h}`);
      assert.match(lesson.hints[2], /__/, `${what} has blanks`);
      assert.equal(run(what, distro.id, lesson.answer).verdict, 'fix', what);
      assert.ok(lesson.title && lesson.why && lesson.harm);
    }
  }
});

test('the same fault needs a different command from shift to shift', () => {
  for (const rule of Object.keys(META.INCIDENTS)) {
    const cmds = new Set();
    for (let seed = 1; seed <= 40; seed++) {
      const state = stateFor(`${rule}/${META.INCIDENTS[rule][seed % META.INCIDENTS[rule].length].id}`, 'deb', META.rollNames(seed, seed % 4, 1));
      cmds.add(META.fixCommand(state.blades[0]));
    }
    assert.ok(cmds.size >= 3, `${rule}: ${cmds.size} commands`);
  }
});

// Expected values and their sources: design/distro-facts.md.
test('accounts, sudo and cron follow each distro', () => {
  const expected = {
    'ubuntu-24.04': { rule: /^%sudo\s/m, set: ' P ', home: 'drwxr-x---', bare: false, cron: 'cron' },
    'debian-12': { rule: /^%sudo\s/m, set: ' P ', home: 'drwxr-xr-x', bare: false, cron: 'cron' },
    'rocky-9': { rule: /^%wheel\s/m, set: ' PS ', home: 'drwx------', bare: true, cron: 'crond' },
    'fedora-41': { rule: /^%wheel\s/m, set: ' P ', home: 'drwx------', bare: true, cron: 'crond' },
    'opensuse-15.6': { rule: /^# Defaults targetpw[\s\S]*^%wheel\s/m, set: ' P ', home: 'drwx------', bare: true, cron: 'cron' },
  };
  for (const [distro, want] of Object.entries(expected)) {
    const state = stateFor(null, distro);
    const out = (cmd) => { const r = runOn(state, cmd); return r.out ?? r.text ?? ''; };
    assert.match(out('cat /etc/sudoers'), want.rule, distro);
    assert.ok(out('passwd -S root').includes(want.set), distro);
    out('useradd -m newone');
    assert.ok(out('ls -ld /home/newone').startsWith(want.home), `${distro}: ${out('ls -ld /home/newone')}`);
    out('useradd second');
    assert.equal(out('ls -ld /home/second').startsWith('d'), want.bare, distro);
    assert.match(out(`systemctl status ${want.cron}`), /active/, distro);
  }
});

// Each row was compared with the real tool, or with the text inside its program. See design/distro-facts.md.
test('messages and exit codes match the real tools', () => {
  for (const [what, distro, cmd, exit, text] of [
    [null, 'ubuntu-24.04', 'systemctl enable nope', 1, /^Failed to enable unit: Unit file nope\.service does not exist\.$/],
    [null, 'ubuntu-24.04', 'systemctl stop nope', 5, /^Failed to stop nope\.service: Unit nope\.service not loaded\.$/],
    [null, 'ubuntu-24.04', 'systemctl is-enabled nope', 4, /^not-found$/],
    [null, 'rocky-9', 'systemctl is-enabled nope', 1, /^Failed to get unit file state for nope\.service/],
    [null, 'ubuntu-24.04', 'systemctl is-failed nope', 4, /^inactive$/],
    ['K1/socket', 'ubuntu-24.04', 'systemctl disable legacy-sync.socket', 0, /^Removed "\/etc\/systemd\/system\/sockets\.target\.wants\/legacy-sync\.socket"\.$/],
    ['K1/timer', 'fedora-41', 'systemctl disable legacy-sync.timer', 0, /^Removed '\/etc\/systemd\/system\/timers\.target\.wants\/legacy-sync\.timer'\.$/],
    ['K1/socket', 'ubuntu-24.04', 'systemctl stop legacy-sync', 0, /^Stopping 'legacy-sync\.service', but its triggering units are still active:/],
    ['K1/socket', 'debian-12', 'systemctl stop legacy-sync', 0, /^Warning: Stopping legacy-sync\.service, but it can still be activated by:/],
    ['K6/fast', 'ubuntu-24.04', 'systemctl status systemd-timesyncd', 3, /Loaded: masked \(Reason: Unit systemd-timesyncd\.service is masked\.\)/],
    ['K6/fast', 'ubuntu-24.04', 'timedatectl', 0, /NTP service: n\/a/],
    ['K6/fast', 'ubuntu-24.04', 'timedatectl set-ntp true', 1, /^Failed to set ntp: NTP not supported$/],
    ['K6/timezone', 'ubuntu-24.04', 'timedatectl set-time 00:00', 1, /^Failed to set time: Automatic time synchronization is enabled$/],
    [null, 'ubuntu-24.04', 'timedatectl set-ntp maybe', 1, /^Failed to parse NTP setting 'maybe': Invalid argument$/],
    ['K2/corrupt', 'rocky-9', 'rpm -V app-worker', 1, /^S\.5\.\.\.\.T\. {4}\/usr\/sbin\/app-worker$/],
    ['K2/corrupt', 'ubuntu-24.04', 'dpkg -V app-worker', 1, /^\?\?5\?{6} {3}\/usr\/sbin\/app-worker$/],
    [null, 'ubuntu-24.04', 'apt frobnicate', 100, /^E: Invalid operation frobnicate$/],
    [null, 'rocky-9', 'rpm -q', 1, /^rpm: no arguments given for query$/],
    [null, 'ubuntu-24.04', 'gpasswd -a zork sudo', 3, /user 'zork' does not exist/],
    [null, 'ubuntu-24.04', 'gpasswd -a opsbot zork', 3, /^gpasswd: group 'zork' does not exist in \/etc\/group$/],
    ['K5/locked', 'rocky-9', 'passwd -u opsbot', 0, /^Unlocking password for user opsbot\.\npasswd: Success$/],
    ['K5/group', 'ubuntu-24.04', 'sudo -l -U opsbot', 0, /not allowed to run sudo/],
    ['K7/gateway', 'ubuntu-24.04', 'ip route foo', 255, /is unknown/],
    ['K7/gateway', 'ubuntu-24.04', 'ip route replace default via foo', 1, /^Error: any valid address is expected rather than "foo"\.$/],
    ['K3', 'ubuntu-24.04', 'renice abc -p 1842', 1, /^renice: invalid priority 'abc'$/],
    [null, 'ubuntu-24.04', 'ls -l /etc/ssh/sshd_config', 0, /^-rw-r--r--/],
    [null, 'rocky-9', 'ls -l /etc/ssh/sshd_config', 0, /^-rw-------/],
    [null, 'rocky-9', 'ls -l /usr/bin/sudo', 0, /^---s--x--x/],
    [null, 'ubuntu-24.04', 'ufw status', 0, /^Status: active\n\nTo {25}Action {6}From$/m],
    [null, 'rocky-9', 'firewall-cmd --state', 0, /^running$/],
  ]) {
    const r = run(what, distro, cmd);
    assert.equal(r.exitCode, exit, `${distro}: ${cmd}: ${r.out}`);
    assert.match(r.out, text, `${distro}: ${cmd}`);
  }
});

test('apt reinstall installs a missing package, and dnf reinstall refuses', () => {
  assert.equal(run('K2/not-installed', 'deb', 'apt reinstall app-worker').verdict, 'fix');
  assert.equal(run('K2/not-installed', 'rhel', 'dnf reinstall app-worker').exitCode, 1);
});

test('the network address costs points as a gateway, but the kernel gives no error', () => {
  const r = run('K7/gateway', 'deb', 'ip route replace default via 10.20.4.0');
  assert.equal(r.verdict, 'penalty');
  assert.doesNotMatch(r.text, /Nexthop/);
});

// The blade's basic commands. Each session runs on one blade: [typed line, expected output, exit code].
const BASICS = [
  ['ls', 'notes.txt'], ['ls -A | cat', '.bashrc\nnotes.txt'], ['pwd', '/root'],
  ['cd /etc/ssh', ''], ['ls', 'sshd_config'], ['cat ../hostname', 'gw-01'], ['cd nope', 'bash: cd: nope: No such file or directory', 1], ['cd -', '/root'],
  ['mkdir -p d/e && touch d/a d/e/b && find d -type f', 'd/a\nd/e/b'], ['ls d', 'a  e'], ['cp d/a c && mv c d/z && ls d', 'a  e  z'], ['rm d', "rm: cannot remove 'd': Is a directory", 1], ['rm -r d; ls', 'notes.txt'],
  ['mkdir empty; ls empty', ''], ['echo one > f; echo two >> f; cat f', 'one\ntwo'], ['sed -i s/one/1/ f; head -1 f', '1'], ['wc -l < f', '2'],
  ['truncate -s 0 f; ls -l f | cut -c1-10', '-rw-r--r--'], ['chmod 600 f; stat -c %a f', '600'], ['ln -s f g; readlink g', 'f'], ['ls -l g | cut -d" " -f1', 'lrwxrwxrwx'],
  ['X=5; echo $X $HOME', '5 /root'], ['echo $X', '5'], ['for i in 1 2; do echo n$i; done', 'n1\nn2'], ['echo $(whoami)', 'root'], ['nosuch; echo $?', 'bash: nosuch: command not found\n127'],
  ['cut -d: -f1 /etc/passwd | head -1', 'root'], ["ps -ef | awk '$2 == 1 {print $NF}'", '/usr/lib/systemd/systemd'], ['pgrep nothing | wc -l', '0'],
  ['uname -r', '6.8.0'], ['rm -rf empty f g; ls', 'notes.txt'], ['/usr/bin/ls /home', 'opsbot'], ['sudo cat /etc/hostname', 'gw-01'], ['ls missing', "ls: cannot access 'missing': No such file or directory", 2],
];

test('basic commands answer as on a real console, on every distro', () => {
  for (const { id } of META.DISTROS) {
    const state = stateFor(null, id);
    for (const [cmd, want, exit = 0] of BASICS) {
      const r = runOn(state, cmd);
      assert.equal(r.out, want, `${id}: ${cmd}`);
      assert.equal(r.exitCode, exit, `${id}: ${cmd}`);
    }
  }
});

test('the prompt follows cd, and each blade keeps its own directory', () => {
  for (const [distro, want] of [['ubuntu-24.04', 'root@gw-01:/etc/ssh# '], ['rocky-9', '[root@gw-01 ssh]# '], ['opensuse-15.6', 'gw-01:/etc/ssh # ']]) {
    const state = stateFor(null, distro);
    runOn(state, 'cd /etc/ssh');
    assert.equal(SHELL.promptFor(state.blades[0]), want);
  }
});

test('relative paths and copies cannot get around the guard on system files', () => {
  for (const cmd of ['cd /etc; rm passwd', 'cd /; rm -r etc', 'mv /etc/passwd /tmp', 'find /etc -name passwd -delete', 'find /etc -name group -exec rm {} \\;', 'echo passwd | xargs -I{} rm /etc/{}', 'for f in /etc/*; do rm $f; done', 'bash -c "rm /etc/hosts"', '> /etc/fstab', 'cp /dev/null /etc/fstab']) {
    const state = stateFor('K8/suid', 'deb');
    const r = runOn(state, cmd);
    assert.equal(r.verdict, 'penalty', cmd);
    for (const f of ['passwd', 'hosts', 'group', 'fstab']) assert.ok(runOn(state, `test -s /etc/${f} && echo ok`).out === 'ok', `${cmd}: ${f}`);
  }
});

test('making files does not touch the ticket, and fixes also work with shell features', () => {
  assert.equal(run('K8/suid', 'deb', 'touch /tmp/a; echo hi > ~/b').still, undefined);
  for (const [what, cmd] of [
    ['K3', 'kill $(pgrep app-worker | tail -1)'], ['K8/suid', 'cd /usr/local/bin && chmod u-s diag-helper'], ['K8/suid', 'F=/usr/local/bin/diag-helper; chmod 755 $F'],
    ['K4/big-log', 'cd /var/log/app-worker; > debug.log'], ['K4/open-deleted', 'cp /dev/null /proc/1842/fd/4'], ['K5', 'for g in sudo; do usermod -aG $g opsbot; done'],
  ]) assert.equal(run(what, 'deb', cmd).verdict, 'fix', `${what}: ${cmd}`);
});

test('a full disk refuses new content, and a moved log keeps its space', () => {
  const state = stateFor('K4/big-log', 'deb');
  assert.match(runOn(state, 'echo hi > /tmp/a').out, /No space left on device/);
  assert.notEqual(runOn(state, 'mv /var/log/app-worker/debug.log /root/').verdict, 'fix');
  assert.match(runOn(state, 'df -h').out, /100%/);
});

test('the blade state survives a copy as JSON', () => {
  const state = stateFor(null, 'deb');
  runOn(state, 'cd /tmp; X=1; f() { echo in $X; }; touch a');
  const copy = JSON.parse(JSON.stringify(state));
  assert.equal(runOn(copy, 'f; ls').out, 'in 1\na');
});

test('options the lab lacks are not called wrong', () => {
  for (const cmd of ['ls -Z', 'sort --parallel=2 notes.txt', 'awk "BEGIN{x=1} END{print x}"', 'cat <<EOF', 'vi notes.txt', 'exit']) assert.equal(run(null, 'deb', cmd).kind, 'unsupported', cmd);
});
