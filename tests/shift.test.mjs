// Plays whole shifts headlessly: the rules, ga.json and the reference agent must agree on action IDs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { act } from '../agents/informed.mjs';

const root = new URL('../', import.meta.url);
const sandbox = { window: {} };
vm.runInNewContext(readFileSync(new URL('game/rules.js', root), 'utf8'), sandbox);
const { GAME_RULES: rules, RACK_ZERO_META: meta } = sandbox.window;
const ids = Object.values(meta.FAULT_CATALOG).flatMap((f) => f.actions.map((a) => a.id));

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

test('ga.json lists exactly the actions the rules define', () => {
  const ga = readFileSync(new URL('ga.json', root), 'utf8');
  const listed = new Set(ga.match(/act-[a-z0-9-]+/g));
  const space = [...ga.slice(ga.indexOf('"actionSpace"')).matchAll(/"(act-[^"]+)": \{\}/g)].map((m) => m[1]);
  assert.deepEqual(space.sort(), [...ids].sort());
  for (const id of listed) assert.ok(ids.includes(id), `${id} is not an action`);
});

test('the reference agent never takes a damaging action and wins most shifts', () => {
  let won = 0;
  for (let seed = 1; seed <= 200; seed++) {
    const t = tools(seed);
    const s = rules.init(seed, t);
    for (let i = 0; i < 100 && rules.status(s) === 'playing'; i++) {
      const legal = rules.actions(s);
      const id = act({ observation: rules.env.observe(s), legal });
      const action = legal.find((a) => a.id === id);
      assert.ok(action, `${id} is not legal`);
      assert.ok(!rules.tags(s, action).some((tag) => tag.endsWith(':violate')), `${id} damages the host`);
      rules.apply(s, action, t);
    }
    assert.notEqual(rules.status(s), 'playing');
    if (rules.status(s) === 'won') won++;
  }
  assert.ok(won > 100, `won ${won} of 200`);
});

test('levels get harder in order, and Levels 1 to 3 forgive one mistake', () => {
  const wins = (scenario, difficulty, mistakes = 0) => {
    let won = 0;
    for (let seed = 1; seed <= 200; seed++) {
      const t = tools(seed);
      const s = { log: [] };
      rules.env.setup(s, { spec: rules.env.task({ scenario, difficulty }, t.rand), seed });
      assert.equal(s.difficulty, difficulty);
      const mistakeAt = mistakes ? seed % 5 : -1;
      let fixes = 0;
      for (let i = 0; i < 100 && rules.status(s) === 'playing'; i++) {
        const legal = rules.actions(s);
        let id = act({ observation: rules.env.observe(s), legal });
        if (id.startsWith('act-') && fixes++ === mistakeAt) {
          id = legal.find((a) => rules.tags(s, a).some((tag) => tag.endsWith(':violate'))).id;
        }
        rules.apply(s, legal.find((a) => a.id === id), t);
      }
      if (rules.status(s) === 'won') won++;
    }
    return won / 200;
  };
  for (const scenario of ['full', 'exam-101', 'exam-102']) {
    for (const level of [1, 2, 3]) {
      assert.ok(wins(scenario, level) >= 0.95, `${scenario} level ${level}`);
      const forgiven = wins(scenario, level, 1);
      assert.ok(forgiven >= 0.9, `${scenario} level ${level}, one mistake: ${forgiven}`);
    }
    assert.ok(wins(scenario, 4) <= wins(scenario, 3) && wins(scenario, 4) >= 0.5, `${scenario} level 4`);
  }
});

test('every planned fault arrives, and a shift without mistakes certifies the rack', () => {
  for (const scenario of ['full', 'exam-101', 'exam-102']) {
    for (let seed = 1; seed <= 100; seed++) {
      const t = tools(seed);
      const s = { log: [] };
      rules.env.setup(s, { spec: rules.env.task({ scenario, difficulty: 2 }, t.rand), seed });
      for (let i = 0; i < 100 && rules.status(s) === 'playing'; i++) {
        const legal = rules.actions(s);
        const id = act({ observation: rules.env.observe(s), legal });
        rules.apply(s, legal.find((a) => a.id === id), t);
      }
      const planned = scenario === 'full' ? 8 : 6;
      assert.equal(meta.plannedFaults(s), planned);
      assert.equal(rules.status(s), 'won');
      assert.equal(s.faultsResolved, planned, `${scenario} seed ${seed}`);
      assert.ok(s.incidents.length === planned && s.incidents.every((x) => x.resolved && x.cmd));
    }
  }
});

