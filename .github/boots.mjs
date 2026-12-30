// Temporary: starts Fedora with several emulated processors on one and the same computer.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { start } from '../desktop/machine.mjs';
const kinds = ['max,pauth-impdef=on', 'max,pauth-impdef=on,lpa2=off', 'neoverse-n1', 'cortex-a76'];
const turn = Number(process.env.TURN); const stat = () => fs.readFileSync('/proc/stat', 'utf8').split('\n')[0].trim().split(/\s+/).slice(1).map(Number);
console.log(`HOST ${execFileSync('lscpu').toString().match(/Model name.*|Vendor ID.*|^CPU\(s\).*/gm).join(' ').replace(/\s+/g, ' ')} ${execFileSync('free', ['-m']).toString().split('\n')[1].replace(/\s+/g, ' ')}`);
const one = async (i) => {
  const c = `out/b${i}.copy`; execFileSync('qemu-img', ['create', '-q', '-f', 'qcow2', '-F', 'qcow2', '-b', `${process.cwd()}/out/fedora.qcow2`, c]);
  const t = Date.now(); const m = await start({ disk: c, log: `${c}.log` }); let r;
  try { await m.ready(280); r = `${Math.round((Date.now() - t) / 1000)}s`; } catch { r = 'HANG'; }
  const L = fs.readFileSync(`${c}.log`, 'latin1'); const policy = L.match(/loaded SELinux policy in ([^.]*)/)?.[1] ?? '-'; const init = L.match(/\[ *([\d.]+)\] Run \/init/)?.[1] ?? '-';
  const pcs = Object.entries((L.match(/pc : \S+/g) ?? []).reduce((a, x) => ({ ...a, [x]: (a[x] ?? 0) + 1 }), {})).slice(0, 4);
  m.stop(); await m.exit; fs.rmSync(c); fs.rmSync(`${c}.log`); return `${r} (init at ${init}, policy ${policy}${pcs.length ? `, ${JSON.stringify(pcs)}` : ''})`;
};
for (let k = 0; k < kinds.length; k++) {
  process.env.CPU = kinds[(k + turn) % kinds.length]; const a = stat();
  const r = await Promise.all([1, 2, 3].map(one)); const d = stat().map((x, i) => x - a[i]); const all = d.slice(0, 8).reduce((x, y) => x + y, 0);
  console.log(`RESULT ${process.env.CPU}: ${r.join(' | ')} idle ${Math.round(100 * d[3] / all)}% stolen ${Math.round(100 * d[7] / all)}%`);
}
process.exit();
