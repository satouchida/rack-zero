// The finished disk images of the five distros. They are published next to the app and fetched once.
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const DISTROS = ['ubuntu', 'debian', 'rocky', 'fedora', 'opensuse'];
const BASE = 'https://github.com/satouchida/rack-zero/releases/download/machines-1';

const have = (dir, d) => fs.existsSync(path.join(dir, `${d}.qcow2`));

async function list() {
  const r = await fetch(`${BASE}/machines-${os.arch()}.json`);
  if (!r.ok) throw new Error(`the list of machines is not there (HTTP ${r.status})`);
  return r.json();
}

export async function missing(dir) {
  const names = DISTROS.filter((d) => !have(dir, d));
  if (!names.length) return { names, size: 0 };
  const all = await list().catch(() => null);
  return { names, size: all ? names.reduce((sum, d) => sum + all[d].size, 0) : 0 };
}

// Goes on where an earlier try stopped. A file gets its final name only after its checksum was right.
export async function download(dir, tell) {
  fs.mkdirSync(dir, { recursive: true });
  const all = await list();
  const names = DISTROS.filter((d) => !have(dir, d));
  const total = names.reduce((sum, d) => sum + all[d].size, 0);
  let before = 0; let told = 0;
  for (const d of names) {
    const part = path.join(dir, `${d}.part`);
    let at = fs.existsSync(part) ? fs.statSync(part).size : 0;
    if (at < all[d].size) {
      const r = await fetch(`${BASE}/${all[d].file}`, { headers: at ? { Range: `bytes=${at}-` } : {} });
      if (!r.ok) throw new Error(`${d}: HTTP ${r.status}`);
      if (r.status !== 206) at = 0;
      const out = fs.createWriteStream(part, { flags: at ? 'a' : 'w' });
      try {
        for await (const chunk of r.body) {
          await new Promise((done, fail) => { out.write(chunk, (e) => (e ? fail(e) : done())); });
          at += chunk.length;
          if (Date.now() - told > 300) { told = Date.now(); tell(before + at, total); }
        }
      } finally { await new Promise((done) => { out.end(done); }); }
    }
    const hash = createHash('sha256');
    for await (const chunk of fs.createReadStream(part)) hash.update(chunk);
    if (hash.digest('hex') !== all[d].sha256) { fs.rmSync(part); throw new Error(`${d} arrived damaged`); }
    fs.renameSync(part, path.join(dir, `${d}.qcow2`));
    before += all[d].size;
  }
}
