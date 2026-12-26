import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const window = {};
const context = vm.createContext({ window, TextEncoder, console, globalThis: window });
for (const f of ['rules', 'progress', 'sandbox', 'vi', 'drills/exam-101', 'drills/exam-102', 'drills']) {
  vm.runInContext(readFileSync(new URL(`../game/${f}.js`, import.meta.url), 'utf8'), context, { filename: `${f}.js` });
}
const { RackDrills: D, RackProgress: P, RackVi: VI } = window;
const META = window.RACK_ZERO_META ?? vm.runInContext('RACK_ZERO_META', context);
const plain = (v) => JSON.parse(JSON.stringify(v));

// Types a whole answer into a fresh drill and returns the result.
function answer(d, text) {
  const st = D.begin(d);
  if (d.kind === 'vi') { VI.type(st, text); return D.check(d, st); }
  return D.check(d, st, text);
}
const rightOf = (d) => [...(d.kind === 'choice' ? [] : [D.answerOf(d)]), ...(d.also || []), ...(d.kind === 'fact' ? d.accept : [])];

test('every drill is complete and has its own id', () => {
  const kinds = { shell: ['check', 'solve'], command: ['accept'], fact: ['accept'], regex: ['yes', 'no', 'solve'], vi: ['text', 'goal', 'solve'], choice: ['options'] };
  const ids = new Set();
  for (const d of D.ALL) {
    assert.match(d.id, /^\d{3}\.\d\/[a-z0-9-]{1,40}$/);
    assert.ok(!ids.has(d.id), `${d.id} is used twice`);
    ids.add(d.id);
    assert.ok(kinds[d.kind], `${d.id}: kind`);
    for (const k of ['ask', 'why', ...kinds[d.kind]]) assert.ok(d[k] !== undefined, `${d.id}: ${k}`);
    assert.equal(d.hints.length, 2, d.id);
    if (d.kind === 'choice') assert.ok(d.options.length === 4 && d.options.every((o) => o[0] && o[1]), d.id);
    else if (d.kind !== 'vi') assert.ok(d.traps?.length, `${d.id} names no common mistake`);
  }
});

test('all 42 objectives have drills, and the heavy ones have at least three', () => {
  for (const o of P.OBJECTIVES) {
    const list = D.ALL.filter((d) => D.objectiveOf(d) === o.id);
    assert.ok(list.length >= Math.min(o.weight, 3) && list.length >= 2, `${o.id} has ${list.length}`);
    if (o.weight < 3) continue;
    const kinds = new Set(list.map((d) => d.kind));
    if (META.CATALOG.some((c) => c.objectives.includes(o.id))) kinds.add('incident');
    assert.ok(kinds.size >= 2, `${o.id} has only ${[...kinds]}`);
  }
  assert.equal(P.OBJECTIVES.length, 42);
});

for (const d of D.ALL) {
  test(`${d.id}: right answers pass, nothing and hints do not`, () => {
    for (const text of rightOf(d)) {
      const r = answer(d, text);
      assert.ok(r.done, `${text} should pass: ${r.say} ${r.result?.tty ?? ''}`);
    }
    if (d.kind === 'command') for (const form of d.accept) assert.ok(answer(d, form.replace(/ \?\S+/g, '').replace(/([^\s"|]+)(?:\|[^\s"|]+)+/g, '$1')).done, form);
    if (d.kind === 'choice') {
      assert.ok(answer(d, 0) && D.check(d, {}, 0).done);
      for (const i of [1, 2, 3]) assert.ok(!D.check(d, {}, i).done);
      return;
    }
    if (d.kind !== 'vi') for (const text of ['', 'true', 'xyz']) assert.ok(!answer(d, text).done, `"${text}" must not pass`);
    // No hint may give the whole answer away. The answer has its own button.
    for (const h of d.hints) for (const text of rightOf(d)) if (text.length > 3) assert.ok(!h.includes(text), `the hint "${h}" holds the answer`);
  });
  if (d.traps) {
    test(`${d.id}: no trap catches a right answer`, () => {
      // A right answer never shows a trap, but a pattern that matches one is a sign of a wrong pattern.
      for (const text of [...rightOf(d), ...(d.accept || [])]) for (const [re] of d.traps) assert.ok(!re.test(text), `${re} matches ${text}`);
    });
  }
}

