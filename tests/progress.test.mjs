// Saved progress: when a topic comes back, what the player sees, and what an imported file may change.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const root = new URL('../', import.meta.url);
const sandbox = { window: {} };
vm.createContext(sandbox);
for (const file of ['rules.js', 'progress.js']) vm.runInContext(readFileSync(new URL(`game/${file}`, root), 'utf8'), sandbox);
const { GAME_RULES: rules, RACK_ZERO_META: meta, RackProgress: P } = sandbox.window;
const plain = (x) => JSON.parse(JSON.stringify(x));
const items = meta.CATALOG.map((c) => c.item);
const DAY = 20000;

const play = (data, item, outcome, day) => {
  const { objectives } = meta.CATALOG.find((c) => c.item === item);
  return P.record(data, { item, objectives, outcome, hints: outcome === 'helped' ? 2 : 0 }, day);
};

function tools(seed) {
  let s = seed >>> 0;
  const rand = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), s | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return { rand, int: (lo, hi) => lo + Math.floor(rand() * (hi - lo + 1)), log() {} };
}

function shift(seed, { scenario = 'full', difficulty = 2, plan } = {}) {
  const t = tools(seed);
  const s = { log: [] };
  rules.env.setup(s, { spec: rules.env.task({ scenario, difficulty, plan }, t.rand), seed });
  return { s, t };
}

// Fixes the open tickets in order and returns every incident the shift brought.
function finish({ s, t }) {
  for (let i = 0; i < 100 && rules.status(s) === 'playing'; i++) {
    const legal = rules.actions(s);
    const fix = legal.find((a) => rules.tags(s, a).some((tag) => tag.endsWith(':follow')) && a.id.startsWith('act-'));
    const at = s.blades.findIndex((b) => b.fault);
    const id = fix?.id ?? (at >= 0 && at !== s.selectedBlade ? `ssh-${at}` : at >= 0 && !s.blades[at].osProbed ? 'probe-host' : 'wait');
    rules.apply(s, legal.find((a) => a.id === id), t);
  }
  return { status: rules.status(s), seen: s.incidents.map((x) => meta.itemId(x.rule, x.incident, x.family)) };
}

test('unaided fixes come back after 1, 3, 7 and then 21 days', () => {
  let data = P.empty();
  let day = DAY;
  const gaps = [];
  for (let i = 0; i < 6; i++) {
    data = play(data, 'K4/inodes', 'unaided', day);
    gaps.push(data.items['K4/inodes'].due - day);
    day = data.items['K4/inodes'].due;
  }
  assert.deepEqual(gaps, [1, 3, 7, 21, 21, 21]);
});

test('repeating a fault on the same day does not count as remembering it', () => {
  let data = play(P.empty(), 'K4/inodes', 'unaided', DAY);
  const { due } = data.items['K4/inodes'];
  data = play(data, 'K4/inodes', 'unaided', DAY);
  assert.equal(data.items['K4/inodes'].due, due);
  assert.equal(data.items['K4/inodes'].step, 1);
  assert.equal(data.items['K4/inodes'].attempts, 2);
});

test('a miss or a hint resets the interval', () => {
  for (const outcome of ['missed', 'helped']) {
    let data = play(play(P.empty(), 'K4/inodes', 'unaided', DAY), 'K4/inodes', 'unaided', DAY + 1);
    data = play(data, 'K4/inodes', outcome, DAY + 4);
    assert.equal(data.items['K4/inodes'].step, 0);
    assert.equal(data.items['K4/inodes'].due, DAY + 5);
  }
});

test('a topic missed today comes first tomorrow, even after a good retry today', () => {
  for (const missed of items) {
    let data = P.empty();
    for (const item of items) if (item !== missed && item.length % 2) data = play(data, item, 'unaided', DAY);
    data = play(data, missed, 'missed', DAY);
    data = play(data, missed, 'unaided', DAY);
    data = play(data, missed, 'helped', DAY);
    const [rule] = missed.split('/');
    const track = Number(rule[1]) <= 4 ? 'exam-101' : 'exam-102';
    for (const scenario of ['full', track]) {
      for (let seed = 1; seed <= 5; seed++) {
        const order = P.orderFor(data, items, DAY + 1, seed);
        assert.equal(order[0], missed);
        const { s } = shift(seed, { scenario, plan: { order } });
        const [x] = s.incidents;
        assert.equal(meta.itemId(x.rule, x.incident, x.family), missed);
      }
    }
  }
});

test('mastered topics wait behind new ones until their day', () => {
  const data = play(P.empty(), 'K1/socket', 'unaided', DAY);
  assert.equal(P.orderFor(data, items, DAY, 7).at(-1), 'K1/socket');
  assert.notEqual(P.orderFor(data, items, DAY + 1, 7).at(-1), 'K1/socket');
  assert.deepEqual(plain(P.dueItems(data, items, DAY)), []);
  assert.deepEqual(plain(P.dueItems(data, items, DAY + 1)), ['K1/socket']);
});

