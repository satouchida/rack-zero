// Temporary: starts Fedora many times and counts the starts that hang.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { start } from '../desktop/machine.mjs';
let n = 0; let bad = 0; const times = [];
const one = async (i) => {
  const c = `out/b${i}.copy`; execFileSync('qemu-img', ['create', '-q', '-f', 'qcow2', '-F', 'qcow2', '-b', `${process.cwd()}/out/fedora.qcow2`, c]);
  const t = Date.now(); const m = await start({ disk: c, log: `${c}.log` });
  try { await m.ready(280); times.push(Math.round((Date.now() - t) / 1000)); } catch (e) {
    bad++; const L = fs.readFileSync(`${c}.log`, 'latin1').split('\n'); const k = L.findIndex((x) => /BUG|lockup|stall|Call trace|Unable to handle|Oops/.test(x));
    console.log(`HANG ${i}: ${L.length} lines, last: ${L.at(-2)?.slice(0, 160)}\n${k < 0 ? 'no kernel report' : L.slice(Math.max(0, k - 2), k + 34).join('\n')}`);
  }
  m.stop(); await m.exit; fs.rmSync(c); fs.rmSync(`${c}.log`);
};
await Promise.all([1, 2, 3].map(async () => { while (n < 12) await one(++n); }));
console.log(`RESULT ${process.env.CPU}: ${bad} of 12 hang, others start in ${times.sort((a, b) => a - b).join(' ')} s`);
process.exit();
