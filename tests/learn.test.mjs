import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { Script } from 'node:vm';
import { existsSync, readFileSync, readdirSync } from 'node:fs';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
globalThis.window = {};
await import('../game/progress.js');
await import('../game/learn/lessons.js');
const { RackLessons: L, RackProgress: P } = globalThis.window;
const examOf = (id) => (Number(id.slice(0, 3)) <= 104 ? '101' : '102');
const lessons = L.lessons.filter((l) => l.id.includes('-'));

test('every objective has its page and at least one lesson', () => {
  assert.deepEqual(L.lessons.filter((l) => !l.id.includes('-')).map((l) => l.id), P.OBJECTIVES.map((o) => o.id));
  for (const o of P.OBJECTIVES) assert.ok(lessons.some((l) => l.id === `${o.id}-1`), o.id);
  assert.equal(lessons.length, 58);
});

test('every page is there and carries the credit and licence of LPI', () => {
  for (const exam of ['101', '102']) {
    const known = L.lessons.filter((l) => examOf(l.id) === exam).map((l) => `${l.id}.html`);
    assert.deepEqual(readdirSync(new URL(`../game/learn/${exam}/`, import.meta.url)).filter((f) => f.endsWith('.html')).sort(), known.sort());
    for (const file of known) {
      const html = read(`game/learn/${exam}/${file}`);
      assert.match(html, /^<!-- © 2026 by Linux Professional Institute.* CC BY-NC-ND 4\.0/, file);
      assert.doesNotMatch(html, /<script|<iframe| on\w+=|javascript:/i, file);
      for (const [, src] of html.matchAll(/src="([^"]+)"/g)) assert.ok(existsSync(new URL(`../game/${src}`, import.meta.url)), src);
    }
    assert.match(L.sources[exam].join(' '), /^© 2026 by Linux Professional Institute.*by-nc-nd\/4\.0.*disclaims all responsibility/);
  }
  assert.match(read('game/learn/LICENSE.txt'), /Section 3 – License Conditions/);
});

test("nothing in LPI's files has changed since they were made from the PDFs", () => {
  const folder = new URL('../game/learn/', import.meta.url);
  const now = ['lessons.js', ...['101', '102'].flatMap((d) => readdirSync(new URL(`${d}/`, folder)).map((f) => `${d}/${f}`))]
    .map((f) => `${createHash('sha256').update(readFileSync(new URL(f, folder))).digest('hex')}  ${f}`);
  assert.deepEqual(now.sort(), read('tests/lessons.sha256').trim().split('\n').sort(), 'The licence allows no changed versions. Make the files with tools/lpi-lessons.py.');
});

test('the page has no syntax error and names LPI under every title', () => {
  assert.ok(new Script(read('game/learn.js')));
  assert.match(read('game/learn.js'), /heading\.after\(by\)/);
});

test('each lesson says the number that the contents give it', () => {
  for (const l of lessons) {
    const html = read(`game/learn/${examOf(l.id)}/${l.id}.html`);
    assert.equal(html.match(/<h1>(.*?)<\/h1>/)[1], l.title);
    assert.equal(l.title, l.id.replace('-', ' Lesson '));
    assert.match(html, /<h[23]>Answers/, `${l.id} has answers`);
  }
});

test('lessons marked as read are saved, exported and joined', () => {
  const day = P.dayOf();
  const box = new Map();
  const storage = { getItem: (k) => box.get(k) ?? null, setItem: (k, v) => box.set(k, v) };
  const store = P.store(() => storage);
  store.readLesson('103.2-1', true, day);
  store.readLesson('105.1-3', true, day);
  store.readLesson('103.2-1', false, day);
  assert.deepEqual(store.load().lessons, { '105.1-3': day });

  const other = P.store(() => ({ getItem: () => null, setItem() {} }));
  other.readLesson('101.1-1', true, day);
  assert.ok(other.importText(store.exportText()));
  assert.deepEqual(other.load().lessons, { '101.1-1': day, '105.1-3': day });
});

test('files from before Learning Mode still load, and broken entries are dropped', () => {
  assert.deepEqual(P.parse('{"app":"rack-zero","version":1}').lessons, {});
  assert.deepEqual(P.parse('{"app":"rack-zero","version":1,"lessons":{"101.1-1":5,"x":5,"101.2-1":"5"}}').lessons, { '101.1-1': 5 });
});