// Typical wrong answers: each must fail and show the message that explains the mistake.
const WRONG = `
101.2/previous-boot | journalctl -b | negative number
101.3/default-target | systemctl isolate multi-user.target | next boot
101.3/shutdown-warn | shutdown -r now | at once
102.2/install-mbr | grub-install /dev/sda1 | whole disk
102.4/owner-of-file | dpkg -L openssh-server | other way
102.4/purge | apt-get remove telnetd | keeps the configuration
102.5/query-file | rpm -ql tool-1.2.x86_64.rpm | installed package
103.1/quoting | echo "Cost:  $HOME" | Double quotes
103.1/quoting | echo Cost:  $HOME | Without quotes
103.1/export | EDITOR=vim | this shell only
103.1/run-local | hello | PATH
103.2/count-groups | cut -d, -f2 users.csv \\| uniq -c | Sort first
103.2/upper | tr a-z A-Z names.txt | standard input
103.3/copy-tree | cp site site.bak | recursive
103.3/copy-tree | mkdir site.bak; cp -r site/* site.bak | dot
103.3/find-big | find logs -type f -size 1M | plus sign
103.3/find-delete | rm work/*.tmp | subdirectories
103.3/tar-create | tar -cf etc.tar.gz etc | without compression
103.3/tar-extract | tar -xzf backup.tar.gz | current directory
103.3/dd-image | dd if=mbr.img of=/dev/sda bs=512 count=1 | overwrite the disk
103.4/split-streams | ./report > ok.txt 2>&1 | different files
103.4/both-append | ./report 2>&1 >> all.log | Order matters
103.4/tee | sort hosts.txt > sorted.txt | screen
103.4/xargs | rm *.old | d.old
103.5/nohup | nohup ./backup.sh | terminal
103.7/fixed | grep 1.50 prices.txt | any character
103.7/anchors | ^# | spaces
103.7/class | [0-9] | It misses 0\\|finds
104.3/mount-ro | mount /dev/sdb1 /mnt/data | can be written
104.5/octal | chmod 644 secret.txt | 0 for others
104.5/umask | umask 640 | take away
104.6/symlink | ln app-2.4 current | hard link
105.1/path-add | PATH=/home/lab/bin | old value
105.1/source | bash env.sh | child shell
105.2/test-file | [-f lock] \\|\\| echo missing | spaces
105.2/test-file | echo missing | depend
105.2/exit-status | echo 4 | guess
105.2/substitution | N=$(wc -l users.txt) | file name
105.2/substitution | N=3 | count
107.1/usermod-group | usermod -G web ana | replaces
107.1/lock | usermod -l ben | login name
107.2/crontab-line | 2 30 * * * /usr/local/bin/backup | minute comes first
107.2/crontab-line | 30 2 * * * root /usr/local/bin/backup | user name
107.2/crontab-steps | 15 * * * 1-5 /usr/local/bin/poll | once an hour
107.3/iconv | iconv -f UTF-8 -t ISO-8859-1 old.txt > new.txt | wrong way
108.1/hwclock | hwclock -s | other direction
109.1/broadcast | 192.168.10.255 | /24
109.3/default-route | route add default gw 10.0.0.1 | old tool
109.3/ss | ss -tln | process
109.4/dig-server | dig 9.9.9.9 example.com MX | sign in front
110.1/find-suid | find opt -perm 4000 | exactly
110.1/chage-max | chage -m 90 ana | minimum
110.2/disable-now | systemctl disable cups | until the next restart
110.3/copy-id | cat new.pub > .ssh/authorized_keys | overwrites
110.3/tunnel | ssh -L 5432:localhost:9000 db01 | local port
`.trim().split('\n').map((l) => l.split(' | ').map((x) => x.replaceAll('\\|', '|').trim()));

