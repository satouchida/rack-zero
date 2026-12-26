// Exam mode: the question bank, exams built by LPI's weights, scoring, resuming, and what comes back for review.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const root = new URL('../', import.meta.url);
const sandbox = { window: {} };
vm.createContext(sandbox);
for (const file of ['progress.js', 'exam/questions-101.js', 'exam/questions-102.js', 'exam.js']) vm.runInContext(readFileSync(new URL(`game/${file}`, root), 'utf8'), sandbox);
const { RackExam: X, RackProgress: P } = sandbox.window;
const plain = (x) => JSON.parse(JSON.stringify(x));
const DAY = 20000;
const NOW = 1_800_000_000_000;
const rightAnswer = (q) => (q.kind === 'typed' ? q.accept[0] : q.options.flatMap((o, i) => (o.right ? [i] : [])));
const weights = (exam) => Object.fromEntries(P.OBJECTIVES.filter((o) => o.exam.startsWith(exam)).map((o) => [o.id, o.weight]));
const perObjective = (list) => list.reduce((m, id) => ({ ...m, [X.get(id).objective]: (m[X.get(id).objective] || 0) + 1 }), {});
const mock = (seed = 1, kind = 'mock', exam = '101', data = P.empty()) => X.begin({ kind, exam, list: X.planExam(data, { exam, kind, seed }), seed, now: NOW });

test('the bank has at least three questions for each weight point of every objective', () => {
  for (const o of P.OBJECTIVES) assert.ok(X.ALL.filter((q) => q.objective === o.id).length >= 3 * o.weight, o.id);
  for (const exam of ['101', '102']) assert.ok(X.ALL.filter((q) => q.exam === exam).length >= 180);
});

test('every question is complete and its key can be saved', () => {
  assert.equal(new Set(X.ALL.map((q) => q.id)).size, X.ALL.length);
  assert.equal(new Set(X.ALL.map((q) => q.text)).size, X.ALL.length);
  for (const q of X.ALL) {
    assert.match(q.id, /^exam-\d{3}\.\d\/[a-z0-9-]{1,40}$/);
    assert.ok(P.OBJECTIVES.some((o) => o.id === q.objective), q.id);
    assert.ok(q.text && q.why, q.id);
    if (q.kind === 'typed') { assert.ok(q.accept.every(Boolean) && !q.options.length, q.id); continue; }
    assert.equal(q.options.length, 4, q.id);
    assert.equal(new Set(q.options.map((o) => o.text)).size, 4, q.id);
    assert.equal(q.options.filter((o) => o.right).length, q.kind === 'many' ? 2 : 1, q.id);
    assert.equal(q.kind === 'many', q.text.endsWith('(Choose two.)'), q.id);
    assert.ok(!q.options.some((o) => /(all|none) of (these|the above)/i.test(o.text)), q.id);
  }
});

test('the longest option is not a good guess', () => {
  const one = X.ALL.filter((q) => q.kind === 'one');
  const longest = one.filter((q) => q.options.every((o) => o.right || o.text.length < q.options.find((x) => x.right).text.length));
  assert.ok(longest.length / one.length < 0.35, `${longest.length} of ${one.length}`);
});

test('a mock exam has 60 different questions, one for each weight point', () => {
  for (const exam of ['101', '102']) {
    for (let seed = 1; seed <= 20; seed++) {
      const { list } = mock(seed, 'mock', exam);
      assert.equal(list.length, 60);
      assert.equal(new Set(list).size, 60);
      assert.deepEqual(perObjective(list), weights(exam));
    }
  }
});

test('a short exam has 20 questions, and all objectives get their turn', () => {
  const seen = new Set();
  for (let seed = 1; seed <= 40; seed++) {
    const { list } = mock(seed, 'short', '102');
    assert.equal(new Set(list).size, 20);
    Object.keys(perObjective(list)).forEach((id) => seen.add(id));
  }
  assert.equal(seen.size, Object.keys(weights('102')).length);
});

test('three mock exams in a row bring only new questions', () => {
  let data = P.empty();
  const seen = new Set();
  for (let n = 1; n <= 3; n++) {
    for (const id of mock(n, 'mock', '101', data).list) {
      assert.ok(!seen.has(id), id);
      seen.add(id);
      data = P.record(data, { item: id, objectives: [X.get(id).objective], outcome: 'unaided' }, DAY);
    }
  }
  assert.equal(seen.size, 180);
});

