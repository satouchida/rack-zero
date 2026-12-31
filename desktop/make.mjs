// Makes the disk images of the five distros on this computer, from their official cloud images. Each is made once.
// Nothing that is changed is ever published: Ubuntu's rules, for one, allow only unchanged copies to be passed on.
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { start } from './machine.mjs';

const exec = promisify(execFile);
const IMAGES = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, 'images.json')));
export const DISTROS = Object.keys(IMAGES);
// Goes up when the machines must be made again, because files/ or seed.yaml changed in a way that shifts need.
export const VERSION = 1;

const fill = (x) => x.replaceAll('{deb}', os.arch() === 'arm64' ? 'arm64' : 'amd64').replaceAll('{rpm}', os.arch() === 'arm64' ? 'aarch64' : 'x86_64');

// A machine also counts as missing when it was made from another release than the game now has. <distro>.from tells its origin.
function current(dir, d) {
  try { return fs.existsSync(path.join(dir, `${d}.qcow2`)) && fs.readFileSync(path.join(dir, `${d}.from`), 'utf8') === fill(IMAGES[d].url); } catch { return false; }
}

export function missing(dir) {
  const names = DISTROS.filter((d) => !current(dir, d));
  return { names, size: names.reduce((sum, d) => sum + IMAGES[d].size, 0) };
}

// A server that says nothing for this long will not go on by itself.
const SILENCE = 60000;

async function fetched(url, headers, method = 'GET', signal = AbortSignal.timeout(SILENCE)) {
  // Without this a server may send a packed copy, which has another size and checksum.
  const r = await fetch(url, { method, signal, headers: { 'Accept-Encoding': 'identity', ...headers }, cache: 'no-store' });
  if (!r.ok) throw new Error(`${new URL(url).host} answers with HTTP ${r.status}`);
  return r;
}

// Goes on where an earlier try stopped, also when the server breaks off or goes silent in the middle, as archives often do.
export async function download(url, file, tell, pause = 3000, silence = SILENCE) {
  const size = Number((await fetched(url, {}, 'HEAD')).headers.get('content-length'));
  let at = fs.existsSync(file) ? fs.statSync(file).size : 0;
  if (at > size) at = 0;
  for (let stuck = 0; !size || at < size;) {
    const from = at; let trouble; let timer;
    const quiet = new AbortController();
    const alive = () => { clearTimeout(timer); timer = setTimeout(() => quiet.abort(new Error('it went silent')), silence); };
    try {
      alive();
      const r = await fetched(url, at ? { Range: `bytes=${at}-` } : {}, 'GET', quiet.signal);
      if (r.status !== 206) at = 0;
      const out = fs.createWriteStream(file, { flags: at ? 'a' : 'w' });
      try {
        for await (const chunk of r.body) {
          await new Promise((done, fail) => { out.write(chunk, (e) => (e ? fail(e) : done())); });
          tell(at += chunk.length, size);
          alive();
        }
      } finally { await new Promise((done) => { out.end(done); }); }
      if (!size) return;
    } catch (e) { if (e.code === 'ENOSPC') throw new Error('the disk is full'); trouble = e; } finally { clearTimeout(timer); }
    if (at >= size && size) return;
    // A few bytes for each try would take forever.
    stuck = at - from > Math.min(1e6, size / 100) ? 0 : stuck + 1;
    if (stuck === 5) throw new Error(`${new URL(url).host} breaks off the download${trouble ? ` (${trouble.message})` : ''}`);
    await new Promise((done) => { setTimeout(done, pause); });
  }
}

async function sum(kind, file) {
  const hash = createHash(kind);
  for await (const chunk of fs.createReadStream(file)) hash.update(chunk);
  return hash.digest('hex');
}

// seed: the ISO from packages.sh. programs, accel: as for start(). tell(step, done, total): step is 'download' or 'prepare'.
export async function make(distro, { dir, seed, programs, accel, qemuImg = 'qemu-img', tell = () => {} }) {
  fs.mkdirSync(dir, { recursive: true });
  const file = (x) => path.resolve(dir, `${distro}.${x}`);
  const url = fill(IMAGES[distro].url);
  // It has the release in its name, so parts of two releases never get mixed.
  const from = path.resolve(dir, path.posix.basename(url));
  await download(url, from, (done, total) => tell('download', done, total));

  // Only a line about this very file counts. A list that names one file may leave the name out or use its dated name.
  const lines = (await (await fetched(fill(IMAGES[distro].sums))).text()).split('\n').filter((l) => /[0-9a-f]{64}/.test(l));
  const about = lines.length === 1 ? lines : lines.filter((l) => l.includes(path.posix.basename(url)));
  const sums = [await sum('sha256', from), await sum('sha512', from)];
  if (!about.some((l) => sums.some((x) => l.includes(x)))) { const got = fs.statSync(from).size; fs.rmSync(from); throw new Error(`${distro} arrived damaged (${got} bytes, ${sums[0].slice(0, 12)}, ${about.length} of ${lines.length} checksums are about it)`); }

  tell('prepare');
  const img = (...args) => exec(qemuImg, args);
  const prepare = async () => {
    await img('convert', '-O', 'qcow2', from, file('work'));
    await img('resize', '-q', file('work'), '10G');
    const m = await start({ disk: file('work'), seed, programs, accel, memory: 1024, log: file('boot.log') });
    // Linux gives up for good when its own start takes too long, and then nothing more comes.
    let frozen = false;
    const look = setInterval(() => { if (fs.readFileSync(file('boot.log'), 'latin1').includes('Freezing execution')) { frozen = true; m.stop(); } }, 5000);
    try {
      try { await m.ready(1200); } catch (e) { throw frozen ? new Error(`${distro} gave up during its first start`) : e; } finally { clearInterval(look); }
      await m.ask('cloud-init status --wait', 900);
      const made = await m.ask('mkdir -p /run/seed; mount -o ro /dev/disk/by-label/cidata /run/seed && sh -x /run/seed/prepare.sh /run/seed', 2400);
      if (made.code) throw new Error(`${distro} could not be prepared (${made.code}): ${made.out.slice(-3000)}`);
      await m.ask('umount /run/seed; journalctl -q --rotate --vacuum-size=1; rm -rf /var/log/cloud-init*; sync; fstrim /; (sleep 1; systemctl poweroff) >/dev/null 2>&1 &', 60);
      let timer;
      await Promise.race([m.exit, new Promise((_, fail) => { timer = setTimeout(() => fail(new Error(`${distro} did not switch off`)), 90000); })]);
      clearTimeout(timer);
    } finally { await m.stop(); }
  };
  // Another try from a fresh copy helps when a mirror or a first start hangs. On GitHub's slower ARM computers
  // about one in ten first starts of Fedora does, because their old emulator needs half a minute for single steps.
  for (let left = 2; ; left--) {
    try { await prepare(); break; } catch (e) { if (!left) throw e; console.error(`${e.message}\nTrying ${distro} once more.`); }
  }
  // An image gets its final name only when it is complete.
  await img('convert', '-O', 'qcow2', '-c', '-o', 'compression_type=zstd', file('work'), file('new'));
  fs.rmSync(file('from'), { force: true });
  fs.renameSync(file('new'), file('qcow2'));
  fs.writeFileSync(file('from'), url);
  for (const x of [from, file('work'), file('boot.log')]) fs.rmSync(x, { force: true });
}

// Makes all that are missing, one after the other.
export async function makeAll(options) {
  const { names } = missing(options.dir);
  for (const [i, d] of names.entries()) await make(d, { ...options, tell: (...x) => options.tell(d, i + 1, names.length, ...x) });
}
