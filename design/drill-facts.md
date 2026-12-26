# How the drills are checked

- **Shell.** `tests/sandbox.test.mjs` runs 276 command lines in `game/sandbox.js` and in the real bash, coreutils, grep, sed, find, tar and gzip. Output, exit status and the files left behind must be equal. Error messages are not compared word for word.
- **vi.** `tests/vi.test.mjs` types the same keys into `game/vi.js` and into vim and compares the saved files.
- **Admin commands** (`command` drills) cannot run in a browser. They are compared with the accepted forms in the data. A right command in a form that nobody listed is refused, so add the form when that happens.
- **Objectives.** Topics and weights follow LPI's published objectives for version 5.0. All questions and explanations are our own text. LPI's learning material is CC BY-NC-ND, so do not copy or adapt it.

## Facts checked on 2026-12-26

Claude read all 176 drills again and looked up the main fact of each topic in LPI's Learning Materials 5.0 (the two PDFs), then in manual pages where the PDFs say nothing. The lookup used keyword searches, so side remarks in the explanations were not all looked up one by one. The manual pages come from the Ubuntu 24.04 packages. No person who knows the exam has read the drills yet.

Corrected after the check:

| Drill | Was | Now | Source |
|---|---|---|---|
| 101.1/sysfs-udev | udev created `/dev/sdb` | udev reacts and manages names, links and permissions. The text also gives the exam's simpler view. | udev(7), LPI 101.1 |
| 101.3/runlevels | only 3 was named | runlevels 2 to 4 are all `multi-user.target` | runlevel(8), LPI 101.3 |
| 105.2/shebang | "the kernel ignores SUID on scripts" | the same, with a note that some learning material says otherwise | execve(2). LPI 105.2 says a script can use SUID. |
| 107.1/lock | an SSH key login still works | it may still work | passwd(1) |
| 107.2/cron-allow | only users in `cron.allow` | root and the users in `cron.allow` | crontab(1), LPI 107.2 |
| 108.4/lprm | accepted `-P office`, a printer that the task does not name | not accepted | the task itself |
| 109.3/traceroute | read as if traceroute always needs root | only some methods do | run as a normal user |

Other sources:

| Fact | Source |
|---|---|
| crontab: a range of names such as `mon-fri` is not allowed by the Debian manual | [crontab(5)](https://manpages.debian.org/trixie/cron/crontab.5.en.html) |
| hosts.allow takes `192.168.1.0/24`, and access is granted when nothing matches | [hosts_access(5)](https://manpages.debian.org/trixie/libwrap0/hosts_access.5.en.html) |
| `tune2fs -c` is the limit of mounts, `-C` the current count, `-i` the time | [tune2fs(8)](https://www.man7.org/linux/man-pages/man8/tune2fs.8.html) |
| nmcli settings may be shortened while they stay unique. `ipv4.address`, `ipv4.addr` and `ip4` were run with `nmcli --offline`. | [nm-settings-nmcli(5)](https://manpages.debian.org/testing/network-manager/nm-settings-nmcli.5.en.html) |
| GRUB 2 counts partitions from 1, GRUB Legacy from 0 | [GRUB manual](https://www.gnu.org/software/grub/manual/grub/html_node/Naming-convention) |
| SPICE carries sound and USB devices | [spice-space.org](https://www.spice-space.org/features.html) |
| Toggle keys make a sound for the locking keys | [GNOME wiki](https://wiki.gnome.org/Accessibility/IntroATs) |
| Fedora 28 dropped TCP wrappers, and OpenSSH dropped them in 2014 | [Fedora change page](https://fedoraproject.org/wiki/Changes/Deprecate_TCP_wrappers) |

The accepted forms of `ss`, `lsof`, `dig`, `ip`, `lspci`, `lpr`, `cancel`, `rpm`, `ssh`, `ssh-keygen`, `nice`, `renice`, `pkill`, `killall`, `ps`, `at`, `fuser`, `chage`, `passwd` and `getent` were given to the real programs on Ubuntu. Not every form was tried. Where a printer, a DNS server or a package was missing, only the syntax was tested.

## Not confirmed

- GRUB Legacy on Red Hat: that `menu.lst` is a link to `grub.conf`. The Red Hat page names `grub.conf` but not the link.
- GOK as an on-screen keyboard and Emacspeak as speech for Emacs. No page that was read describes them.
- That Btrfs differs from ext4 exactly as the drill says, that UEFI firmware normally cannot read XFS, and that port 9100 is for raw printer data. These are general knowledge.
- `dnf`, `yum`, `hwclock`, `timedatectl` and `nmcli device wifi connect` were compared with their manuals or the PDFs, but not run on a real system.
- How close the wording and the difficulty are to the real exam.
