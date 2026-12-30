// Temporary: does Fedora now start on this computer every time?
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { start } from '../desktop/machine.mjs';
const sh = (c) => execFileSync('sh', ['-c', c]).toString().trim();
const who = sh('lscpu | grep "Model name"').replace(/.*: */, '');
const one = async (i) => {
  const c = `out/${i}.copy`; sh(`qemu-img create -q -f qcow2 -F qcow2 -b ${process.cwd()}/out/fedora.qcow2 ${c}`);
  const t = Date.now(); const m = await start({ disk: c, log: `${c}.log` }); let r;
  try { await m.ready(900); r = `${Math.round((Date.now() - t) / 1000)}s ${(await m.ask('systemctl show -p JobRunningTimeoutUSec dev-hvc0.device; ls /run/credentials/@system', 60)).out.trim().replace(/\s+/g, ' ')}`; } catch (e) { r = `HANG ${e.message.slice(0, 200)}`; }
  const L = fs.readFileSync(`${c}.log`, 'latin1');
  console.log(`RESULT ${who}: ${r}, limits ${[...new Set(L.match(/dev-\S+ start running \([^)]*|\.device\/start running \([^)]*/g) ?? [])].slice(-1)}, emergency ${/emergency mode/.test(L)}`);
  m.stop(); await m.exit; for (const x of ['', '.log']) fs.rmSync(c + x, { force: true });
};
let n = 0; await Promise.all([0, 1, 2].map(async () => { while (n < 6) await one(++n); }));
process.exit();
