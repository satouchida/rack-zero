// Temporary: prints what the real tools say, for design/distro-facts.md.
import { start } from '../desktop/machine.mjs';
const m = await start({ disk: 'out/fedora.qcow2' });
await m.ready(120);
const unit = (n, x) => `printf '${x}' >/etc/systemd/system/${n}`;
console.log((await m.ask([
  unit('legacy-sync.service', '[Service]\\nExecStart=/bin/sleep 999\\n'),
  unit('legacy-sync.timer', '[Timer]\\nOnCalendar=hourly\\n[Install]\\nWantedBy=timers.target\\n'),
  unit('legacy-sync.socket', '[Socket]\\nListenStream=/run/ls.sock\\n[Install]\\nWantedBy=sockets.target\\n'),
  'systemctl daemon-reload',
  ...['systemctl enable --now legacy-sync.timer', 'systemctl enable --now legacy-sync.socket', 'systemctl start legacy-sync', 'systemctl stop legacy-sync', 'systemctl disable legacy-sync.timer', 'systemctl mask legacy-sync.timer', 'systemctl start legacy-sync.timer', 'systemctl unmask legacy-sync.timer',
    'systemctl enable nope', 'systemctl stop nope', 'systemctl start nope', 'systemctl is-enabled nope', 'systemctl is-active nope', 'systemctl is-failed nope', 'systemctl status nope', 'systemctl status chronyd | head -4',
    'timedatectl set-time 00:00', 'timedatectl', 'cat /etc/os-release', 'uname -r', 'rpm -q systemd dnf5 rpm chrony cronie sudo openssh-server shadow-utils', 'stat -c "%a %n" /etc/ssh/sshd_config /usr/bin/sudo /etc/shadow', 'rpm -q rsyslog', 'passwd -S root', 'systemctl list-units --no-legend "kmscon*" "getty*"', 'free -m', 'systemd-analyze',
  ].map((c) => `echo '$ ${c.replaceAll("'", "'\\''")}'; ${c}; echo "= $?"`)].join('\n'), 90)).out);
m.stop(); process.exit();