test('common mistakes get the message that explains them', () => {
  for (const [id, text, say] of WRONG) {
    const r = answer(D.get(id), text);
    assert.ok(!r.done, `${id}: ${text} must not pass`);
    assert.match(r.say, new RegExp(say.replace(/[.*+?^${}()[\]\\]/g, '\\$&')), `${id}: ${text}`);
  }
});

test('typed commands may use another order, long options and sudo', () => {
  const ok = [['107.1/useradd', 'sudo useradd --shell=/bin/bash -mc "Mika Sato" mika'], ['107.1/usermod-group', 'usermod --append --groups web ana'], ['109.3/ss', 'ss -plunt'.replace('u', '')], ['108.2/journal-unit', 'journalctl --priority=err --unit sshd.service'], ['109.3/default-route', 'ip r a default via 10.0.0.1 dev eth0'], ['103.3/dd-image', 'dd bs=512 count=1 of=mbr.img if=/dev/sda'], ['110.2/disable-now', 'systemctl --now disable cups.service'], ['104.2/du-summary', '/usr/bin/du -hs /var/log']];
  for (const [id, text] of ok) assert.ok(answer(D.get(id), text).done, `${id}: ${text}`);
  const bad = [['107.1/useradd', 'useradd -m mika'], ['107.1/usermod-group', 'usermod -aG web ben'], ['109.3/ss', 'ss -tlnp | grep ssh'], ['107.1/lock', 'passwd -l ana'], ['101.1/lspci-driver', 'lspci -k; rm x']];
  for (const [id, text] of bad) assert.ok(!answer(D.get(id), text).done, `${id}: ${text}`);
});

test('printing the expected text instead of finding it does not pass', () => {
  const d = D.get('103.7/fixed');
  const r = answer(d, 'head -n 1 prices.txt; tail -n 1 prices.txt');
  assert.ok(!r.done);
  assert.match(r.say, /content changes/);
});

test('a shell drill can be solved in several lines', () => {
  const d = D.get('103.3/tar-create');
  const st = D.begin(d);
  assert.ok(!D.check(d, st, 'ls etc').done);
  assert.ok(!D.check(d, st, 'tar -cf etc.tar etc').done);
  assert.ok(D.check(d, st, 'gzip etc.tar').done);
});

test('the plan mixes objectives and brings missed drills back first', () => {
  const today = 1000;
  let data = P.empty();
  const first = D.plan(data, { topic: '101', today, seed: 7 });
  assert.equal(first.length, 10);
  assert.ok(first.every((id) => Number(id.split('/')[0]) < 105));
  assert.ok(new Set(first.map((id) => id.split('/')[0])).size >= 5);
  assert.deepEqual(plain(D.plan(data, { topic: 'due', today, seed: 7 })), []);
  assert.deepEqual(plain(D.plan(data, { topic: '103.7', today, seed: 7 })).sort(), plain(D.ALL.filter((d) => d.id.startsWith('103.7/')).map((d) => d.id)).sort());
  const entry = (item, outcome) => ({ item, objectives: [item.split('/')[0]], outcome });
  data = P.record(data, entry(first[0], 'missed'), today);
  data = P.record(data, entry(first[1], 'unaided'), today);
  assert.equal(D.plan(data, { topic: '101', today: today + 1, seed: 9 })[0], first[0]);
  assert.equal(D.plan(data, { topic: 'due', today: today + 1, seed: 9 }).length, 2);
  assert.ok(D.plan(data, { topic: 'weak', today, seed: 9 }).every((id) => [first[0], first[1]].some((f) => f.split('/')[0] === id.split('/')[0])));
});

test('drill results survive export and import', () => {
  const data = P.record(P.empty(), { item: '103.7/anchors', objectives: ['103.7'], outcome: 'unaided' }, 5);
  assert.deepEqual(plain(P.parse(JSON.stringify(data))), plain(data));
});
