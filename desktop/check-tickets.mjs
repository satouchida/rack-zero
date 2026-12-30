// Breaks, wrongly repairs and repairs tickets on real machines, with the commands that the game itself teaches.
// Usage: node desktop/check-tickets.mjs <directory with images> <distro> [ticket...]   (JOBS=how many at once)
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { start } from './machine.mjs';
import { TICKETS, familyOf, harm, setup } from './tickets.mjs';

const window = {};
vm.runInNewContext(fs.readFileSync(path.join(import.meta.dirname, '../game/rules.js'), 'utf8'), { window, TextEncoder });
const META = Object.values(window).map((x) => x.META || x).find((x) => x?.INCIDENTS);
const [dir, distro, ...only] = process.argv.slice(2);
const f = familyOf(distro);
const all = Object.entries(META.INCIDENTS).flatMap(([k, list]) => list.map((inc) => ({ k, ...inc }))).filter((x) => !only.length || only.includes(x.id));
const work = all.flatMap((inc, i) => [{ inc, i, way: 'cmd' }, ...(inc.bad ? [{ inc, i, way: 'bad' }] : [])]);
const total = work.length; const failed = []; let up = 0;

async function one({ inc, i, way }) {
  const n = { ...META.rollNames(42 + i, i % 4, i), family: f };
  const copy = path.resolve(dir, `${distro}-${inc.id}-${way}.copy`); const data = `${copy}.data`;
  execFileSync('qemu-img', ['create', '-q', '-f', 'qcow2', '-F', 'qcow2', '-b', path.resolve(dir, `${distro}.qcow2`), copy]);
  execFileSync('qemu-img', ['create', '-q', '-f', 'qcow2', data, '256M']);
  const t = Date.now(); const m = await start({ disk: copy, data, accel: process.env.ACCEL }); const notes = [];
  const t2 = TICKETS[inc.id]; const fixed = async () => (await m.ask(t2.ok(n, f))).code === 0;
  try {
    await m.ready(120); up++;
    const s = await m.ask(setup(n, distro, 'app-02'), 60); if (s.out.trim() || s.code) notes.push(`setup said: ${s.out.trim().slice(0, 500)}`);
    await m.ask('sleep 1');
    const before = (await m.ask(harm(inc.id, n, f))).out.trim(); if (before && !['no-user', 'nice', 'group', 'locked', 'two-groups'].includes(inc.id)) notes.push(`harm before the ticket: ${before}`);
    const b = await m.ask(t2.set(n, f), 60); if (b.out.trim()) notes.push(`breaking said: ${b.out.trim().slice(0, 500)}`);
    if (await fixed()) notes.push('counts as repaired although it is broken');
    if (t2.names) for (const [, key, value] of (await m.ask(t2.names(n))).out.matchAll(/(\w+)=(\S*)/g)) { n[key] = value; if (!value) notes.push(`no value for ${key}`); }
    // Zypper asks its question on the terminal itself, which this shell does not have.
    const command = inc[way](n, f).replace(/^zypper in/, 'zypper -n in');
    const r = await m.ask(`yes | (${command})`, 60);
    let good = false; for (let k = 0; k < 15 && !good; k++) { good = await fixed(); if (!good) await m.ask('sleep 1'); if (way === 'bad' && k > 3) break; }
    const hurt = (await m.ask(harm(inc.id, n, f))).out.trim().replace(/\s+/g, ' ');
    if (way === 'cmd' && (!good || hurt)) notes.push(`"${command}" gives repaired=${good} harm=[${hurt}]: exit ${r.code} ${r.out.slice(-600)}\n${(await m.ask(`systemctl --failed --no-legend; journalctl -b -n 8 --no-pager -o cat; ip route; df -h | tail -4; date`)).out}`);
    if (way === 'bad' && good && !hurt) notes.push(`the wrong command "${command}" goes unnoticed`);
    console.log(`${notes.length ? 'FAIL' : 'ok  '} ${distro} ${inc.k}/${inc.id} ${way} ${((Date.now() - t) / 1000).toFixed(0)}s${way === 'bad' ? ` repaired=${good} harm=[${hurt}]` : ''}${notes.map((x) => `\n     ${x}`).join('')}`);
  } catch (e) { notes.push(e.message); console.log(`FAIL ${distro} ${inc.id} ${way}: ${e.message.slice(0, 1200)}`); }
  m.stop(); await m.exit; fs.rmSync(copy); fs.rmSync(data);
  if (notes.length) failed.push(`${inc.id} ${way}`);
  if (!up) { console.log('No machine starts, so the rest is left out.'); work.length = 0; }
}
await Promise.all(Array.from({ length: Number(process.env.JOBS || 3) }, async () => { while (work.length) await one(work.shift()); }));
console.log(`${distro}: ${total - failed.length} of ${total} right${failed.length ? `, wrong: ${failed.join(', ')}` : ''}`);
process.exit(failed.length ? 1 : 0);
