# LPI LPIC-1 Objectives v5.0 (Exams 101-500 & 102-500) — Reference Snapshot

## Section 101.2-101.3: systemd Units, Boot & Mount Dependencies
- systemctl mask <unit> creates a symlink to /dev/null in /etc/systemd/system, completely preventing manual, dependency, or socket activation of the unit.
- systemctl disable <unit> only removes [Install] target symlinks; socket activation or Requires=/Wants= dependencies from other units can still start a disabled unit.
- In /etc/fstab, non-critical local or remote filesystems should include the nofail mount option (or systemd Wants= rather than hard Requires=) so an offline volume does not stall system boot, and mount -a verifies fstab entries.

## Section 102.4-102.5: Debian & RPM/SUSE Package Management
- Debian and Ubuntu use dpkg and apt/apt-cache: dpkg -S <file> finds the owning package, dpkg -V or debsums checks altered package files, and apt install --reinstall <pkg> restores missing binaries.
- RHEL/Rocky Linux and Fedora use rpm and dnf/yum: rpm -qf <file> identifies the owning package, rpm -V <pkg> verifies file checksums/modes, and dnf reinstall <pkg> restores corrupted files.
- openSUSE/SLES uses rpm and zypper: rpm -qf / rpm -V inspects packaged files and zypper install --force <pkg> (zypper in -f) repairs damaged packages.
- Using a foreign package manager (such as apt on Rocky/Fedora/openSUSE or dnf on Debian/Ubuntu) fails with command-not-found or unsupported database errors.

## Section 103.4-103.5: Streams, Redirection & Process Signals
- Bash processes redirections strictly left to right: cmd >app.log 2>&1 points stdout (FD 1) to app.log and duplicates FD 1 onto stderr (FD 2), capturing both streams in app.log. Writing cmd 2>&1 >app.log leaves stderr pointing to the original terminal/TTY.
- Output redirection > in sudo echo text > /etc/conf runs in the unprivileged parent shell before sudo executes, failing with EACCES; use printf ... | sudo tee /etc/conf so the privileged tee process opens the target file.
- SIGHUP (1) asks daemons to reload configuration without dropping sockets; SIGTERM (15) requests orderly shutdown and buffer/WAL flush; SIGKILL (9) terminates immediately without cleanup and risks lock/WAL corruption.
- Zombie processes (STAT Z) have already exited and cannot be killed by SIGKILL; the parent process (PPID) must reap them via wait() or reload/restart.

## Section 104.1-104.5: Filesystems, Inodes, Open FDs & POSIX Permissions
- Filesystems can exhaust either block space (df -h) or inode entries (df -i); creating many tiny files hits 100% IUse% (ENOSPC) even while block space remains free.
- Unlinking (rm) a log file held open by a running daemon (visible in lsof +L1) removes the directory entry while keeping disk blocks allocated until the descriptor closes; truncating the active log (: > file or truncate -s 0 file) or signaling the daemon to reopen logs (SIGHUP) reclaims space immediately.
- Directory execute (x) grants traversal; SGID (2770) on shared team directories ensures new files inherit the directory group without world bits; sticky bit (1777) on /tmp spools prevents non-owners from deleting others' files; private keys/configs require 0600 or 0700.
- Applying chmod 0777 grants read/write/execute to everyone, breaking security boundaries and causing strict daemons like sshd to reject the files.

## Section 105.1 & 107.1-107.2: Shells, User Accounts, Groups & Cron
- usermod -aG <group> <user> appends supplementary groups safely, whereas usermod -G <group> <user> without -a replaces all supplementary groups and locks out existing memberships.
- Debian and Ubuntu grant administrative sudo privileges via the sudo group, whereas RHEL/Rocky and Fedora use the wheel group. openSUSE also has a wheel group, but its %wheel sudoers rule is commented out by default.
- System-wide drop-in schedules in /etc/cron.d/* require six fields before the command (minute hour dom month dow USER command), unlike per-user crontabs (five time fields); omitting USER prevents execution.

## Section 108.1-108.2: System Logging & NTP Time Synchronization
- Debian and Ubuntu record authentication and syslog messages in /var/log/auth.log and /var/log/syslog, whereas RHEL/Rocky and Fedora write to /var/log/secure and /var/log/messages. Debian 12 no longer installs rsyslog by default, so these files are absent there; systemd hosts also expose structured logs via journalctl -u <unit> -p err.
- Accurate time via systemd-timesyncd or chrony (timedatectl set-ntp true / chronyc makestep) is required for TLS certificate validity and cluster token signatures; disabling TLS validation is insecure.

## Section 109.1-109.4: IPv4 CIDR Subnetting, Routing & Name Resolution
- Every host's default gateway must reside inside the interface's local IPv4 CIDR subnet (for example, 10.20.4.0/26 has network .0, usable hosts .1-.62, and broadcast .63; .65 is outside the subnet and unreachable on L2).
- /etc/nsswitch.conf controls name resolution order (e.g., hosts: files dns); getent hosts <name> follows NSS including /etc/hosts, whereas dig queries DNS directly and misses stale local /etc/hosts overrides.

## Section 110.1-110.3: Host Security, Socket Auditing & Firewalls
- ss -tulnp reveals socket bind addresses and owning PIDs: binding to 127.0.0.1 accepts local loopback checks while dropping remote cluster peers; cluster listeners must bind to the host NIC IP or 0.0.0.0 behind an explicit firewall allow rule.
- Debian/Ubuntu commonly manage host firewall rules via ufw (ufw allow <port>/tcp) while RHEL/Rocky, Fedora, and openSUSE use firewalld (firewall-cmd --add-port=<port>/tcp --permanent && firewall-cmd --reload).
- Audit unauthorized SUID binaries with find / -perm -4000 and strip unexpected setuid root bits with chmod u-s <path>.
