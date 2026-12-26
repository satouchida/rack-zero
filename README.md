# Rack Zero: Night Shift

An interactive **LPIC-1 (Exams 101-500 & 102-500)** Linux systems administration simulation game built with [Game-Anything](https://github.com/HKUDS/Game-Anything) in **Native mode**.

Manage four live server blades (`gw-01`, `app-02`, `db-03`, `vault-04`) through a night shift using a real typed virtual Linux SSH terminal across **randomly assigned Linux distributions**, keeping **SLA Uptime** and **Security Integrity** above 0% until dawn.

## Key Features

- **Real Typed Virtual Linux SSH Terminal:** Practice real LPIC-1 commands (`cat /etc/os-release`, `systemctl mask`, `ps aux`, `kill -15`, `df -h`, `lsof +L1`, `usermod -aG`, `timedatectl set-ntp true`, `ip route replace`, `find / -perm -4000`, `man <cmd>`, `help`, `tutorial`, `learn`) with quotes, `sudo`, command lists (`&&`, `;`, `||`), redirections and simple pipes (`| grep`, `| wc -l`), with `Tab` autocomplete and `↑`/`↓` command history.
- **Commands are checked by what they do:** the usual correct ways to repair a fault are accepted, not one exact string, a command that would damage the host costs points and says why, and a real command the lab does not simulate says so without a penalty.
- **Randomized Multi-Distro Shells Per Session:** Every new shift randomly assigns LPIC-1 Linux distributions across the 4 blades:
  - **Ubuntu 24.04 LTS** & **Debian 12 Bookworm** (`apt`/`dpkg`, `sudo`; `/var/log/auth.log` on Ubuntu, `journalctl` on Debian 12)
  - **Rocky Linux 9** & **Fedora Server 41** (`dnf`/`rpm`, `wheel`, `/var/log/secure`)
  - **openSUSE Leap 15.6** (`zypper`/`rpm`, `wheel`, `/var/log/messages`)
  - Pin any deterministic run with `?seed=<N>`, switch stage tracks with `?exam=101`, `?exam=102`, or `?exam=full`, or launch directly into beginner Learning Mode with `?learn=1`.
- **Exam-Split Study Stages:**
  - **Stage 1: 101-500** (`K1`–`K4`: masking a systemd unit, multi-distro package repair, signals, disk space held by deleted open files)
  - **Stage 2: 102-500** (`K5`–`K8`: admin groups, NTP and TLS, IPv4 default gateway, SUID audit)
  - **Full Shift** (`K1`–`K8` across a 6-tick night shift)
- **Four Difficulty Levels** (Ready screen or `?level=1|2|3|4`): Level 1 shows fix buttons. Levels 2, 3 and 4 (Pro) remove them, and Learning Mode and the tutorial stop giving the fix command, so you have to type it yourself.
- **Beginner-Friendly Learning Mode:** Toggle on from the Ready screen (**Learning Mode: On/Off**), the desktop HUD (**Learn: On/Off**), the Pause menu, URL `?learn=1`, or by typing `learn`, `learn on`, or `learn off` in the shell. Includes:
  - **Live LPIC-1 Concept & Distro Cheat Strip:** Explains the active fault in plain English and shows the probed blade's exact tools (`pkg`, `admin`, `log`).
  - **1-Click `Inspect:` and `Fix:` Command Chips:** Prefill the terminal input with the safe 0-tick diagnostic or, at Level 1, the 1-tick distro-matching fix (or `ssh <host>` when switching blades) so beginners build typing muscle memory.
  - **Practice Safety Net:** Intercepts a first misconception shortcut or wrong-distro command with **0 SLA/SEC loss**, explains why it fails on that distro, and allows repeating the command if you want to test the real exam penalty.
  - **End-of-Shift Study Debrief:** Lists per-rule LPIC-1 takeaways and canonical commands for every incident encountered during the shift.
- **Interactive 4-Step Guided Tutorial & Quick Guide:** Launch from the Ready screen (**Tutorial**), the top HUD (**Tutorial**), or by typing `tutorial` in the shell. Features live auto-advancing steps, clickable `Try: <cmd>` command chips, misconception coaching, and a native modal Quick Guide & Distro Chart (dismissible with `Esc` or backdrop click, with a responsive stacked distro table on small screens). Press `/` anytime while playing to focus the SSH terminal.

## Run Locally

Serve the repository root with any static HTTP server and open `/game/index.html`:

```bash
python3 -m http.server 8123 --bind 127.0.0.1
```

Then visit `http://127.0.0.1:8123/game/index.html` in your browser (or append `?learn=1` to start in Learning Mode).

If you have `game-anything` installed:

```bash
npx ga serve .
```

## Tests

Node 22 or later, no dependencies:

```bash
node --test "tests/*.test.mjs"
```

## Project Layout

- `game/` — Playable HTML5 Canvas + SSH terminal simulation (`index.html`, `main.js`, `rules.js`, `shell-parser.js`, `audio.js`, `ga-kernel.js`, `style.css`, `i18n/en.json`)
- `tests/` — Command-checking tests (which commands fix, damage, or do nothing) and full-shift checks
- `agents/informed.mjs` — Deterministic reference agent policy for RL & verification suites
- `design/` — Domain knowledge map (`knowledge.json`), progression beats (`levels.json`), and public LPIC-1 / Linux man-page source excerpts (`sources/`)
- `docs/lpic1-game-design-plan.md` — Approved game design plan
- `ga.json`, `requirements.json`, `env-card.md` — Game-Anything manifest, frozen requirements (`R1`–`R16`), and RL environment card
- `qa/` — Verification report (`verification.json`), independent requirements review (`review.json`), blind playtest (`playtest-v2.json`), rule-source review (`source-review.json`), and delivery receipts (`sessions/flow-delivery-*.json`)
