// The shift terminal of the desktop app: one real terminal for each blade, and news about the blade for the game.
import { Terminal } from '/desktop/xterm/xterm.mjs';
import { FitAddon } from '/desktop/xterm/addon-fit.mjs';

const MACHINES = window.RackMachines;
const decode = (x) => new TextDecoder().decode(Uint8Array.from(atob(x), (c) => c.charCodeAt(0)));

export async function openRealRack({ dock, onCommand, onHint, onSsh, onState }) {
  const css = document.createElement('link');
  css.rel = 'stylesheet';
  css.href = '/desktop/xterm/xterm.css';
  const own = document.createElement('style');
  own.textContent = `
    #terminal-dock.is-real #terminal-form, #terminal-dock.is-real #quick-tokens { display: none; }
    #terminal-dock.is-real #terminal-output { flex: 0 1 auto; max-height: 30%; min-height: 0; }
    #real-terminals { flex: 1 1 0; min-height: 160px; position: relative; background: #000; }
    #real-terminals > div { position: absolute; inset: 4px 8px; }
    #real-terminals > div[hidden] { display: none; }`;
  document.head.append(css, own);
  const box = document.createElement('div');
  box.id = 'real-terminals';
  dock.classList.add('is-real');
  dock.append(box);

  const screens = [0, 1, 2, 3].map((index) => {
    const el = document.createElement('div');
    el.hidden = index !== 0;
    box.append(el);
    const term = new Terminal({ fontSize: 15, fontFamily: 'ui-monospace, Menlo, Consolas, monospace', theme: { background: '#000000', foreground: '#f2f5f9' }, minimumContrastRatio: 7, scrollback: 5000, macOptionIsMeta: true });
    const fit = new FitAddon();
    term.loadAddon(fit);
    term.open(el);
    term.onData((x) => MACHINES.write(index, x));
    term.parser.registerOscHandler(7770, (x) => {
      const [what, a, b] = x.split(';');
      if (what === 'hint') onHint();
      if (what === 'ssh') onSsh(a);
      if (what === 'done') onCommand(index, Number(a), b ? decode(b) : '');
      return true;
    });
    return { el, term, fit, key: '', state: 'off' };
  });

  let shown = 0; let shift = '';
  const fitNow = () => {
    const s = screens[shown];
    if (!box.clientHeight) return;
    s.fit.fit();
    for (const o of screens) o.term.resize(s.term.cols, s.term.rows);
    MACHINES.resize(s.term.cols, s.term.rows);
  };
  new ResizeObserver(fitNow).observe(box);

  const TEXT = {
    starting: 'Starting the machine...',
    failed: 'The machine did not start.',
    down: 'The machine has switched off.',
  };
  // The machines do not come with the app. The start screen offers to make them once, from the distros' own downloads.
  const start = document.querySelector('[data-ga-ui="start"]');
  const gb = (x) => `${(x / 1e9).toFixed(1)} GB`;
  const get = document.createElement('button');
  get.type = 'button';
  get.className = 'is-main';
  get.dataset.machines = '';
  const say = document.createElement('p');
  say.setAttribute('role', 'status');
  const offer = async () => {
    const need = await MACHINES.missing().catch(() => null);
    const ready = need && !need.names.length;
    start.hidden = !ready;
    start.disabled = !ready;
    get.hidden = Boolean(ready);
    get.textContent = need?.size ? `Set Up Linux Machines (about ${gb(need.size)})` : 'Set Up Linux Machines';
    say.textContent = ready ? '' : 'Shifts run on real Linux machines. The app downloads them once from Ubuntu, Debian, Rocky, Fedora and openSUSE and prepares them here. After that they work without a network.';
  };
  get.addEventListener('click', async () => {
    get.hidden = true;
    say.textContent = 'Starting...';
    let trouble = '';
    try { await MACHINES.make(); } catch (e) { trouble = e.message.replace(/^.*?Error: /, ''); }
    await offer();
    if (trouble) say.textContent = `The setup stopped: ${trouble}. Try again to go on where it stopped.`;
  });
  start.before(get);
  start.parentElement.after(say);
  await offer();

  MACHINES.listen((kind, index, data) => {
    if (kind === 'progress') {
      const [distro, number, count, step, done, total] = data;
      const name = `${{ ubuntu: 'Ubuntu', debian: 'Debian', rocky: 'Rocky', fedora: 'Fedora', opensuse: 'openSUSE' }[distro]} (${number} of ${count})`;
      say.textContent = step === 'download' ? `${name}: downloaded ${Math.floor(done / 1e6)} of ${Math.floor(total / 1e6)} MB.` : `${name}: installing its programs. This takes a few minutes.`;
      return;
    }
    const s = screens[index];
    if (kind === 'output') { s.term.write(data); return; }
    s.state = kind;
    if (kind === 'starting' || kind === 'up') s.term.reset();
    if (TEXT[kind]) s.term.write(`\x1b[93m${TEXT[kind]}\x1b[0m\r\n${data ? `${data}\r\n`.replace(/\n/g, '\r\n') : ''}`);
    onState(index, kind);
  });

  return {
    // Makes the machines match the game: called after every change of the game's state.
    sync(S, playing) {
      if (!playing) return;
      const now = `${S.shiftSeed}:${S.examMode}:${S.blades.map((b) => b.distroId)}`;
      if (now !== shift) {
        shift = now;
        for (const s of screens) s.key = '';
        MACHINES.open(S.blades.map((b) => ({ id: b.id, distro: b.distroId.split('-')[0] })));
      }
      S.blades.forEach((b, i) => {
        const s = screens[i];
        // A repaired blade keeps its machine, so that the learner can go on looking around in it.
        if (s.key && !b.fault) return;
        const key = `${b.incident}:${b.n.ppid}`;
        if (s.key === key) return;
        s.key = key;
        MACHINES.ticket(i, { ...b.n }, b.incident).then((names) => {
          if (!names) return;
          Object.assign(b.n, names);
          // The review after the shift shows this command, so it needs the real process numbers too.
          const open = S.incidents.findLast((x) => x.blade === b.id && !x.resolved);
          if (open && b.fault) open.cmd = window.RACK_ZERO_META.fixCommand(b);
        });
      });
      if (shown !== S.selectedBlade) {
        shown = S.selectedBlade;
        screens.forEach((s, i) => { s.el.hidden = i !== shown; });
        fitNow();
      }
    },
    end() { shift = ''; MACHINES.close(); },
    check: (index) => MACHINES.check(index),
    run(line) { MACHINES.write(shown, `\x15${line}\n`); screens[shown].term.focus(); },
    focus() { screens[shown].term.focus(); },
    // Types a line without running it.
    put(line) { MACHINES.write(shown, `\x15${line}`); screens[shown].term.focus(); },
  };
}
