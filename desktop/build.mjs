// Makes disk images outside the app, for the tests. Usage: node desktop/build.mjs <directory with seed.iso> <distro>...
// (packages.sh makes seed.iso. RACK_QEMU: directory of the app's own QEMU, otherwise the installed one is used.)
import fs from 'node:fs';
import path from 'node:path';
import { make } from './make.mjs';

const [dir, ...distros] = process.argv.slice(2);
const programs = process.env.RACK_QEMU;
for (const d of distros) {
  const t = Date.now(); let last = '';
  const tell = (step) => { if (step !== last) { last = step; console.log(`${d}: ${step} at ${((Date.now() - t) / 1000).toFixed(0)} s`); } };
  await make(d, { dir, seed: path.resolve(dir, 'seed.iso'), programs, qemuImg: programs ? path.join(programs, 'qemu-img') : undefined, accel: process.env.ACCEL, tell });
  console.log(`${d}: made in ${((Date.now() - t) / 1000).toFixed(0)} s, ${(fs.statSync(path.join(dir, `${d}.qcow2`)).size / 1e6).toFixed(0)} MB`);
}
process.exit();
