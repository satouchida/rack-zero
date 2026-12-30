// The desktop app: shows the game and runs the blades of a shift as virtual machines.
import { app, BrowserWindow, ipcMain, net, protocol, shell } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { DISTROS, VERSION, makeAll, missing } from './make.mjs';
import { Rack } from './rack.mjs';

const here = import.meta.dirname;
const game = [path.join(here, 'game'), path.join(here, '../game')].find((d) => fs.existsSync(path.join(d, 'index.html')));
const images = process.env.RACK_IMAGES || path.join(app.getPath('userData'), `machines-${VERSION}`);
// The files that turn an official cloud image into a blade.
const seed = process.env.RACK_SEED || path.join(process.resourcesPath, 'seed.iso');
const programs = [path.join(process.resourcesPath, 'qemu')].find((d) => fs.existsSync(d));

protocol.registerSchemesAsPrivileged([{ scheme: 'rack', privileges: { standard: true, secure: true, supportFetchAPI: true } }]);

app.whenReady().then(() => {
  protocol.handle('rack', (request) => {
    const name = decodeURIComponent(new URL(request.url).pathname).replace(/^\/$/, '/index.html');
    const [base, rest] = name.startsWith('/desktop/xterm/') ? [path.join(here, 'node_modules/@xterm'), { 'xterm.mjs': 'xterm/lib/xterm.mjs', 'xterm.css': 'xterm/css/xterm.css', 'addon-fit.mjs': 'addon-fit/lib/addon-fit.mjs' }[name.slice(15)] ?? 'none']
      : name.startsWith('/desktop/') ? [path.join(here, 'ui'), name.slice(9)] : [game, name];
    const file = path.join(base, rest);
    if (!file.startsWith(base + path.sep)) return new Response('', { status: 404 });
    return net.fetch(pathToFileURL(file).href).catch(() => new Response('', { status: 404 }));
  });

  const window = new BrowserWindow({
    width: 1360, height: 900, minWidth: 800, minHeight: 600, backgroundColor: '#000000', title: 'Rack Zero',
    webPreferences: { preload: path.join(here, 'preload.cjs'), contextIsolation: true, sandbox: true, spellcheck: false },
  });
  window.setMenuBarVisibility(false);
  window.webContents.setWindowOpenHandler(({ url }) => { if (url.startsWith('https://')) shell.openExternal(url); return { action: 'deny' }; });
  window.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('rack://game/')) e.preventDefault(); });

  const accel = process.env.RACK_ACCEL;
  const qemuImg = programs ? path.join(programs, 'qemu-img') : 'qemu-img';
  const rack = new Rack({
    images, work: path.join(app.getPath('temp'), `rack-zero-${process.pid}`),
    qemuImg, machine: { programs, accel },
    tell: (kind, blade, data) => { if (!window.isDestroyed()) window.webContents.send('news', kind, blade, data); },
  });
  ipcMain.handle('missing', () => missing(images));
  let making = null; let told = 0;
  const progress = (...x) => {
    // Pieces of a download arrive much faster than anyone can read.
    if (x[3] === 'download' && Date.now() - told < 300) return;
    told = Date.now();
    if (!window.isDestroyed()) window.webContents.send('news', 'progress', null, x);
  };
  ipcMain.handle('make', () => (making ??= makeAll({ dir: images, seed, programs, accel, qemuImg, get: (...x) => net.fetch(...x), tell: progress }).finally(() => { making = null; })));
  ipcMain.handle('open', (_, blades) => rack.open(blades.map(({ id, distro }) => {
    if (!DISTROS.includes(distro) || !/^[a-z]+-\d\d$/.test(id)) throw new Error('unknown blade');
    return { id, distro };
  })));
  ipcMain.handle('ticket', (_, ...x) => rack.ticket(...x));
  ipcMain.handle('check', (_, blade) => rack.check(blade));
  ipcMain.handle('close', () => rack.close());
  ipcMain.on('write', (_, blade, text) => rack.write(blade, text));
  ipcMain.on('resize', (_, cols, rows) => rack.resize(cols, rows));
  window.webContents.on('did-start-navigation', (e) => { if (e.isMainFrame && !e.isSameDocument) rack.close(); });

  let leaving = false;
  app.on('before-quit', (e) => { if (!leaving) { leaving = true; e.preventDefault(); rack.close().finally(() => app.quit()); } });
  window.loadURL('rack://game/index.html');
});
app.on('window-all-closed', () => app.quit());
