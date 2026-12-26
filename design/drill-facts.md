# How the drills are checked

- **Shell.** `tests/sandbox.test.mjs` runs 276 command lines in `game/sandbox.js` and in the real bash, coreutils, grep, sed, find, tar and gzip. Output, exit status and the files left behind must be equal. Error messages are not compared word for word.
- **vi.** `tests/vi.test.mjs` types the same keys into `game/vi.js` and into vim and compares the saved files.
- **Admin commands** (`command` drills) cannot run in a browser. They are compared with the accepted forms in the data. A right command in a form that nobody listed is refused, so add the form when that happens.
- **Objectives.** Topics and weights follow LPI's published objectives for version 5.0. All questions and explanations are our own text. LPI's learning material is CC BY-NC-ND, so do not copy or adapt it.

## Facts looked up on 2026-12-26

| Fact | Source |
|---|---|
| crontab: a range of names such as `mon-fri` is not allowed by the Debian manual | [crontab(5)](https://manpages.debian.org/trixie/cron/crontab.5.en.html) |
| hosts.allow takes `192.168.1.0/24`, and access is granted when nothing matches | [hosts_access(5)](https://manpages.debian.org/trixie/libwrap0/hosts_access.5.en.html) |
| `tune2fs -c` is the limit of mounts, `-C` the current count, `-i` the time | [tune2fs(8)](https://www.man7.org/linux/man-pages/man8/tune2fs.8.html) |
| nmcli settings and properties may be shortened while they stay unique | [nm-settings-nmcli(5)](https://manpages.debian.org/testing/network-manager/nm-settings-nmcli.5.en.html) |

Options of `useradd`, `usermod`, `userdel`, `chage`, `mount`, `fuser`, `journalctl`, `systemctl`, `timedatectl`, `gpg`, `mkfs.ext4` and others were also compared with their own `--help` text on Ubuntu.

## Not confirmed

- The other facts come from general knowledge of LPIC-1 and were not looked up one by one. A person who knows the exam should read all drills once.
- `ss`, `ip`, `dig`, `lspci`, `hwclock`, `nmcli`, `rpm`, `lpr` and `ssh-keygen` were not installed where the drills were written, so their answers were not compared with a real program.