test('a review brings exactly the chosen faults, each once, and can be won', () => {
  for (let size = 1; size <= meta.REVIEW_SIZE; size++) {
    for (let from = 0; from < items.length; from++) {
      const chosen = Array.from({ length: size }, (_, i) => items[(from + i) % items.length]);
      for (const scenario of ['full', 'exam-101']) {
        const { status, seen } = finish(shift(from + 1, { scenario, difficulty: 3, plan: { items: chosen } }));
        assert.equal(status, 'won');
        // A package fault can move to the other family when every blade of its own is busy. The first one never does.
        const names = (list) => plain(list).map((i) => i.replace(/\.\w+/, '')).sort();
        assert.equal(seen[0], chosen[0]);
        assert.deepEqual(names(seen), names(chosen));
      }
    }
  }
});

test('a shift without saved progress is the same as before, and bad plans are ignored', () => {
  const base = shift(42).s;
  for (const plan of [{}, { items: ['K9/x', 'K1/nope', '__proto__/x', 5], order: 'K1/socket' }, null]) {
    const { s } = shift(42, { plan });
    assert.deepEqual(plain(s), plain(base));
  }
});

test('weights add up to 60 for each exam, and every fault maps to a listed objective', () => {
  for (const exam of ['101-500', '102-500']) {
    assert.equal(P.OBJECTIVES.filter((o) => o.exam === exam).reduce((sum, o) => sum + o.weight, 0), 60);
  }
  for (const c of meta.CATALOG) for (const id of c.objectives) assert.ok(P.OBJECTIVES.some((o) => o.id === id), id);
  assert.deepEqual(plain(meta.objectivesOf('K2', 'corrupt', 'suse')), ['102.5']);
});

test('Debian and RPM package practice count separately', () => {
  let data = P.empty();
  for (const item of items.filter((i) => i.startsWith('K2.deb/'))) {
    for (const day of [DAY, DAY + 1, DAY + 4]) data = play(data, item, 'unaided', day);
  }
  const rows = P.objectiveMap(data, meta.CATALOG);
  assert.equal(rows.find((o) => o.id === '102.4').status, 'strong');
  assert.equal(rows.find((o) => o.id === '102.5').status, 'new');
});

test('the objective map shows what is missing, untried, weak and strong', () => {
  let data = P.empty();
  const row = (id) => P.objectiveMap(data, meta.CATALOG).find((o) => o.id === id);
  assert.equal(row('105.1').status, 'none');
  assert.equal(row('104.2').status, 'new');
  data = play(play(data, 'K4/inodes', 'missed', DAY), 'K8/suid', 'unaided', DAY);
  assert.equal(P.weakest(P.objectiveMap(data, meta.CATALOG))[0].id, '104.2');
  for (const item of items.filter((i) => i.startsWith('K4/'))) {
    for (const day of [DAY + 1, DAY + 2, DAY + 5]) data = play(data, item, 'unaided', day);
  }
  assert.equal(row('104.2').status, 'strong');
});

function fakeStorage() {
  const map = new Map();
  return { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => map.set(k, String(v)) };
}

test('export and import carry progress to another browser without counting it twice', () => {
  const a = P.store(() => fakeStorageA);
  const fakeStorageA = fakeStorage();
  const entry = { item: 'K4/inodes', objectives: ['104.2'], outcome: 'missed', hints: 1 };
  a.record(entry, DAY);
  const other = fakeStorage();
  const b = P.store(() => other);
  b.record({ ...entry, item: 'K8/suid', objectives: ['110.1'] }, DAY);
  assert.equal(b.importText(a.exportText()), true);
  assert.equal(b.importText(a.exportText()), true);
  const data = plain(P.store(() => other).load());
  assert.equal(data.items['K4/inodes'].attempts, 1);
  assert.equal(data.items['K8/suid'].attempts, 1);
  assert.equal(data.objectives['104.2'].hints, 1);
});

test('files that are not progress files change nothing, and bad entries are dropped', () => {
  const storage = fakeStorage();
  const s = P.store(() => storage);
  s.record({ item: 'K4/inodes', objectives: ['104.2'], outcome: 'unaided' }, DAY);
  const before = s.exportText();
  for (const text of ['', 'null', '[]', '{}', '{"app":"rack-zero","version":9}', 'not json']) assert.equal(s.importText(text), false);
  assert.equal(s.exportText(), before);
  const bad = { app: 'rack-zero', version: 1, items: { '<img>/x': {}, 'K1/socket': { attempts: 1, unaided: 5, hints: 0, seen: 1, due: 1, step: 0, last: 'missed' }, 'K1/timer': null }, objectives: { '104.2': { attempts: 'x' } } };
  assert.equal(s.importText(JSON.stringify(bad)), true);
  assert.equal(s.exportText(), before);
});

test('progress still works for the visit when the browser refuses storage', () => {
  const s = P.store(() => { throw new Error('blocked'); });
  s.record({ item: 'K4/inodes', objectives: ['104.2'], outcome: 'missed' }, DAY);
  assert.equal(s.isSaving(), false);
  assert.equal(s.load().items['K4/inodes'].attempts, 1);
  const full = P.store(() => ({ getItem: () => null, setItem() { throw new Error('quota'); } }));
  full.record({ item: 'K4/inodes', objectives: ['104.2'], outcome: 'missed' }, DAY);
  full.record({ item: 'K4/inodes', objectives: ['104.2'], outcome: 'missed' }, DAY);
  assert.equal(full.load().items['K4/inodes'].attempts, 2);
});