test('answers: exact options, typed text without regard to extra spaces or sudo', () => {
  for (const q of X.ALL) {
    assert.ok(X.isRight(q, rightAnswer(q)), q.id);
    assert.ok(!X.isRight(q, undefined) && !X.isRight(q, '') && !X.isRight(q, []), q.id);
    if (q.kind === 'typed') assert.ok(!X.isRight(q, 'something else'), q.id);
    else assert.ok(!X.isRight(q, [0, 1, 2, 3]), q.id);
  }
  const two = X.ALL.find((q) => q.kind === 'many');
  assert.ok(!X.isRight(two, rightAnswer(two).slice(0, 1)), 'half of the answer');
  const wc = X.get('exam-103.2/wc-lines');
  assert.ok(X.isRight(wc, '  wc   -l log.txt ') && X.isRight(wc, 'sudo wc -l log.txt') && !X.isRight(wc, 'WC -l log.txt'));
});

test('the result counts open questions as wrong and adds up by topic', () => {
  const run = mock();
  run.list.slice(0, 45).forEach((id) => { run.answers[id] = rightAnswer(X.get(id)); });
  const g = X.grade(run);
  assert.deepEqual([g.right, g.total, g.percent, X.unanswered(run).length], [45, 60, 75, 15]);
  assert.equal(g.topics.reduce((n, t) => n + t.right, 0), 45);
  assert.deepEqual(plain(g.topics.map((t) => t.key)), ['101', '102', '103', '104']);
});

test('an open exam survives a reload with its clock, and damaged data is refused', () => {
  const run = mock();
  run.answers[run.list[0]] = rightAnswer(X.get(run.list[0]));
  run.flags = [run.list[3]];
  run.at = 3;
  assert.deepEqual(plain(X.restore(JSON.stringify(run))), plain(run));
  assert.equal(X.timeLeft(run, NOW + 30 * 60000), 60 * 60000);
  assert.equal(X.timeLeft(run, NOW + 200 * 60000), 0);
  const bad = [null, '', '{', '{}', JSON.stringify({ ...run, list: ['exam-101.1/gone'] }), JSON.stringify({ ...run, at: 60 }), JSON.stringify({ ...run, order: {} }), JSON.stringify({ ...run, ends: run.ends + 1 }), JSON.stringify({ ...run, kind: 'toString' })];
  for (const text of bad) assert.equal(X.restore(text), null, String(text).slice(0, 40));
  const odd = X.restore(JSON.stringify({ ...run, answers: { [run.list[0]]: { x: 1 }, other: [0] } }));
  assert.deepEqual(plain(odd.answers), {});
});

test('only missed questions come back, the next day and then at growing distances', () => {
  const id = 'exam-103.2/wc-lines';
  const play = (data, outcome, day, item = id) => P.record(data, { item, objectives: ['103.2'], outcome }, day);
  assert.deepEqual(plain(X.dueQuestions(play(P.empty(), 'unaided', DAY), DAY + 100)), []);
  let data = play(P.empty(), 'missed', DAY);
  assert.deepEqual(plain(X.dueQuestions(data, DAY)), []);
  let day = DAY + 1;
  for (const wait of P.INTERVALS) {
    assert.deepEqual(plain(X.dueQuestions(data, day)), [id]);
    data = play(data, 'unaided', day);
    assert.deepEqual(plain(X.dueQuestions(data, day)), []);
    day += wait;
  }
  assert.deepEqual(plain(X.dueQuestions(data, day)), [], 'learned');
});

test('finished exams are kept, joined on import and checked', () => {
  const entry = (at, right = 40) => ({ at, exam: '101', kind: 'mock', right, total: 60, minutes: 70 });
  const a = P.addExam(P.addExam(P.empty(), entry(2)), entry(1));
  const b = P.addExam(P.addExam(P.empty(), entry(2)), entry(3));
  assert.deepEqual(plain(P.merge(a, b).exams.map((x) => x.at)), [1, 2, 3]);
  const back = P.parse(JSON.stringify({ ...plain(a), exams: [entry(5), entry(6, 61), { at: 'x' }, null, { ...entry(7), exam: '<b>' }] }));
  assert.deepEqual(plain(back.exams), [entry(5)]);
  const old = plain(P.empty());
  delete old.exams;
  assert.deepEqual(plain(P.parse(JSON.stringify(old)).exams), [], 'a file from before exam mode');
  let many = P.empty();
  for (let i = 1; i <= 30; i++) many = P.addExam(many, entry(i));
  assert.equal(many.exams.length, 20);
});
