// Run with: node --test "tests/*.test.mjs"
// Drives the real parser and rules together: a typed command only "fixes" a fault
// when the rules tag the action it maps to as K?:follow.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const window = {};
const context = vm.createContext({ window });
for (const file of ['rules.js', 'shell-parser.js']) {
  vm.runInContext(fs.readFileSync(new URL(`../game/${file}`, import.meta.url), 'utf8'), context);
}
const { GAME_RULES: RULES, RackShell: SHELL, RACK_ZERO_META: META } = window;
const FAMILIES = ['deb', 'rhel', 'suse'];

function stateFor(fault, distro) {
  const d = META.DISTROS.find((x) => x.id === distro || x.family === distro);
  return {
    selectedBlade: 0,
    blades: [{
      ...META.BLADE_META[0],
      distroId: d.id, distroName: d.name, distroShort: d.shortName, distroFamily: d.family,
      adminGroup: d.adminGroup, authLog: d.authLog, sysLog: d.sysLog, firewall: d.firewall,
      promptStyle: d.promptStyle, fault,
    }],
  };
}

function run(fault, distro, cmd) {
  const state = stateFor(fault, distro);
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
  ['K7', 'deb', 'ip route del default'],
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
  for (const cmd of ['sed s/a/b/ f', 'tar czf a.tgz b', 'cp a b', 'crontab -e', 'vi f', 'fsck /dev/sdb1', 'lsblk', 'lsmod', 'lspci', 'lsusb', 'ssh-keygen']) {
    const r = run(null, 'deb', cmd);
    assert.equal(r.kind, 'unsupported', cmd);
    assert.match(r.out, /not simulated/);
  }
  assert.match(run(null, 'deb', 'frobnicate').out, /command not found/);
});

test('every catalog command does what its button says, on every distro', () => {
  for (const [ruleId, fault] of Object.entries(META.FAULT_CATALOG)) {
    for (const distro of META.DISTROS) {
      for (const action of fault.actions) {
        const state = stateFor(ruleId, distro.id);
        const typed = run(ruleId, distro.id, action.cmd);
        const button = RULES.tags(state, { id: action.id })[0].split(':')[1];
        assert.equal(typed.verdict, button === 'follow' ? 'fix' : 'penalty', `${distro.id}: ${action.cmd}`);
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
  assert.match(run('K6', 'deb', 'timedatectl').out, /slow|behind/);
  assert.match(run('K6', 'deb', 'curl https://vault-04:8443/').out, /not yet valid/);
});

test('command lists and pipes', () => {
  assert.equal(run('K1', 'deb', 'systemctl status legacy-sync && systemctl mask legacy-sync.service').verdict, 'fix');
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
