// Starts one blade: a 64-bit Linux in QEMU, with two consoles.
// hvc0 is the learner's terminal. hvc1 is a root shell for the game, which breaks things and looks whether they are repaired.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';

const TARGETS = {
  x64: { program: 'qemu-system-x86_64', machine: 'q35' },
  arm64: { program: 'qemu-system-aarch64', machine: 'virt' },
};
// The system's own virtual machine support. Without it QEMU falls back to its emulator (tcg), which is slower.
const ACCEL = { darwin: 'hvf', win32: 'whpx', linux: 'kvm' };

// Slow test machines get more time for every answer.
const PATIENCE = Number(process.env.RACK_PATIENCE || 1);

const freePort = () => new Promise((done, fail) => {
  const s = net.createServer().on('error', fail).listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => done(port)); });
});

async function connect(port, over, seconds = 20) {
  for (const end = Date.now() + seconds * 1000; ;) {
    try {
      return await new Promise((done, fail) => { const c = net.connect(port, '127.0.0.1', () => done(c)); c.on('error', fail); });
    } catch (e) { if (over() || Date.now() > end) throw e; await new Promise((r) => setTimeout(r, 100)); }
  }
}

// Fedora gives its disks 45 seconds to appear and then stops for good in an emergency shell that nobody can log in to.
// A slow computer without support for virtual machines needs longer. systemd takes this from the machine's hardware description.
const DEVICES = `io.systemd.credential.binary:systemd.unit-dropin.dev-.device=${Buffer.from('[Unit]\nJobRunningTimeoutSec=10min\n').toString('base64')}`;

// programs: directory with the app's own QEMU. Without it the installed one is used.
// disk: a qcow2 file that this machine may write to. data: a second, empty one for tickets about full disks.
// seed: an ISO for cloud-init, only for the first boot, which also needs the internet.
export async function start(options) {
  // Between the choice of a free port and QEMU's use of it, another program or machine can take it.
  for (let left = 4; ; left--) {
    try { return await begin(options); } catch (e) { if (!left || !/find an available port|address already in use/i.test(e.message)) throw e; }
  }
}

async function begin(options) {
  const accel = options.accel ?? ACCEL[process.platform] ?? 'tcg';
  if (accel === 'tcg' || (accel === 'kvm' && !fs.existsSync('/dev/kvm'))) return launch({ ...options, accel: 'tcg' });
  // On a Mac without this support QEMU ends at once instead of falling back.
  try { return await launch({ ...options, accel }); } catch (e) { if (!/hvf|HV_/.test(e.message)) throw e; return launch({ ...options, accel: 'tcg' }); }
}

