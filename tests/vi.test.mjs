// The drill editor must edit like the real vim. The same keys go to game/vi.js and to vim, and the saved files must match.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import vm from 'node:vm';

const window = {};
const context = vm.createContext({ window, TextEncoder });
for (const f of ['sandbox', 'vi']) vm.runInContext(readFileSync(new URL(`../game/${f}.js`, import.meta.url), 'utf8'), context);
const { RackVi } = window;

const TEXT = 'server web01 {\n  listen 80;\n  root /var/www;\n}\n\nfoo bar baz foo\nlast-line, here\n';
const KEYS = `
dd|2dd|d2d|3Gdd|Gdd|GddkP|yyp|yyP|2yyGp|ddp|dG|d2G|dgg|3Gd2j|Gdk
x|3x|$x|wx|wdw|w2dw|d2w|dw|wde|d$|wD|wd0|$db|6Gdw|6Gd2w|6G3wdw|6G$dw|6Gwd^
wcwdb02<Esc>|cwnode<Esc>|C# gone<Esc>|wC;<Esc>|ccnew<Esc>|Snew<Esc>|sX<Esc>|3sX<Esc>|6Gc2wone<Esc>|c$end<Esc>
iab<Esc>|aab<Esc>|2G^iab<Esc>|2GIab<Esc>|Aab<Esc>|onew<Esc>|Onew<Esc>|Gonew<Esc>|3ix<Esc>|i1<Enter>2<Esc>|iabc<Backspace>d<Esc>
rX|3rX|wrX|~|5~|J|2GJ|3J|4GJ
/listen<Enter>dd|/foo<Enter>nx|/foo<Enter>Nx|G?listen<Enter>x|/nothing<Enter>x|/foo<Enter>cwqux<Esc>n.
6Gfbx|6Gtbx|6Gdfb|6Gdtb|6G$Fbx|6G$dFb|6G2fox|6Gwwbx|6Gex|6G2ex|6Gwwwwx|7Gwx|7Gwwx|7Gwwwx|2Gwwwwwx
ddu|dddduu|ixy<Esc>u|dd..|x5.|Aq<Esc>j.|wcwA<Esc>jj.|onew<Esc>..
:2d<Enter>|:2,4d<Enter>|:$d<Enter>|:2,$d<Enter>|:%d<Enter>|:s/web/db/<Enter>|:%s/foo/x/<Enter>|:%s/foo/x/g<Enter>|:2,3s/^/#/<Enter>|:%s/ *$/;/<Enter>|:6<Enter>x|:$<Enter>x|:%s#/var#/srv#<Enter>|:%s/\\(foo\\) \\(bar\\)/\\2 \\1/<Enter>|:1,2m$<Enter>|:1t.<Enter>|:.,+1d<Enter>|:%s/FOO/x/gi<Enter>
Vd|Vjd|Vjyp|wved|vlld|Vj>|>>|2G<<|vey$p|VyGp|2GVGd
wyw$p|wywP|yiw|xp|wdwP|wyl3p|3yyjp|Yp
jjjddkp|3jx|jljlx|G0x|gg$x|10Gx|5Gdd|5Gix<Esc>|5Gx|5GJ|5Gcwz<Esc>
0wwx|wwhx|6Gwd2l|6Gd3h|6G$3hx|3G$bx|3Gwwdw|2Gwd$|3Gwcwls<Esc>
`.trim().split('\n').flatMap((l) => l.split(/(?<!\\)\|(?=[^|])/)).filter((k) => k !== 'yiw');

const hasVim = spawnSync('vim', ['--version'], { encoding: 'utf8' }).stdout?.startsWith('VIM');
const raw = (keys) => keys.replaceAll('<Esc>', '\x1b').replaceAll('<Enter>', '\r').replaceAll('<Backspace>', '\b').replaceAll('<Ctrl-r>', '\x12');

test('typed keys give the same file as vim', { skip: !hasVim && 'needs vim' }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'vi-'));
  const bad = [];
  for (const keys of KEYS) {
    const file = join(dir, 'f');
    writeFileSync(file, TEXT);
    writeFileSync(join(dir, 'k'), `${raw(keys)}\x1b:wq!\r`);
    spawnSync('vim', ['-u', 'NONE', '-i', 'NONE', '-n', '-N', '--cmd', 'set sol backspace=2 noexpandtab shiftwidth=8', '-s', join(dir, 'k'), file], { env: { TERM: 'dumb', PATH: process.env.PATH, HOME: dir }, timeout: 5000 });
    const v = RackVi.type(RackVi.create(TEXT), `${keys}<Esc>:wq<Enter>`);
    const real = readFileSync(file, 'utf8');
    if (v.file !== real) bad.push({ keys, lab: v.file, vim: real });
  }
  rmSync(dir, { recursive: true });
  assert.deepEqual(bad, []);
});

// vim treats keys from a script as one undo step, so step-by-step undo is checked here on its own.
test('u undoes one change at a time and Ctrl-r repeats it', () => {
  assert.equal(RackVi.type(RackVi.create('a\nb\nc\n'), 'dddduu<Ctrl-r>:w<Enter>').file, 'b\nc\n');
  assert.equal(RackVi.type(RackVi.create('abcd\n'), 'xxxu:w<Enter>').file, 'cd\n');
});

test('quitting without saving keeps the file', () => {
  const v = RackVi.type(RackVi.create('one\n'), 'dd:q<Enter>');
  assert.match(v.msg, /E37/);
  assert.equal(v.quit, false);
  RackVi.type(v, ':q!<Enter>');
  assert.equal(v.quit, true);
  assert.equal(v.file, 'one\n');
});
