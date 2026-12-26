# Distro facts behind the simulated blades

Checked on 2026-12-26. "Image" means the file or program inside the distribution's official container image on Docker Hub.

| Topic | Ubuntu 24.04 | Debian 12 | Rocky 9 | Fedora 41 | openSUSE Leap 15.6 |
| --- | --- | --- | --- | --- | --- |
| Group with sudo rights | `sudo` [1] | `sudo` [2] | `wheel` [3] | `wheel` [4] | none until an admin turns on the `wheel` rule [5] |
| Password sudo asks for | the user's | the user's | the user's [3] | the user's | root's [5] |
| `useradd` without `-m` | no home directory | no home directory | creates it | creates it | creates it |
| Home directory mode from `useradd` | 0750 | 0755 | 0700 | 0700 | 0700 |
| Default shell from `useradd` | `/bin/sh` | `/bin/sh` | `/bin/bash` | `/bin/bash` | `/bin/bash` |
| `passwd -S`, set / locked | `P` / `L` | `P` / `L` | `PS` / `LK` | `P` / `L` | `P` / `L` |
| `/etc/shadow` mode | 0640 | 0640 | 0000 | 0000 | 0640 |
| Cron unit | `cron` | `cron` | `crond` | `crond` | `cron` [6] |
| Syslog files by default | yes | no [7] | yes | no [8] | yes [9] |
| `ufw` | present, off [10] | not installed [11] | no | no | no |

Rows without a number come from the images (`/etc/login.defs`, `/etc/default/useradd`, file modes, strings in `passwd`), except where listed below.

## Where the rack differs from a fresh install

- **openSUSE:** the rack comments out `Defaults targetpw` and `ALL ALL=(ALL) ALL` and turns on `%wheel`, following SUSE's guide [5]. The hints, the Quick Guide and `/etc/sudoers` in the game say so.
- **Debian 12:** `ufw` is installed, although a fresh system has none.

## Sources

1. <https://ubuntu.com/server/docs/how-to/security/user-management/>
2. `/etc/sudoers` from Debian's sudo package, read in the `istio/app_sidecar_base_debian_12` image
3. <https://docs.redhat.com/en/documentation/Red_Hat_Enterprise_Linux/9/html/configuring_basic_system_settings/managing-sudo-access_configuring-basic-system-settings>
4. `/etc/sudoers` in the `fedora:41` image
5. <https://www.suse.com/support/kb/doc/?id=000016906> and <https://doc.opensuse.org/documentation/leap/security/html/book-security/sec-sec-user-management.html>
6. <https://build.opensuse.org/projects/openSUSE:Leap:15.2/packages/cronie/files/cronie.spec?expand=1>
7. <https://www.debian.org/releases/bookworm/i386/release-notes/ch-information.en.html>
8. <https://fedoraproject.org/wiki/Changes/NoDefaultSyslog>
9. <https://doc.opensuse.org/documentation/leap/tuning/html/book-tuning/cha-tuning-syslog.html>
10. <https://documentation.ubuntu.com/security/security-features/network/firewall/>
11. <https://linuxcapable.com/how-to-install-ufw-on-debian-linux/> (third party)

## Not confirmed

- Whether the Fedora **Server** edition adds rsyslog back. Source 8 covers Fedora in general and dates from Fedora 20.
- Which log file holds sudo and SSH messages on openSUSE Leap. Source 9 calls `/var/log/messages` the default place for system messages but does not name them.
- Syslog files on Ubuntu Server and Rocky, and the SUID mode of `sudo` on Rocky (taken from Fedora), are from general knowledge, not from a source above.
