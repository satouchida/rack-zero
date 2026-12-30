// Makes the disk image of one distro from its official cloud image.
// Usage: node desktop/build.mjs <distro> <output directory>   (needs curl, qemu-img, qemu-system and genisoimage, and packages.sh to have run into <output directory>/rack)
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { start } from './machine.mjs';

const [distro, out] = process.argv.slice(2);
const here = import.meta.dirname;
const fill = (x) => x.replaceAll('{deb}', os.arch() === 'arm64' ? 'arm64' : 'amd64').replaceAll('{rpm}', os.arch() === 'arm64' ? 'aarch64' : 'x86_64');
const image = JSON.parse(fs.readFileSync(path.join(here, 'images.json')))[distro];
const run = (cmd, ...args) => execFileSync(cmd, args, { stdio: ['ignore', 'pipe', 'inherit'], maxBuffer: 1 << 26 }).toString();
fs.mkdirSync(out, { recursive: true });
const file = (x) => path.join(out, x);

const url = fill(image.url);
run('curl', '-fsSL', '--retry', '3', '-o', file(`${distro}.download`), url);
const sums = run('curl', '-fsSL', '--retry', '3', fill(image.sums));
const sum = (kind) => { const h = createHash(kind); const fd = fs.openSync(file(`${distro}.download`)); const b = Buffer.alloc(1 << 20); for (let n; (n = fs.readSync(fd, b)); ) h.update(b.subarray(0, n)); fs.closeSync(fd); return h.digest('hex'); };
// Only a line about this very file counts. A list that names one file may leave the name out or use its dated name.
const lines = sums.split('\n').filter((l) => /[0-9a-f]{64}/.test(l));
const about = lines.length === 1 ? lines : lines.filter((l) => l.includes(path.basename(url)));
if (!about.some((l) => l.includes(sum('sha256')) || l.includes(sum('sha512')))) throw new Error(`${url}: the checksum does not match`);
console.log(`${distro}: downloaded ${(fs.statSync(file(`${distro}.download`)).size / 1e6).toFixed(0)} MB, checksum right`);

run('qemu-img', 'convert', '-O', 'qcow2', file(`${distro}.download`), file(`${distro}.work`));
fs.rmSync(file(`${distro}.download`));
run('qemu-img', 'resize', '-q', file(`${distro}.work`), '10G');
fs.writeFileSync(file('rack/meta-data'), 'instance-id: blade\n');
fs.copyFileSync(path.join(here, 'seed.yaml'), file('rack/user-data'));
run('genisoimage', '-quiet', '-o', file('seed.iso'), '-V', 'cidata', '-J', '-r', file('rack'));

const m = await start({ disk: file(`${distro}.work`), seed: file('seed.iso'), memory: 1024, accel: process.env.ACCEL, log: file(`${distro}.boot.log`) });
try {
  await m.ready(2400);
  await m.ask('cloud-init status --wait', 900);
  const made = await m.ask('mkdir -p /run/seed; mount -o ro /dev/disk/by-label/cidata /run/seed && sh -x /run/seed/prepare.sh /run/seed', 2400);
  if (made.code) throw new Error(`prepare.sh failed (${made.code}): ${made.out.slice(-3000)}`);
  console.log(made.out.trim().split('\n').at(-1));
  await m.ask('umount /run/seed; journalctl -q --rotate --vacuum-size=1; rm -rf /var/log/cloud-init*; sync; fstrim /; (sleep 1; systemctl poweroff) >/dev/null 2>&1 &', 60);
  await Promise.race([m.exit, new Promise((_, fail) => setTimeout(() => fail(new Error('the machine did not switch off')), 90000))]);
} finally { m.stop(); }
run('qemu-img', 'convert', '-O', 'qcow2', '-c', '-o', 'compression_type=zstd', file(`${distro}.work`), file(`${distro}.qcow2`));
fs.rmSync(file(`${distro}.work`));
console.log(`${distro}: image is ${(fs.statSync(file(`${distro}.qcow2`)).size / 1e6).toFixed(0)} MB`);
process.exit();
