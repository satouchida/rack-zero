// The four blades of a shift, each a real machine. The app's main process owns one Rack; the game talks to it through preload.cjs.
import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import { start } from './machine.mjs';
import { TICKETS, familyOf, harm, setup } from './tickets.mjs';

const exec = promisify(execFile);

export class Rack {
  // images: directory with <distro>.qcow2. work: directory for the copies that a shift may change. tell(kind, blade, data): news for the game.
  constructor({ images, work, tell, qemuImg = 'qemu-img', machine = {} }) {
    Object.assign(this, { images, work, tell, qemuImg, machine, blades: [], running: new Set(), shift: 0, files: 0, size: [80, 24] });
  }

  async #boot(b) {
    const { shift } = this;
    const name = path.join(this.work, `${b.id}-${++this.files}`);
    const [disk, data] = [`${name}.qcow2`, `${name}-data.qcow2`];
    await fs.mkdir(this.work, { recursive: true });
    const image = path.resolve(this.images, `${b.distro}.qcow2`);
    if (!existsSync(image)) throw new Error('It is not set up yet. Choose Set Up Linux Machines on the start screen.');
    await exec(this.qemuImg, ['create', '-q', '-f', 'qcow2', '-F', 'qcow2', '-b', image, disk]);
    await exec(this.qemuImg, ['create', '-q', '-f', 'qcow2', data, '64M']);
    const m = await start({ ...this.machine, disk, data });
    this.running.add(m);
    if (this.shift !== shift) this.#close(m);
    m.terminal.on('data', (x) => { if (b.m === m) this.tell('output', b.index, x); });
    m.exit.then(async () => {
      this.running.delete(m);
      await Promise.allSettled([fs.rm(disk), fs.rm(data)]);
      if (b.m === m && !m.closing) { b.m = null; this.tell('down', b.index); }
    });
    try { await m.ready(180); } catch (e) { this.#close(m); throw e; }
    return m;
  }

  #close(m) { if (m) { m.closing = true; m.stop(); } }

  // Starts a shift. blades: [{ id, distro }]. The machines start at the same time; tickets wait until theirs is up.
  open(blades) {
    this.close();
    const shift = this.shift;
    this.blades = blades.map((x, index) => ({ ...x, index, m: null, turn: Promise.resolve(), known: new Set() }));
    for (const b of this.blades) b.spare = this.#spare(b, shift);
  }

  #spare(b, shift) {
    const p = this.#boot(b).then((m) => { if (this.shift !== shift) { this.#close(m); throw new Error('the shift is over'); } return m; });
    p.catch(() => {});
    return p;
  }

  // Gives a blade a new ticket, or none (incident null). Every ticket gets a fresh machine, so nothing is left from the last one.
  // Returns the names that only the running machine knows, such as process numbers.
  ticket(index, n, incident) {
    const b = this.blades[index]; const shift = this.shift;
    b.turn = b.turn.catch(() => {}).then(async () => {
      if (this.shift !== shift) return null;
      // The last machine goes first. Otherwise the learner would still type into it while the new one starts.
      const old = b.m; b.m = null; this.#close(old);
      this.tell('starting', index);
      const f = familyOf(b.distro); const names = {};
      let m;
      try {
        const { spare } = b; b.spare = null;
        m = await (spare ?? this.#spare(b, shift));
        await m.ask(setup(n, b.distro, b.id), 90);
        if (incident) {
          const t = TICKETS[incident];
          await m.ask(t.set({ ...n, family: f }, f), 90);
          if (t.names) for (const [, k, v] of (await m.ask(t.names(n))).out.matchAll(/(\w+)=(\d+)/g)) names[k] = Number(v);
        }
        // The terminal starts now, so its prompt has the blade's name.
        await m.ask(`stty -F /dev/hvc0 cols ${this.size[0]} rows ${this.size[1]}; systemctl restart serial-getty@hvc0`);
      } catch (e) { this.#close(m); if (this.shift === shift) this.tell('failed', index, e.message); return null; }
      if (this.shift !== shift) { this.#close(m); return null; }
      Object.assign(b, { m, n: { ...n, ...names }, incident, known: new Set() });
      this.tell('up', index);
      return names;
    });
    return b.turn;
  }

  // Looks at a blade after a command. harm lists only damage that was not there at the last look.
  async check(index) {
    const b = this.blades[index]; const { m, n, incident } = b;
    if (!m || !incident) return { fixed: false, harm: [] };
    const f = familyOf(b.distro);
    const none = { fixed: false, harm: [] };
    let seen; let fixed;
    try { seen = await m.ask(harm(incident, n, f)); fixed = (await m.ask(TICKETS[incident].ok(n, f))).code === 0; } catch (e) { if (m.closing || b.m !== m) return none; throw e; }
    if (b.m !== m) return none;
    const found = seen.out.trim().split(/\s+/).filter(Boolean);
    const fresh = found.filter((x) => !b.known.has(x));
    b.known = new Set(found);
    return { fixed, harm: fresh };
  }

  write(index, text) { this.blades[index]?.m?.terminal.write(text); }

  resize(cols, rows) {
    this.size = [cols, rows].map((x) => Math.min(500, Math.max(10, x | 0)));
    for (const b of this.blades) b.m?.ask(`stty -F /dev/hvc0 cols ${this.size[0]} rows ${this.size[1]}`).catch(() => {});
  }

  async close() {
    this.shift++;
    const going = [...this.running];
    for (const m of going) this.#close(m);
    this.blades = [];
    await Promise.all(going.map((m) => m.exit));
    if (!this.blades.length) await fs.rm(this.work, { recursive: true, force: true }).catch(() => {});
  }
}
