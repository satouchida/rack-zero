import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const window = { addEventListener() {}, dispatchEvent() {} };
const document = { documentElement: { dataset: {}, style: { setProperty() {}, removeProperty() {} } } };
vm.runInNewContext(readFileSync(new URL('../game/fold.js', import.meta.url), 'utf8'), { window, document, innerWidth: 750, innerHeight: 790, Event });
const mode = (fold, w, h) => window.RackFold.layout(fold, w, h)?.mode ?? null;
const vertical = { vertical: true, half: false, start: 375, end: 375 };
const horizontal = { vertical: false, half: true, start: 355, end: 355 };

test('an open book-style foldable gets two pages, flat or half open', () => {
  assert.equal(mode(vertical, 750, 790), 'book');
  assert.equal(mode({ ...vertical, half: true }, 750, 790), 'book');
  assert.equal(window.RackFold.layout({ ...vertical, end: 395 }, 770, 790).rest, 375);
});

test('a horizontal crease only counts when the phone is half open', () => {
  assert.equal(mode(horizontal, 832, 710), 'table');
  assert.equal(mode({ ...horizontal, half: false }, 832, 710), null);
});

test('one page when a side is too small, the keyboard covers it, or there is no crease', () => {
  assert.equal(mode(vertical, 411, 900), null);
  assert.equal(mode(horizontal, 832, 400), null);
  assert.equal(mode(null, 411, 900), null);
});