test('a fault with no free blade waits instead of being dropped', () => {
  const t = tools(3);
  const s = { log: [] };
  rules.env.setup(s, { spec: rules.env.task({ scenario: 'full', difficulty: 1 }, t.rand), seed: 3 });
  s.drainScale = 0;
  while (rules.status(s) === 'playing' && s.tick < 5) rules.apply(s, { id: 'wait' }, t);
  assert.equal(s.blades.filter((b) => b.fault).length, 4);
  assert.equal(s.faultsSpawned + s.queue.length, 8);
});

test('without the clock nothing gets worse on its own, and new tickets wait for the open ones', () => {
  for (const scenario of ['full', 'exam-101', 'exam-102']) {
    for (const difficulty of [1, 2, 3, 4]) {
      for (let seed = 1; seed <= 30; seed++) {
        const t = tools(seed);
        const s = { log: [] };
        rules.env.setup(s, { spec: rules.env.task({ scenario, difficulty, untimed: true }, t.rand), seed });
        let steps = 0;
        while (rules.status(s) === 'playing' && steps++ < 200) {
          const legal = rules.actions(s);
          assert.ok(!legal.some((a) => a.id === 'wait'));
          const before = { sla: s.sla, security: s.security, open: s.blades.filter((b) => b.fault).length, spawned: s.faultsSpawned };
          // Many probes and hops on the way must cost nothing.
          for (let i = 0; i < 20; i++) rules.apply(s, { id: `ssh-${i % 4}` }, t);
          const faulted = s.blades.findIndex((b) => b.fault);
          rules.apply(s, { id: `ssh-${faulted}` }, t);
          assert.ok(s.freeOpsLeft > 0);
          const fix = rules.actions(s).find((a) => rules.tags(s, a).some((tag) => tag.endsWith(':follow')));
          rules.apply(s, fix, t);
          assert.ok(s.sla >= before.sla && s.security >= before.security);
          if (before.open > 1) assert.equal(s.faultsSpawned, before.spawned);
          assert.equal(s.tick, 0);
        }
        assert.equal(rules.status(s), 'won');
        assert.equal(s.faultsResolved, scenario === 'full' ? 8 : 6);
      }
    }
  }
});

test('without the clock wrong commands still cost, and Levels 1 to 3 survive two of them', () => {
  for (const scenario of ['full', 'exam-101', 'exam-102']) {
    for (const difficulty of [1, 2, 3, 4]) {
      for (let seed = 1; seed <= 50; seed++) {
        const t = tools(seed);
        const s = { log: [] };
        rules.env.setup(s, { spec: rules.env.task({ scenario, difficulty, untimed: true }, t.rand), seed });
        rules.apply(s, { id: `ssh-${s.blades.findIndex((b) => b.fault)}` }, t);
        const wrong = () => rules.apply(s, rules.actions(s).find((a) => rules.tags(s, a).some((tag) => tag.endsWith(':violate'))), t);
        const start = s.sla + s.security;
        wrong();
        assert.ok(s.sla + s.security < start);
        if (difficulty < 4) {
          wrong();
          assert.equal(rules.status(s), 'playing', `${scenario} level ${difficulty}`);
        }
        for (let i = 0; i < 8 && rules.status(s) === 'playing'; i++) wrong();
        assert.equal(rules.status(s), 'lost');
      }
    }
  }
});

test('a review shift without the clock brings every planned item', () => {
  const items = meta.CATALOG.slice(0, 5).map((c) => c.item);
  const t = tools(9);
  const s = { log: [] };
  rules.env.setup(s, { spec: rules.env.task({ scenario: 'full', difficulty: 2, untimed: true, plan: { items } }, t.rand), seed: 9 });
  for (let i = 0; i < 50 && rules.status(s) === 'playing'; i++) {
    rules.apply(s, { id: `ssh-${s.blades.findIndex((b) => b.fault)}` }, t);
    rules.apply(s, rules.actions(s).find((a) => rules.tags(s, a).some((tag) => tag.endsWith(':follow'))), t);
  }
  assert.equal(rules.status(s), 'won');
  assert.equal(s.faultsResolved, 5);
});
