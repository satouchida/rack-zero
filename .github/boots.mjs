// Temporary: how long Fedora needs on this computer, and what the emulator does meanwhile.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import { start } from '../desktop/machine.mjs';
const { WHO, SIDE = '3' } = process.env; const sh = (c) => { try { return execFileSync('sh', ['-c', c], { stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 1e8 }).toString().trim(); } catch (e) { return `(${String(e.stderr || e.message).slice(0, 200)})`; } };
console.log(`HOST ${WHO} ${sh('lscpu | grep "Model name"').replace(/\s+/g, ' ')} ${sh('qemu-system-aarch64 --version | head -1')}`);
const jit = (p) => new Promise((done) => { let x = ''; const s = net.connect(p); s.on('error', (e) => done(e.message)); s.on('data', (d) => { x += d; }); s.write('info jit\n'); setTimeout(() => { s.destroy(); done(x.split('\n').filter((l) => /flush|invalidate|TB count/.test(l)).map((l) => l.trim().replace(/\s+/g, ' ')).join('; ')); }, 1500); });
const one = async (i) => {
  const c = `out/${WHO}${i}.copy`; sh(`qemu-img create -q -f qcow2 -F qcow2 -b ${process.cwd()}/out/fedora.qcow2 ${c}`);
  const t = Date.now(); const s = () => Math.round((Date.now() - t) / 1000);
  const m = await start({ disk: c, log: `${c}.log`, extra: ['-monitor', `unix:${c}.mon,server=on,wait=off`] }); let r;
  if (i === 0) for (const at of [30, 60, 90]) setTimeout(async () => {
    console.log(`JIT ${WHO} ${at}s ${await jit(`${c}.mon`)}`);
    if (WHO === 'stock') console.log(`PERF ${at}s\n${sh(`sudo perf record -q -g -o /tmp/p.data -p ${m.pid} -- sleep 6 >/dev/null 2>&1; sudo perf report -i /tmp/p.data --no-children -g none --stdio 2>/dev/null | grep -v "^#" | grep . | head -14`)}`);
  }, at * 1000);
  try { await m.ready(840); r = `${s()}s`; } catch { r = `HANG after ${s()}s`; }
  const L = fs.readFileSync(`${c}.log`, 'latin1'); const policy = L.match(/loaded SELinux policy in ([^.]*)/)?.[1] ?? '-';
  console.log(`RESULT ${WHO} side by side ${SIDE}: ${r}, policy ${policy}, slow reports ${(L.match(/soft lockup/g) ?? []).length}, last line ${L.trim().split('\n').at(-1).slice(0, 120)}`);
  m.stop(); await m.exit; for (const x of ['', '.log', '.mon']) fs.rmSync(c + x, { force: true });
};
await Promise.all(Array.from({ length: Number(SIDE) }, (_, i) => one(i)));
process.exit();