async function launch({ disk, data, seed, programs, arch = os.arch(), accel, memory = 512, extra = [], log }) {
  const t = TARGETS[arch];
  // Linux on ARM signs its pointers, which older emulators do very slowly in the exact way of a real processor.
  const cpu = arch === 'arm64' && accel === 'tcg' ? 'max,pauth-impdef=on' : 'max';
  const ports = [await freePort(), await freePort(), await freePort()];
  const name = `blade-${process.pid}-${ports.join('-')}-${Date.now()}`;
  const args = [
    '-name', name, '-machine', t.machine, ...[...new Set([accel, 'tcg'])].flatMap((a) => ['-accel', a]), '-cpu', cpu, '-m', String(memory), '-smp', '1',
    '-display', 'none', '-nodefaults', '-no-user-config',
    ...(programs ? ['-L', path.join(programs, 'share')] : []),
    ...(arch === 'arm64' ? ['-bios', programs ? path.join(programs, 'share', 'edk2-aarch64-code.fd') : process.env.RACK_FIRMWARE || 'edk2-aarch64-code.fd'] : []),
    '-drive', `file=${disk},if=none,id=disk,format=qcow2,discard=unmap`, '-device', 'virtio-blk-pci,drive=disk,bootindex=0',
    ...(seed ? ['-drive', `file=${seed},if=virtio,format=raw,readonly=on`] : []),
    ...(data ? ['-drive', `file=${data},if=none,id=data,format=qcow2`, '-device', 'virtio-blk-pci,drive=data,serial=data'] : []),
    // A finished blade has no way out: the game must work without a network, and a learner's mistake must stay inside.
    ...(seed ? ['-netdev', 'user,id=net', '-device', 'virtio-net-pci,netdev=net,romfile='] : ['-nic', 'none']),
    '-device', 'virtio-rng-pci',
    // The boot loader of Rocky and openSUSE stops without a display card, even with no window to show it in.
    ...(arch === 'x64' ? ['-vga', 'std'] : ['-device', 'ramfb']),
    '-smbios', `type=11,value=${DEVICES}`,
    '-serial', log ? `file:${log}` : 'null',
    '-device', 'virtio-serial-pci',
    ...[0, 1].flatMap((n) => ['-chardev', `socket,id=c${n},host=127.0.0.1,port=${ports[n]},server=on,wait=off`, '-device', `virtconsole,chardev=c${n}`]),
    '-qmp', `tcp:127.0.0.1:${ports[2]},server=on,wait=off`,
    ...extra,
  ];
  process.setMaxListeners(0);
  const child = spawn(programs ? path.join(programs, t.program) : t.program, args, { stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true });
  // No machine may outlive the app.
  const reap = () => child.kill('SIGKILL');
  process.once('exit', reap);
  child.once('exit', () => process.removeListener('exit', reap));
  let errors = ''; let ended = null;
  child.stderr.on('data', (d) => { errors = (errors + d).slice(-4000); });
  const exit = new Promise((done) => { child.on('error', (e) => { ended = e.message; done(ended); }); child.on('close', (code) => { ended ??= `QEMU ended (${code}): ${errors}`; done(ended); }); });
  const lines = ports.map((p) => connect(p, () => ended !== null));
  // A port that another machine took may have answered. Its console must be free for its own game.
  exit.then(() => lines.forEach((l) => l.then((c) => c.destroy(), () => {})));
  // The third line tells the machine's name, and only once QEMU has all its ports. So these are the consoles of this very machine.
  const named = async () => {
    const [a, b, q] = await Promise.all(lines);
    await new Promise((done) => {
      let said = ''; q.on('error', () => {});
      q.on('data', (d) => { said += d; if (said.includes(name)) done(); });
      q.write('{"execute":"qmp_capabilities"}\n{"execute":"query-name"}\n');
    });
    q.end(); return [a, b];
  };
  const [terminal, control] = await Promise.race([named(), exit.then((e) => { throw new Error(e); })]);
  let heard = ''; let wake = () => {};
  control.on('data', (d) => { heard = (heard + d).slice(-400000); wake(); });
  for (const s of [terminal, control]) s.on('error', () => {});
  const wait = (test, seconds, what) => new Promise((done, fail) => {
    const timer = setTimeout(() => { wake = () => {}; fail(new Error(`no answer from the machine after ${seconds} s to "${what.slice(0, 300)}": ${heard.slice(-500)}`)); }, seconds * 1000);
    wake = () => { const x = test(heard); if (x) { clearTimeout(timer); wake = () => {}; done(x); } };
    exit.then((e) => { clearTimeout(timer); fail(new Error(e)); });
    wake();
  });
  let queue = Promise.resolve(); let n = 0;
  // Runs a script as root, one at a time. Returns what it printed and its exit code.
  const run = (script, seconds) => {
    const id = `${process.pid}-${++n}`;
    heard = '';
    // What comes before the first mark is left over from earlier. In short lines, because a terminal drops what does not fit into its buffer.
    const code = Buffer.from(script).toString('base64').match(/.{1,900}/g) ?? [''];
    control.write(`:>/run/rack-ask.b\n${code.map((x) => `echo ${x} >>/run/rack-ask.b\n`).join('')}{ base64 -d /run/rack-ask.b >/run/rack-ask; echo "<<$?+${id}>>"; SYSTEMD_PAGER=cat PAGER=cat sh /run/rack-ask 2>&1 </dev/null; echo "<<$?:${id}>>"; }\n`);
    return wait((x) => { const m = x.match(new RegExp(`<<\\d+\\+${id}>>\\s*([\\s\\S]*)<<(\\d+):${id}>>`)); return m && { out: m[1].replace(/\r/g, ''), code: Number(m[2]) }; }, seconds, script);
  };
  const ask = (script, seconds = 30) => (queue = queue.catch(() => {}).then(() => run(script, seconds * PATIENCE)));
  return {
    terminal, ask, exit, pid: child.pid, warnings: () => errors.trim(),
    // Waits until the control shell answers.
    async ready(seconds = 120) {
      const end = Date.now() + seconds * 1000;
      // Until the shell reads them, these lines pile up in the terminal, and one may be cut off anywhere.
      // So they hold nothing that a shell would wait for the end of. The backslash tells an answer from an echo.
      for (let k = 0; ; k++) {
        control.write(`\necho rack\\-here${k}\n`);
        try { await wait((x) => /rack-here\d/.test(x), Math.min(3 + k, 15), 'are you there'); return; } catch (e) { if (Date.now() > end || ended) throw e; }
      }
    },
    stop() { child.kill(); return exit; },
  };
}
