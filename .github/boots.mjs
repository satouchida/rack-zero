// Temporary: does the newer emulator start Fedora on this computer?
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { start } from '../desktop/machine.mjs';
const sh = (c) => { try { return execFileSync('sh', ['-c', c], { stdio: ['ignore', 'pipe', 'pipe'] }).toString().trim(); } catch (e) { return `(${String(e.stderr || e.message).slice(0, 200)})`; } };
const who = `${sh('lscpu | grep "Model name"').replace(/.*: */, '')} ${sh('qemu-system-aarch64 --version | head -1').match(/version (\S+)/)?.[1]}`;
const one = async (cpu, fw, i) => {
  const c = `out/${i}.copy`; sh(`qemu-img create -q -f qcow2 -F qcow2 -b ${process.cwd()}/out/fedora.qcow2 ${c}`);
  const t = Date.now(); const s = () => Math.round((Date.now() - t) / 1000);
  process.env.CPU = cpu; process.env.RACK_FIRMWARE = fw;
  const m = await start({ disk: c, log: `${c}.log` }); let r; const log = () => fs.readFileSync(`${c}.log`, 'latin1');
  const early = setTimeout(() => { if (!/Linux version|\[ +\d+\.\d+\]/.test(log())) { r = 'STUCK in the firmware'; m.stop(); } }, 45000);
  try { await m.ready(420); r = `${s()}s`; } catch { r ??= `HANG after ${s()}s`; } clearTimeout(early);
  const L = log();
  console.log(`RESULT ${who} ${cpu} ${fw.split('/').slice(-2).join('/')}: ${r}, policy ${L.match(/loaded SELinux policy in ([^.]*)/)?.[1] ?? '-'}, slow reports ${(L.match(/soft lockup/g) ?? []).length}`);
  if (r.startsWith('HANG') && (globalThis.shown ??= 0) < 1) { globalThis.shown++;
    const lines = L.replace(/\x1b\[[0-9;?]*[A-Za-z]|\x1b\][^\x07\\]*(\x07|\\)/g, '').split(/[\r\n]+/).filter((x) => x.trim()); const k = lines.findIndex((x) => /loaded SELinux policy/.test(x));
    console.log(lines.slice(k).slice(0, 260).map((x) => `LOG ${x.slice(0, 230)}`).join('\n')); console.log(`LOG ... ${lines.length - k} lines in all, the last:`); console.log(lines.slice(-25).map((x) => `LOG ${x.slice(0, 230)}`).join('\n')); }
  m.stop(); await m.exit; for (const x of ['', '.log']) fs.rmSync(c + x, { force: true });
};
let n = 0; const work = process.argv.slice(2).map((x) => x.split('@'));
// Settings are read at the start of a machine, so machines start one after another and then run side by side.
await Promise.all([0, 1, 2].map(async () => { while (work.length) { const [c, f] = work.shift(); await one(c, f, ++n); } }));
process.exit();
