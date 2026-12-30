// Plays the desktop app: starts a shift, repairs its tickets by typing into the real terminals, and looks whether the game notices.
// With an empty image directory it first lets the app make the machines. Usage: RACK_IMAGES=<directory> RACK_SEED=<seed.iso> node desktop/check-app.cjs   (needs playwright)
const path = require('node:path');
const { _electron } = require('playwright');

(async () => {
  const t = Date.now(); const s = () => `${((Date.now() - t) / 1000).toFixed(1)} s`;
  const app = await _electron.launch({ executablePath: require('electron'), args: [__dirname, '--no-sandbox'], env: { ...process.env } });
  app.process().stderr.on('data', (d) => { if (!/dbus|gpu|vaapi|gl_|raster/i.test(d)) process.stderr.write(d); });
  const page = await app.firstWindow();
  const wrong = [];
  page.on('pageerror', (e) => wrong.push(`page error: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') wrong.push(`console: ${m.text()}`); });
  const shot = async (name) => { const b = await page.screenshot({ type: 'jpeg', quality: 45 }); console.log(`SHOT ${name} ${b.toString('base64')}`); };
  await page.waitForFunction(() => window.__GA_READY__);
  console.log('page ready', s());
  const setUp = page.getByRole('button', { name: /^Set Up Linux Machines/ });
  if (await setUp.isVisible()) {
    await shot('setup');
    await setUp.click();
    let said = '';
    for (const end = Date.now() + 40 * 60000; !(await page.isVisible('[data-ga-ui="start"]'));) {
      const now = await page.evaluate(() => [...document.querySelectorAll('p[role="status"]')].map((x) => x.textContent).join(' ').trim());
      const short = now.replace(/ \d+ of (\d+ MB)/, ' $1'); if (short !== said) { said = short; console.log(`${s()}: ${now}`); }
      if (/stopped/.test(now) || Date.now() > end) { await shot('failure'); process.exit(1); }
      await page.waitForTimeout(500);
    }
    console.log('the machines are made', s());
  }
  await page.click('button[data-clock="off"]');
  await page.click('button[data-level="2"]');
  await page.click('[data-ga-ui="start"]');
  const text = () => page.evaluate(() => [...document.querySelectorAll('#real-terminals > div:not([hidden]) .xterm-rows > div')].map((x) => x.textContent.trimEnd()).join('\n').trim());
  const until = async (test, seconds, what) => { const end = Date.now() + seconds * 1000; while (Date.now() < end) { const x = await test(); if (x) return x; await page.waitForTimeout(200); } throw new Error(`${what}\n${await text()}`); };
  const state = () => page.evaluate(() => { const S = window.__GA__.state(); return { status: window.__GA__.status(), selected: S.selectedBlade, closed: S.faultsResolved, sla: S.sla, blades: S.blades.map((b) => ({ id: b.id, distro: b.distroId, fault: b.fault, incident: b.incident, cmd: b.fault && window.RACK_ZERO_META.fixCommand(b) })) }; });
  try {
    let done = 0; const used = [];
    for (let k = 0; k < 40; k++) {
      // The next ticket may need a while to arrive.
      let S = await until(async () => { const x = await state(); return (x.status !== 'playing' || x.blades.some((b) => b.fault)) && x; }, 120, 'no further ticket arrives');
      if (S.status !== 'playing') break;
      const prompt = async (id) => { const x = await text(); return x.includes(`${id}`) && /[#$]$/.test(x); };
      await until(() => prompt(S.blades[S.selected].id), 180, `${S.blades[S.selected].id} gives no prompt`);
      if (!S.blades[S.selected].fault) {
        const next = S.blades.find((b) => b.fault); if (!next) continue;
        await page.keyboard.type(`ssh ${next.id}\n`);
        S = await until(async () => { const x = await state(); return x.blades[x.selected].id === next.id && x; }, 15, `ssh ${next.id} does nothing`);
      }
      const b = S.blades[S.selected];
      await until(async () => (await text()).includes(`${b.id}`) && /[#$]$/.test(await text()), 180, `${b.id} (${b.distro}) gives no prompt`);
      console.log(`${b.id} ${b.distro} ${b.fault}/${b.incident}: prompt after ${s()}`);
      await page.waitForTimeout(500);
      const cmd = (await state()).blades[S.selected].cmd; used.push(cmd);
      await page.keyboard.type('ls -la / | head -5\n');
      await until(async () => /total \d+/.test(await text()), 15, 'ls prints nothing');
      if (k === 0) await shot('terminal');
      await page.keyboard.type(`${cmd}\n`);
      const end = Date.now() + 60000;
      while ((await state()).closed <= done) {
        if (Date.now() > end) throw new Error(`"${cmd}" did not close ${b.fault}/${b.incident} on ${b.distro}\n${await text()}`);
        await page.waitForTimeout(1500);
        // Answers a question of a package tool, and otherwise makes the game look again.
        await page.keyboard.type(/\[Y\/n\]|\[y\/n|\[y\/N\]/.test((await text()).split('\n').at(-1)) ? 'y\n' : ':\n');
      }
      done = (await state()).closed;
      console.log(`   closed with "${cmd}" after ${s()}, SLA ${(await state()).sla}`);
    }
    await page.waitForTimeout(1500);
    await shot('end');
    const won = await state();
    console.log(`the shift is ${won.status}, ${won.closed} tickets closed, after ${s()}`);
    const review = await page.evaluate(() => document.body.innerText);
    for (const cmd of used) if (cmd && !review.includes(cmd)) wrong.push(`the review does not show "${cmd}"`);
    if (won.status !== 'won') wrong.push(`the shift is ${won.status}`);
  } catch (e) { wrong.push(e.message); await shot('failure').catch(() => {}); }
  console.log(wrong.length ? `WRONG:\n${wrong.join('\n')}` : 'the app works');
  const closed = await Promise.race([app.close().then(() => true), new Promise((r) => setTimeout(() => r(false), 15000))]);
  if (!closed) { console.log('WRONG: the app does not close'); wrong.push('close'); app.process().kill('SIGKILL'); }
  process.exit(wrong.length ? 1 : 0);
})();
