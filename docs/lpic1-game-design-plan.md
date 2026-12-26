# Game Design Plan: *Rack Zero: Night Shift* (`rack-zero`)

> [!IMPORTANT]
> **Status: Proposed Design Plan — Interactive Terminal, Per-Session Random Distros & Exam 101-500 / 102-500 Split**
> Only the Game-Anything workspace in `/home/antigravity` has been initialized so far. No game directory (`rack-zero/`) or implementation files will be created until you approve this updated plan.

---

## 1. Concept & Native-Mode Overview

**Rack Zero: Night Shift** is an interactive multi-distro Linux operations crisis simulation built in **Game-Anything Native mode** (initialized via `npx --no-install ga start rack-zero "<request>" --mode native` following [SKILL.md](file:///home/antigravity/node_modules/game-anything/modes/native/SKILL.md) and [workflow.md](file:///home/antigravity/node_modules/game-anything/modes/native/workflow.md)).

- **Authentic Typed Terminal + Live Rack Canvas:** You connect over SSH into a 4-blade production rack (`gw-01`, `app-02`, `db-03`, `vault-04`) and type real LPIC-1 commands, flags, pipes, and redirections into a virtual Bash shell while watching server hardware telemetry, packet flows, and daemon LEDs respond live on the 2D canvas stage.
- **Native Verification Compatibility:**
  - Sets `"notext": { "textDriven": true }` in [`ga.json`](file:///home/antigravity/node_modules/game-anything/harness/core/schemas/ga.schema.json#L74-L78) so Game-Anything recognizes typing and reading terminal output as core gameplay.
  - Declares `inputWitness` v2 `kind: "submit"` cases ([`live-input.mjs`](file:///home/antigravity/node_modules/game-anything/harness/cli/lib/live-input.mjs#L95-L104)) so Playwright replays actual character-by-character terminal commands and `Enter` submissions into [`window.__GA__`](file:///home/antigravity/node_modules/game-anything/harness/core/schemas/game-api.md#L1-L26).
- **Rules in Simulation (Never a Quiz):** Tempting novice shortcuts (`kill -9` on a stateful database, `chmod 0777`, `systemctl disable` on a socket-activated conflict, `apt` on Rocky Linux, or `usermod -G` without `-a`) produce authentic distro stderr or operational cascades rather than passive quiz feedback.

---

## 2. Per-Session Randomized Multi-Distro Rack (All 3 LPIC-1 v5.0 Families)

Whenever a **new game session starts** (rolling a fresh random session seed on Start / New Shift when `?seed=` is not pinned, and deterministically derived from `reset(seed)` via `Mulberry32(seed)` so Game-Anything replays and RL agents stay 100% reproducible), each of the 4 rack blades (`gw-01`, `app-02`, `db-03`, `vault-04`) is **randomly assigned a Linux distribution** from the 5-distro LPIC-1 v5.0 pool. Every session guarantees a live mix across **`DEB` (`apt`/`dpkg`)**, **Red Hat `RPM` (`dnf`/`yum`/`rpm`)**, and **SUSE `RPM` (`zypper`/`rpm`)** hosts.

- **Role-Neutral Hostnames & Live Distro Discovery:** Blades use role-based hostnames (`gw-01`, `app-02`, `db-03`, `vault-04`) so players cannot memorize *"db-03 is always Rocky."* Running 0-tick discovery commands (`cat /etc/os-release`, `hostnamectl`, `lsb_release -a`, `uname -r`) reveals that session's rolled OS and pins the discovered distro badge onto that blade on the 2D rack canvas!
- **Distro-Authentic Behaviour:** Running `apt` on a Rocky/Fedora/openSUSE blade or checking `/var/log/auth.log` on an RHEL-family blade returns realistic distro-accurate `stderr` (`apt: command not found` / `No such file or directory`).

### Distro Pool & Ecosystem Behavior Table

| Distribution & Family | `/etc/os-release` (`ID` / `ID_LIKE`) | Virtual Shell Prompt | Package Manager & Verification | Admin Group, Logs, Bootloader & Network Tooling |
| :--- | :--- | :--- | :--- | :--- |
| **Ubuntu 24.04 LTS** (`DEB`) | `ID=ubuntu`<br>`ID_LIKE=debian` | `root@<host>:~# ` | `apt`, `apt-cache`, `dpkg -S`, `dpkg -L` | `sudo` group · `/var/log/syslog`, `/var/log/auth.log` · `update-grub` · `ufw`, `ip`, Netplan |
| **Debian 12 Bookworm** (`DEB`) | `ID=debian` | `root@<host>:~# ` | `apt-get`, `dpkg -S`, `dpkg-reconfigure` | `sudo` group · `/var/log/syslog`, `/var/log/auth.log` · `update-grub` · `ufw`, `/etc/network/interfaces` |
| **Rocky Linux 9** (`RPM` / RHEL) | `ID="rocky"`<br>`ID_LIKE="rhel centos fedora"` | `[root@<host> ~]# ` | `dnf`, `yum`, `rpm -qf`, `rpm -V` | `wheel` group · `/var/log/messages`, `/var/log/secure` · `grub2-mkconfig -o /boot/grub2/grub.cfg` · `firewall-cmd`, `nmcli` |
| **Fedora Server 41** (`RPM` / RHEL) | `ID=fedora` | `[root@<host> ~]# ` | `dnf`, `rpm -qf`, `rpm -V`, `rpm -qa` | `wheel` group · `journalctl`, `/var/log/secure` · `grub2-mkconfig -o /boot/grub2/grub.cfg` · `firewall-cmd`, `nmcli` |
| **openSUSE Leap 15.6** (`RPM` / SUSE) | `ID="opensuse-leap"`<br>`ID_LIKE="suse opensuse"` | `<host>:~ # ` | `zypper` (`se`, `in`, `lr`), `rpm -qa` | `wheel` group · `journalctl`, `/etc/zypp/repos.d/` · `grub2-mkconfig -o /boot/grub2/grub.cfg` · `firewall-cmd`, `wicked`/`nmcli` |

---

## 3. Exam-Split Stage Architecture (`101-500` vs. `102-500` + Full Shift)

You can pick your study track directly on the Ready screen (or via `?exam=101`, `?exam=102`, or `?exam=full`):

| Stage / Mode | LPIC-1 Scope | Focus & Gameplay Loop | Debrief & Beat Mapping (`design/levels.json`) |
| :--- | :--- | :--- | :--- |
| **Stage 1: Exam `101-500` Focus** | **Topics 101–104**<br>(`K1`–`K4`) | **10-Tick Architecture, Packages, GNU & Storage Shift:** Boot/GRUB/`systemd` masking & `fstab` mounts (`101`), cross-distro `apt`/`dpkg` vs `dnf`/`rpm` vs `zypper` (`102`), signals (`SIGHUP`/`SIGTERM`/zombies) & redirection (`>log 2>&1`, `sudo tee`) (`103`), and `df -i` inodes, `lsof +L1` open FDs & POSIX/SGID/Sticky permissions (`104`). | Post-shift review tags every command and root cause by official **101-500** objective code (`101.3`, `102.5`, `103.5`, `104.2`). |
| **Stage 2: Exam `102-500` Focus** | **Topics 105–110**<br>(`K5`–`K8`) | **10-Tick Shells, Admin, Net & Security Shift:** Shell profiles & env inheritance (`105`), `usermod -aG sudo` vs `wheel` & 6-field `/etc/cron.d/` jobs (`107`), `auth.log` vs `secure`, `journalctl -p err` & NTP clock sync (`108`), IPv4 CIDR gateway math (`ip route`) & `/etc/nsswitch.conf` (`getent` vs `dig`) (`109`), and `ss -tulnp`, `ufw`/`firewall-cmd` & rogue SUID audits (`110`). | Post-shift review tags every command and root cause by official **102-500** objective code (`107.2`, `108.2`, `109.3`, `110.1`). |
| **Stage 3: Full Certification Shift** *(Default)* | **Topics 101–110**<br>(`K1`–`K8`) | **12-Tick Escalating Campaign (`exam-101` → `exam-102` → `final-audit`):** Transitions cleanly across three beats (`window.__GA__.phase()`) culminating in a cross-distro incident spanning `gw-01`, `app-02`, `db-03`, and `vault-04` across the session's randomized distros. | Default target for automated `ga verify` runs so `coverage`, `dominance`, `groundTruth`, and RL `mastery` validate all eight rules together. |

### Win & Loss Stakes

- **SLA Uptime (`0–100%`):** Drains when broken units, `ENOSPC` inode saturation, dropped routes, or `SIGKILL` WAL corruption block cluster traffic. Hitting `0%` ends the run (`data-ga-cause="sla-breach"`).
- **Security Integrity (`0–100%`):** Drains from `0777` permissions, unmasked rogue services, leaked `stderr` tokens, world-exposed sockets, broken `usermod -G` wipes, or rogue SUID binaries. Hitting `0%` ends the run (`data-ga-cause="security-compromise"`).
- **Win Target:** Survive all ticks (`10` in single-exam stages, `12` in Full Shift) with **SLA > 0%**, **Security > 0%**, and active faults resolved.

---

## 4. Interactive Terminal UX, Command Parser & Controls

- **True Command Entry + Free Diagnostics:**
  - Type real commands directly into the SSH prompt and press `Enter` (`ssh db-03` or clicking a rack blade switches hosts cleanly).
  - **0-Tick Read-Only Diagnostics & Distro Discovery:** Inspecting state costs **0 ticks**, encouraging systematic troubleshooting (`cat /etc/os-release`, `hostnamectl`, `lsb_release -a`, `uname -r`, `ps aux`, `df -h`, `df -i`, `lsof +L1`, `ls -la`, `systemctl status`, `journalctl`, `ip addr`, `ip route`, `ss -tulnp`, `getent`, `man <cmd>`, `<cmd> --help`). Running `cat /etc/os-release`, `hostnamectl`, or `lsb_release -a` unlocks that blade's rolled distro badge on the canvas HUD so you learn to verify the OS before running package, log, group, or bootloader fixes.
  - **1-Tick State-Changing Remediations:** Commands that modify kernel/system state advance the shift clock by 1 tick (`kill`, `systemctl mask/restart`, `truncate`/`: >`, `chmod`, `apt`/`dnf`/`zypper`, `usermod`, `ip route replace`, `ufw`/`firewall-cmd`, etc.).
- **Shell Ergonomics:**
  - **`Tab` Auto-Completion:** Completes command names, filesystem paths (`/etc/os-release`, `/etc/fstab`, `/var/log/secure`, `/etc/nsswitch.conf`), unit names, and live PIDs.
  - **`↑` / `↓` Command History:** Cycles previous typed commands cleanly per session.
  - **Equivalent Syntax Parsing (`game/sim/shell-parser.mjs`):** Accepts real Linux aliases and flag styles (e.g., `kill -HUP 1842`, `kill -1 1842`, `kill -s SIGHUP 1842`; `chmod 2770` or `chmod g+s,o=`; `truncate -s 0` or `: >`).
  - **Explicit Idle Action (`wait` / `sleep 1` / `Monitor 1 Tick`):** Advances 1 tick cleanly (`idle: true`, `input: { kind: "key", key: "Space" }` when terminal input is not focused, or `wait` + `Enter` inside the shell) so buffered drains or cron timers finish.
  - **Mobile / Touch Accessibility (`phone` profile):** Collapsible quick-token dock (`ssh`, `Tab`, `|`, `>`, `-`, common distro commands) with $\ge 44 \times 44\text{ CSS px}$ targets and $\ge 8\text{ px}$ gaps alongside the terminal input.

> [!TIP]
> **Anti-Dominance Guarantee:** Spamming a single command family (such as `kill -9`, `systemctl restart`, or `chmod`) cannot win $\ge 50\%$ of runs because faults span 8 orthogonal subsystems across randomized distro families and mismatched/destructive flags actively damage SLA or Security.

---

## 5. LPIC-1 Domain Rule Table (`design/knowledge.json` — `K1` to `K8`)

All eight rules follow **LPI LPIC-1 Exam 101-500 & 102-500 Objectives (v5.0)**, **POSIX.1-2024**, and **Linux `man-pages`**, tagged with `K:follow` / `K:violate` for `groundTruth` ablation tests.

### Exam `101-500` Rules (`K1`–`K4`)

| Rule ID | Topic & Sources | Core Simulation Law (`K:follow`) | Misconception (`K:violate`) & Cost |
| :--- | :--- | :--- | :--- |
| **`K1`** | **101.2–101.3 `systemd` Units & Mounts**<br>(`systemd.unit(5)`, `fstab(5)`) | Use `systemctl mask <unit>` (`/dev/null`) to prevent socket/dependency respawns, and mark non-critical mounts `nofail` before `mount -a`. | `systemctl disable` only removes `[Install]` symlinks—dependency/socket triggers respawn the conflict on the next tick. |
| **`K2`** | **102.4–102.5 Multi-Distro Packages**<br>(`dpkg(1)`, `rpm(8)`, `dnf(8)`, `zypper(8)`) | Identify the blade's session-assigned OS first, then match its native package tool (`dpkg -S`/`apt` on Ubuntu/Debian; `rpm -qf`/`rpm -V`/`dnf` on Rocky/Fedora; `zypper` on openSUSE) to verify and repair broken files. | Running `apt` on Rocky/Fedora/openSUSE or manually deleting packaged binaries fails or breaks dependency state and leaves corrupted packages unverified. |
| **`K3`** | **103.4–103.5 Signals & Redirection**<br>(`signal(7)`, `bash(1)`, `tee(1)`) | Send `SIGHUP (1)` to reload or `SIGTERM (15)` to flush dirty DB WALs; reap `Z` zombies via `PPID`. Chain `>log 2>&1` and `\| sudo tee /etc/...`. | `SIGKILL (9)` corrupts dirty WAL locks; `2>&1 >log` leaks `stderr` secrets; `sudo echo > /etc/...` fails `EACCES` before `sudo` executes. |
| **`K4`** | **104.1–104.5 Inodes, Open FDs & POSIX Modes**<br>(`df(1)`, `lsof(8)`, `chmod(2)`) | Check `df -i` for inode exhaustion and `lsof +L1` to truncate open unlinked logs (`: >` / `truncate -s 0`). Apply `2770` (SGID), `1777` (Sticky), or `0600` (SSH keys). | Deleting files with `rm` while a daemon holds the FD leaves disk blocks pinned at 100%; `chmod 0777` drops Security and breaks strict daemons. |

### Exam `102-500` Rules (`K5`–`K8`)

| Rule ID | Topic & Sources | Core Simulation Law (`K:follow`) | Misconception (`K:violate`) & Cost |
| :--- | :--- | :--- | :--- |
| **`K5`** | **105.1 & 107.1–107.2 Shells, Users & Cron**<br>(`usermod(8)`, `crontab(5)`) | Always append groups with `usermod -aG` using the blade's assigned distro admin group (`sudo` on Debian/Ubuntu, `wheel` on Rocky/Fedora/openSUSE), and keep the 6th `USER` field in `/etc/cron.d/`. | Running `usermod -G` without `-a` strips existing groups (locking out services), using the wrong admin group fails, and omitting the `USER` column in `/etc/cron.d/` breaks scheduled jobs. |
| **`K6`** | **108.1–108.2 Distro Logs & NTP Sync**<br>(`journalctl(1)`, `timedatectl(1)`) | Inspect distro-correct logs (`/var/log/auth.log` & `syslog` on Debian/Ubuntu vs `/var/log/secure` & `messages` on Rocky/Fedora + `journalctl -p err`) and restore NTP sync (`timedatectl set-ntp true`). | Checking `/var/log/auth.log` on Rocky returns `ENOENT`, and ignoring clock drift causes TLS certificates and auth tokens to fail verification. |
| **`K7`** | **109.1–109.4 CIDR Routing & NSS/DNS**<br>(`ip-route(8)`, `nsswitch.conf(5)`) | Calculate valid IPv4 CIDR host ranges (e.g., `10.20.4.0/26` spans `.1–.62`) for `ip route replace default via ...`, and verify resolution order with `getent hosts` alongside `dig`. | Setting an out-of-subnet gateway (`.65`) drops L2 routing, and relying solely on `dig` misses stale `/etc/hosts` entries enforced by `nsswitch.conf`. |
| **`K8`** | **110.1–110.3 Socket Scope, Firewalls & SUID**<br>(`ss(8)`, `ufw(8)`, `firewall-cmd(1)`) | Inspect `ss -tulnp` to move `127.0.0.1` binds onto the cluster NIC with distro-matching least-privilege firewall rules (`ufw` vs `firewall-cmd`), and strip unauthorized SUID bits (`find / -perm -4000`, `chmod u-s`). | Leaving services on `127.0.0.1` passes local checks while failing cluster peers; opening broad ports or leaving rogue SUID root binaries drains Security. |

---

## 6. Architecture, Visual/Audio Stage & Native Verification

```mermaid
flowchart LR
  Terminal["Live SSH Terminal UI (Tab, History, Hints)"] --> Parser["game/sim/shell-parser.mjs (Flags, Pipes, Distro Checks)"]
  Parser --> Kernel["game/sim/kernel.mjs (Deterministic PRNG + 101/102 Rules)"]
  Canvas["2D Rack Canvas + Procedural Web Audio"] --> Browser["game/index.html + window.__GA__"]
  Kernel --> Browser
  Kernel --> EnvRunner["env/runner.mjs (Headless Node Env API)"]
  EnvRunner --> Agents["agents/informed.mjs vs. random / RL (ga-env)"]
  Browser --> Verify["ga verify (Six Checks + submit Witness + groundTruth + mastery)"]
  EnvRunner --> Verify
```

- **Visual Stage & Audio (`world`, `life`, `audio`):**
  - Renders 4 server blades (`gw-01`, `app-02`, `db-03`, `vault-04`) with **dynamic session-assigned distro badges** (starting as `[OS: UNPROBED]` or revealing the rolled distro badge once inspected via `cat /etc/os-release` / `hostnamectl`), live cooling fans, fiber-optic packet traces (`gw-01` → `app-02` → `db-03` → `vault-04`), thermal alerts, and clear Dawn Win vs. Breaker-Trip Loss states.
  - Procedural **Web Audio API** synthesizer (server fan drone, tactile key/relay clicks, alert chimes, harmonic fix/win/loss cues) plus a documented Mute/Quiet route in `qa/audio-route.json`.
- **Shared RL Environment & Splits:**
  - `env/runner.mjs` shares `game/sim/kernel.mjs` identically—agents receive only public blade telemetry (and never hidden ground-truth labels) across `train`, `validation`, `heldout`, `unseen`, and `showcase` splits ([RL_STANDARD.md](file:///home/antigravity/node_modules/game-anything/harness/agent-api/docs/RL_STANDARD.md)).
- **Native Build & Verification Roadmap (Upon Approval):**
  1. `npx --no-install ga start rack-zero "<request>" --mode native`
  2. Implement `game/sim/kernel.mjs`, `game/sim/shell-parser.mjs`, `design/knowledge.json`, `design/levels.json`, `requirements.json`, `ga.json`, Canvas + Terminal UI (`window.__GA__`), Web Audio synth, and `env/runner.mjs` + `agents/informed.mjs`.
  3. Run `ga serve`, `ga shots --opening`, `ga record --losing`, `ga verify --only launch,render,input`, `ga verify --only audio,perf`, and `ga verify --only env --details`.
  4. Complete manual review/blind sessions (`ga session review`, `ga session blind`), full `ga verify rack-zero`, `ga next rack-zero`, and launch a playable preview server.

> [!NOTE]
> **Ready to Build?** If this per-session randomized multi-distro terminal + `101-500` / `102-500` stage split matches what you want, let me know and I will begin initializing and building **Rack Zero: Night Shift** in Native mode!
