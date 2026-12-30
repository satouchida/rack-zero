# Distro facts behind the simulated blades

Checked on 2026-12-26, and on 2026-12-30 for Fedora 44, which replaced Fedora 41 when that reached its end of life. "Image" means the file or program inside the distribution's official container image on Docker Hub.

| Topic | Ubuntu 24.04 | Debian 12 | Rocky 9 | Fedora 44 | openSUSE Leap 15.6 |
| --- | --- | --- | --- | --- | --- |
| Group with sudo rights | `sudo` [1] | `sudo` [2] | `wheel` [3] | `wheel` [4] | none until an admin turns on the `wheel` rule [5] |
| Password sudo asks for | the user's | the user's | the user's [3] | the user's | root's [5] |
| `useradd` without `-m` | no home directory | no home directory | creates it | creates it | creates it |
| Home directory mode from `useradd` | 0750 | 0755 | 0700 | 0700 | 0700 |
| Default shell from `useradd` | `/bin/sh` | `/bin/sh` | `/bin/bash` | `/bin/bash` | `/bin/bash` |
| `passwd -S`, set / locked | `P` / `L` | `P` / `L` | `PS` / `LK` | `P` / `L` | `P` / `L` |
| `/etc/shadow` mode | 0640 | 0640 | 0000 | 0000 | 0640 |
| Cron unit | `cron` | `cron` | `crond` | `crond` | `cron` [6] |
| Syslog files by default | yes [12] | no [7] | yes [13] | no [8] | yes [9] |
| Where sudo and SSH messages go | `/var/log/auth.log` [12] | journal | `/var/log/secure` [13] | journal | `/var/log/messages` [14] |
| `/usr/bin/sudo` mode | 4755 | not checked, game uses 4755 | 4111 [15] | 4111 | not checked, game uses 4755 |
| `/etc/ssh/sshd_config` mode | 0644 | not checked, game uses 0644 | 0600 [16] | 0600 [19] | not checked, game uses 0600 |
| systemd version (its wording changes) | 255 | 252 | 252 | 259 [19] | 254 [18] |
| `ufw` | present, off [10] | not installed [11] | no | no | no |

Rows without a number come from the images (`/etc/login.defs`, `/etc/default/useradd`, file modes, strings in `passwd`), except where listed below.

## Where the rack differs from a fresh install

- **openSUSE:** the rack comments out `Defaults targetpw` and `ALL ALL=(ALL) ALL` and turns on `%wheel`, following SUSE's guide [5]. The hints, the Quick Guide and `/etc/sudoers` in the game say so.
- **Debian 12:** `ufw` is installed, although a fresh system has none.
- **Ubuntu 24.04:** a fresh server starts SSH through `ssh.socket`, and `ssh.service` is not enabled [17]. The rack enables `ssh.service`, as older versions did. `ufw` is on, although a fresh system has it off [10].

## Sources

1. <https://ubuntu.com/server/docs/how-to/security/user-management/>
2. `/etc/sudoers` from Debian's sudo package, read in the `istio/app_sidecar_base_debian_12` image
3. <https://docs.redhat.com/en/documentation/Red_Hat_Enterprise_Linux/9/html/configuring_basic_system_settings/managing-sudo-access_configuring-basic-system-settings>
4. `/etc/sudoers` in the `fedora:44` image
5. <https://www.suse.com/support/kb/doc/?id=000016906> and <https://doc.opensuse.org/documentation/leap/security/html/book-security/sec-sec-user-management.html>
6. <https://build.opensuse.org/projects/openSUSE:Leap:15.2/packages/cronie/files/cronie.spec?expand=1>
7. <https://www.debian.org/releases/bookworm/i386/release-notes/ch-information.en.html>
8. <https://fedoraproject.org/wiki/Changes/NoDefaultSyslog>
9. <https://doc.opensuse.org/documentation/leap/tuning/html/book-tuning/cha-tuning-syslog.html>
10. <https://documentation.ubuntu.com/security/security-features/network/firewall/>
11. <https://linuxcapable.com/how-to-install-ufw-on-debian-linux/> (third party)
12. `rsyslog` package for 24.04: priority "important", task "minimal", and its file `50-default.conf`
13. [rsyslog.conf](https://gitlab.com/redhat/centos-stream/rpms/rsyslog/-/blob/c9s/rsyslog.conf) in CentOS Stream 9, and [Red Hat's guide](https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/configuring_basic_system_settings/assembly_troubleshooting-problems-using-log-files_configuring-basic-system-settings)
14. [rsyslog.conf.in](https://build.opensuse.org/projects/openSUSE/packages/rsyslog/files/rsyslog.conf.in?expand=0) of openSUSE: everything except mail and news goes to `/var/log/messages`
15. [sudo.spec](https://gitlab.com/redhat/centos-stream/rpms/sudo/-/blob/c9s/sudo.spec) in CentOS Stream 9
16. [openssh.spec](https://gitlab.com/redhat/centos-stream/rpms/openssh/-/blob/c9s/openssh.spec) in CentOS Stream 9
17. <https://discourse.ubuntu.com/t/sshd-now-uses-socket-based-activation-ubuntu-22-10-and-later/30189>, and seen on a booted 24.04
18. <https://packagehub.suse.com/packages/systemd/254_15-150600_4_8_1>
19. Seen on a booted Fedora 44 cloud image on 2026-12-30

Rocky 9 is built from the same sources as RHEL 9. CentOS Stream 9 is the public place to read them.

## Command output

Checked on 2026-12-26. Messages, spaces and exit codes in `game/shell-parser.js` were compared with real tools in these ways:

- **Run:** a booted Ubuntu 24.04 (`systemctl`, `timedatectl`, `journalctl`), the Ubuntu tools `usermod`, `useradd`, `gpasswd`, `passwd`, `adduser`, `dpkg`, `apt`, `ip`, `find`, `kill`, `renice`, `curl` and `sudo`, and Rocky 9's `dnf`, `rpm` and `passwd`.
- **Run on a booted Fedora 44 cloud image (2026-12-30):** `systemctl` with `enable`, `disable`, `stop`, `is-enabled` and unknown units, and `timedatectl`. The wording was the same as in Fedora 41. Fedora 45 gave the same text.
- **Read from the program file, not run:** `systemctl` and `timedatectl` for systemd 252 (AlmaLinux 9 and Debian 12) (and 256 for the Fedora 41 that the game had before), `zypper`, `ufw` and `dig`.
- **From a web page:** `timedatectl set-time` is refused while NTP is on ([Red Hat](https://access.redhat.com/node/2080363)).

The differences found are fixed, and `tests/shell-parser.test.mjs` holds the main ones.

Tables (`ps`, `df`, `ss`, `lsof`, `ip addr`, `chronyc tracking`, `firewall-cmd --list-all`, package lists) are **shortened on purpose**. They keep the columns a learner needs, so their layout is not the real one.

## Not settled

| Point | What was tried | What the game does |
| --- | --- | --- |
| Does Fedora **Server** install rsyslog? | Fedora's documentation pages refuse automatic reading, and no other page answers it | Names the blade "Fedora 44", not "Fedora Server 44". Source 8 covers Fedora in general, and `journalctl` works in both cases. |
| The exact text of `systemctl` on openSUSE 15.6 (systemd 254) | The openSUSE image has no `systemctl` | Uses the text of version 252 |
| `sshd_config` mode on Debian and openSUSE, and the exact mode of `sudo` on Debian and openSUSE | Not in the images | Uses the values in the table. No task depends on them. |
