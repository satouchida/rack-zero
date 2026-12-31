import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const ASSETS = 'android/app/src/main/assets/';
const left = read('android/app/build.gradle').match(/ignoreAssetsPattern = '(.*)'/)[1].split(':').map((x) => x.replace(/^!/, ''));
const files = (html) => [...html.matchAll(/(?:src|href)="([^"#]+)"/g)].map((m) => m[1]);
const packed = (file) => !file.split('/').some((part) => left.includes(part))
  && [ASSETS, 'game/'].some((dir) => existsSync(new URL(`../${dir}${file}`, import.meta.url)));

test('the Android app has every file that its pages load', () => {
  for (const page of [`${ASSETS}start.html`, 'game/exam.html', 'game/learn.html']) {
    for (const file of files(read(page))) assert.ok(packed(file), `${page} loads ${file}`);
  }
});

test('the Android app packs the lessons and knows the type of every file in them', () => {
  const java = read('android/app/src/main/java/io/github/satouchida/rackzero/MainActivity.java');
  for (const dir of ['learn', 'learn/101', 'learn/102']) {
    for (const file of readdirSync(new URL(`../game/${dir}/`, import.meta.url)).filter((f) => f.includes('.'))) {
      assert.ok(packed(`${dir}/${file}`), file);
      assert.ok(java.includes(`path.endsWith("${file.slice(file.lastIndexOf('.'))}")`), file);
    }
  }
});

test('the Android app leaves out the shifts and their terminal', () => {
  const shared = new Set([...files(read(`${ASSETS}start.html`)), ...files(read('game/exam.html'))]);
  const onlyShifts = files(read('game/index.html')).filter((f) => f.endsWith('.js') && !shared.has(f));
  assert.ok(onlyShifts.includes('main.js') && onlyShifts.includes('shell-parser.js'));
  for (const file of [...onlyShifts, 'index.html']) assert.ok(!packed(file), `${file} is not needed in the app`);
});

test('no file of the app hides one of the game', () => {
  const game = new Set(readdirSync(new URL('../game/', import.meta.url)));
  for (const file of readdirSync(new URL(`../${ASSETS}`, import.meta.url))) assert.ok(!game.has(file), file);
});
