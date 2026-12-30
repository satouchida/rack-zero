// Starts copies of finished images at the same time and prints how long they take and what works in them.
// Usage: node desktop/check.mjs <directory> <distro>...
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { start } from './machine.mjs';

const [dir, ...wanted] = process.argv.slice(2);
const distros = wanted.filter((d) => fs.existsSync(path.join(dir, `${d}.qcow2`)));
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
let bad = 0;
if (distros.length < wanted.length) { bad++; console.log(`no image for ${wanted.filter((d) => !distros.includes(d)).join(', ')}`); }
await Promise.all(distros.map(async (d, i) => {
  const t = Date.now(); const s = () => `${((Date.now() - t) / 1000).toFixed(1)} s`;
  const copy = path.resolve(dir, `${d}-${i}.copy`);
  execFileSync('qemu-img', ['create', '-q', '-f', 'qcow2', '-F', 'qcow2', '-b', path.resolve(dir, `${d}.qcow2`), copy]);
  let m; const say = [];
  try {
    m = await start({ disk: copy, accel: process.env.ACCEL, programs: process.env.RACK_QEMU, log: `${copy}.log` });
    let seen = ''; m.terminal.on('data', (x) => { seen += x; });
    await m.ready(180 * Number(process.env.RACK_PATIENCE || 1)); say.push(`control shell after ${s()}, on ${(await m.ask('systemd-detect-virt')).out.trim()}${m.warnings() ? `, QEMU says: ${m.warnings()}` : ''}`);
    say.push((await m.ask('. /etc/os-release; echo "$PRETTY_NAME"; timeout 100 systemctl is-system-running --wait; systemctl --failed --no-legend --plain; uname -r; free -m | sed -n 2p; df -h / | tail -1; for c in vi man less lsof ss awk perl python3 crontab chronyc timedatectl sudo; do command -v $c >/dev/null || echo "missing: $c"; done', 120)).out.trim(), `settled after ${s()}`);
    // Bash clears what was typed before its first prompt.
    for (let k = 0; k < 150 && !/[#$]\s*(\x1b\S*\s*)*$/.test(seen); k++) await pause(100);
    seen = ''; const key = Date.now(); m.terminal.write('echo typed$((40+2)) $(id -un) $(tty) $TERM\n');
    while (!/typed42/.test(seen) && Date.now() - key < 15000) await pause(10);
    say.push(/typed42 root/.test(seen) ? `terminal: ${seen.match(/typed42.*/)[0].trim()} in ${Date.now() - key} ms` : `TERMINAL DOES NOT ANSWER: ${JSON.stringify(seen.slice(-300))}`);
    if (!/typed42 root/.test(seen)) bad++;
  } catch (e) { bad++; say.push(`FAILED after ${s()}: ${e.message.slice(0, 1500)}`); }
  m?.stop();
  console.log(`== ${d} ${i}\n${say.join('\n')}\n`);
}));
process.exit(bad ? 1 : 0);
