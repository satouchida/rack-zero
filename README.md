# Rack Zero: Night Shift

An interactive **LPIC-1 (Exams 101-500 & 102-500)** Linux systems administration simulation game built with [Game-Anything](https://github.com/HKUDS/Game-Anything) in **Native mode**.

Manage four live server blades (`gw-01`, `app-02`, `db-03`, `vault-04`) through a night shift using a real typed virtual Linux SSH terminal across **randomly assigned Linux distributions**, keeping **SLA Uptime** and **Security Integrity** above 0% until dawn.

## Key Features

- **Real Typed Virtual Linux SSH Terminal:** Practice real LPIC-1 commands (`cat /etc/os-release`, `systemctl mask`, `ps aux`, `kill -15`, `df -h`, `lsof +L1`, `usermod -aG`, `timedatectl set-ntp true`, `ip route replace`, `find / -perm -4000`, `man <cmd>`, `help`, `tutorial`, `learn`) with quotes, `sudo`, variables, `$(...)`, loops, command lists (`&&`, `;`, `||`), redirections and pipes, with `Tab` autocomplete and `↑`/`↓` command history.
- **Basic commands work together:** `cd`, `ls`, `cp`, `mv`, `mkdir`, `rm`, `touch`, `sed -i`, `awk '{print $2}'`, `sort`, `cut`, `tar` and more act on the same files as the admin commands, and files you make stay on that blade for the shift.
- **It is a simulation, not a virtual machine:** there is no kernel and there are no real programs. It has a chosen set of commands with their common options, one login (root), no editor, no here-documents, no man pages beyond short ones, and shortened tables.
- **Simulated hosts:** each blade has its own files, modes, users, services, processes, packages, clock and routes. Commands read and change that state, and a fault is fixed when the host is healthy again, in one step or several. A command that would damage the host costs points and says why, and a real command the lab does not simulate says so without a penalty.
- **Varied faults:** each fault code has three or four incidents with different causes, and names, PIDs, addresses and time zones change every shift. The ticket gives only the symptom.
- **Randomized Multi-Distro Shells Per Session:** Every new shift randomly assigns LPIC-1 Linux distributions across the 4 blades:
  - **Ubuntu 24.04 LTS** & **Debian 12 Bookworm** (`apt`/`dpkg`, `sudo`; `/var/log/auth.log` on Ubuntu, `journalctl` on Debian 12)
  - **Rocky Linux 9** & **Fedora 44** (`dnf`/`rpm`, `wheel`; `/var/log/secure` on Rocky, `journalctl` on Fedora)
  - **openSUSE Leap 15.6** (`zypper`/`rpm`, `wheel`, `/var/log/messages`)
  - What each distro does by default, with sources and the points still unconfirmed, is in `design/distro-facts.md`. The rack's openSUSE blades turn on the `wheel` rule for sudo, which a fresh openSUSE leaves off.
  - Pin any deterministic run with `?seed=<N>`, switch stage tracks with `?exam=101`, `?exam=102`, or `?exam=full`, or launch directly into a shift with beginner tips with `?learn=1`.
- **Exam-Split Study Stages:**
  - **Stage 1: 101-500** (`K1`–`K4`: services and what starts them, multi-distro packages, signals and priorities, full disks and inodes)
  - **Stage 2: 102-500** (`K5`–`K8`: accounts and groups, clock and time zone, IPv4 routing, host security audit)
  - **Full Shift** (`K1`–`K8` all eight, in up to 11 ticks)
  - The rack is **certified** only when every ticket is fixed. Reaching the end with open tickets counts as survived, not certified.
- **Four Difficulty Levels** (Ready screen or `?level=1|2|3|4`): Level 1 shows fix buttons. Levels 2, 3 and 4 (Pro) remove them, so you have to type the fix yourself.
- **No Clock** (Ready screen or `?clock=off`): plays any track, level or review without time counting. Nothing runs out, open tickets cost nothing, and new tickets come only when the open ones are fixed. Harmful commands still cost SLA and Security. The choice is remembered on the device. The mock exam keeps its own 90 minutes.
- **Hint ladder:** type `hint` or click **Hint** for the idea, then the tool, then the syntax with blanks. Only Level 1 ends with the full command. Hints cost nothing, and the debrief counts tickets fixed without them.
- **Learning Mode** (`game/learn.html`, also from the start screen): the official LPI Learning Materials for both exams, 58 lessons on all 42 objectives, complete and in their original words.
  - The boxes under the exercises can be written in and keep what you type. The answers stay closed until you open them.
  - Each lesson opens where you stopped, can be marked as read, and leads to our drills and exam questions on its objective.
  - The materials have **their own licence**, see [Licences](#licences).
- **Drills for every objective:** **Drills** on the start screen opens 176 short tasks for all 42 LPIC-1 objectives, ten at a time. They are separate from the shifts.
  - Shell tasks run in a small simulated shell, and `vi` tasks in a small simulated `vi`. Any route that gives the right result counts.
  - Regular expressions are tested on lines they must and must not find. Admin commands are typed, and facts such as printing or X11 are short questions.
  - Each drill has two hints, an answer and a short lesson. Common mistakes get their own explanation. Drills use the same reviews and objective map as the shifts.
- **Exam Mode** (`game/exam.html`, also from the start screen): a page of its own for multiple-choice and typed questions, made for phones first. It has no shift, rack or terminal.
  - **Mock Exam:** 60 questions in 90 minutes, one for each weight point of the chosen exam, with flags and an overview. Answers are shown only at the end. **Short Exam** is a third of that. An open exam can be continued after the page was closed, but its clock keeps running.
  - **Practise** asks about one objective with the answer after each question. **Review Missed** brings questions back that went wrong.
  - The 379 questions are our own. The result is an estimate, because LPI does not publish how right answers become points. Details, sources and limits are in `design/exam-mode.md`.
- **Progress that sticks:** the browser keeps, for each fault and LPIC-1 objective, the attempts, fixes on your own, hints and last date. A fault you missed or needed help with comes back first the next day. One you fix on your own comes back after 1, 3, 7 and then 21 days. Level 1 shows the fix on a button, so its fixes count as practice with help.
  - **Review Due** (Ready screen) plays only what is due, up to six faults. **Retry Missed** (debrief) plays only what you missed in that shift.
  - **My Progress** shows your weakest objectives and a map of all 42 objectives with LPI's weights.
  - **Export File** and **Import File** move progress between browsers. Importing joins the two without counting anything twice. Nothing is sent to a server.
  - A pinned `?seed=<N>` shift is recorded but not reordered, so the link stays the same for everyone.
- **Shift Tips for beginners:** Toggle on from the Ready screen (**Shift Tips: On/Off**), the desktop HUD (**Tips: On/Off**), the Pause menu, URL `?learn=1`, or by typing `learn`, `learn on`, or `learn off` in the shell. Includes:
  - **Live LPIC-1 Concept & Distro Cheat Strip:** Shows the hints you have opened and the probed blade's exact tools (`pkg`, `admin`, `log`).
  - **Practice Safety Net:** Intercepts a first misconception shortcut or wrong-distro command with **0 SLA/SEC loss**, explains why it fails on that distro, and allows repeating the command if you want to test the real exam penalty.
  - **End-of-Shift Study Debrief:** Lists every ticket of the shift with its LPIC-1 objective, what you typed that did not work and why, the reason the fix works, a command that fixes it and the next review day (shown with Shift Tips on or off).
- **Interactive 4-Step Guided Tutorial & Quick Guide:** Launch from the Ready screen (**Tutorial**), the top HUD (**Tutorial**), or by typing `tutorial` in the shell. Features live auto-advancing steps, clickable `Try: <cmd>` command chips, misconception coaching, and a native modal Quick Guide & Distro Chart (dismissible with `Esc` or backdrop click, with a responsive stacked distro table on small screens). Press `/` anytime while playing to focus the SSH terminal.

## Run Locally

Serve the repository root with any static HTTP server and open `/game/index.html`:

```bash
python3 -m http.server 8123 --bind 127.0.0.1
```

Then visit `http://127.0.0.1:8123/game/index.html` in your browser (or append `?learn=1` to start with Shift Tips on).

If you have `game-anything` installed:

```bash
npx ga serve .
```

## Desktop App: Shifts on Real Linux

In the Mac and Windows app, the four blades of a shift are real virtual machines with Ubuntu 24.04, Debian 12, Rocky 9, Fedora 44 and openSUSE Leap 15.6. The terminal is a full Linux console: every program, option and editor of the system works. The game breaks something for each ticket and looks at the machine itself to see whether it is repaired, so any repair that works counts.

- **Install:** get the file for your computer from [the desktop release](https://github.com/satouchida/rack-zero/releases/tag/desktop). The app has no paid developer signature. On a Mac, allow it under System Settings > Privacy & Security > Open Anyway. On Windows, choose More info > Run anyway.
- **First start:** press **Set Up Linux Machines**. The app downloads the official cloud images from Ubuntu, Debian, Rocky Linux, Fedora and openSUSE (about 2 GB), prepares them on your computer and installs a few programs in them. After that it works without a network, and so do the machines.
- **Speed on Windows:** turn on "Windows Hypervisor Platform" under "Turn Windows features on or off" and restart. Without it the app still works, but the machines are slower.
- **Memory:** a shift runs four machines with 512 MB each.

The parts are in `desktop/`: `machine.mjs` starts one machine in QEMU, `rack.mjs` runs a shift, `tickets.mjs` has the scripts that break and check each ticket, and `make.mjs` makes the images from the distros' official cloud images. The changed images are not published anywhere, because Ubuntu allows only unchanged copies to be passed on. The app contains [QEMU](https://www.qemu.org), which has the GPL version 2 as its licence; its source code is at [download.qemu.org](https://download.qemu.org). To run the app from the repository you need QEMU, and `packages.sh` to make `seed.iso`: `cd desktop && npm install && RACK_SEED=<seed.iso> npm start`.

The browser version keeps the simulated terminal. The Android app has no shifts.

## Android App

The **Android APK** workflow (`.github/workflows/android.yml`) makes an Android app for Android 8 or later for studying: **Learning Mode**, **Drills**, **Exam Mode** and **My Progress**. It has no shifts and no shift terminal; those are in the browser and desktop versions. Shell and `vi` drills still run in their small simulated shell. The app works offline and has no internet permission.

- **Foldables:** when open, the start page shows its choices right of the crease, drills open on the right page, and an exam shows the question on the left and the answers on the right. Half open like a laptop, the choices, drills or answers lie below the crease. Folding does not end an exam. `game/fold.js` holds the rules.
- **Install or update:** on the phone, open [the latest APK](https://github.com/satouchida/rack-zero/releases/latest/download/rack-zero.apk) and allow the browser to install apps when Android asks. Each change to the game on `main` publishes a new one.
- **Pull requests:** the APK is under **Artifacts** on the workflow run.
- **Progress:** the app keeps its own progress, and updating keeps it. Uninstalling deletes it. Use **Export File** and **Import File** in **My Progress** to move it between the browser and the app.
- **Signing:** the key in `android/app/shared-signing.p12` is public, so that every build can update the last one. It does not prove who made an APK, so install only from this repository.

To build it yourself with the Android SDK installed: `cd android && ./gradlew assembleRelease`.

## Licences

Rack Zero is open source under the [MIT License](LICENSE): its code, drills, exam questions, texts and pictures. You may use, change and pass them on, also in your own projects, as long as the licence notice stays with them. These parts are the work of others and keep their own licences:

- **`game/learn/101`, `game/learn/102` and `game/learn/lessons.js`** are LPI's work, not ours: © 2026 by Linux Professional Institute, [CC BY-NC-ND 4.0](https://creativecommons.org/licenses/by-nc-nd/4.0/), from [learning.lpi.org](https://learning.lpi.org). You may pass them on for free with this notice. You may not use them commercially or pass on changed versions. No licence of this repository covers them. To sell a copy of the game, delete them first. The game around them may be changed freely, as long as the lessons stay as they are. Details are in `game/learn/LICENSE.txt`.
- **Do not edit the lessons by hand,** not even to correct a mistake. Report mistakes to learning@lpi.org. When LPI publishes new PDF files, run `tools/lpi-lessons.py` on them. It checks every letter of the result against the PDF and writes nothing if they differ. Then run `tools/check-lessons.py`, which compares the result with the PDF a second way: words, bold and code text, lists, tables, code blocks, links and pictures. `tests/lessons.sha256` holds a checksum of every file, so the tests fail if one is changed.
- **`game/fonts`** (Geist) has the SIL Open Font License.
- **`game/ga-kernel.js`** is from [Game-Anything](https://github.com/HKUDS/Game-Anything), © 2026 Game-Anything contributors, also under the MIT License.
- **The desktop app** comes with QEMU (GPL version 2, a separate program that the app starts), Electron and xterm.js (both MIT).

## Tests

Node 22 or later, no dependencies:

```bash
node --test "tests/*.test.mjs"
```

## Project Layout

- `game/` — Playable HTML5 Canvas + SSH terminal simulation (`index.html`, `main.js`, `rules.js`, `host.js`, `shell-parser.js`, `progress.js`, `progress-ui.js`, `art.js`, `drills.js`, `drills-ui.js`, `sandbox.js`, `vi.js`, `drills/`, `audio.js`, `ga-kernel.js`, `fold.js`, `style.css`, `i18n/en.json`) the lesson page (`learn.html`, `learn.css`, `learn.js`, `learn/`) and the exam page (`exam.html`, `exam.css`, `exam-ui.js`, `exam.js`, `exam/`). `rules.js` decides which faults arrive, `host.js` models each server and holds the hints, `shell-parser.js` holds the admin commands and runs typed lines on it with the shell from `sandbox.js`, `progress.js` keeps the saved progress and decides when a fault or drill comes back. `drills/` holds the drills as data, `drills.js` checks answers and picks what comes next, `sandbox.js` is the shell and `vi.js` the editor for them. `exam/` holds the exam questions as data, and `exam.js` builds exams, checks answers and adds up results
- `desktop/` — Mac and Windows app that runs shifts on real Linux machines. `icon.png` is made from `icon.svg`, the same picture as the Android icon
- `android/` — Android app with the lessons, drills and exam mode from `game/`: a web view, its own start page (`start.html`), file saving and the Back button. `build.gradle` lists the files of the shifts that it leaves out
- `tools/lpi-lessons.py` — Turns LPI's PDF files into the lessons in `game/learn/`. `tools/check-lessons.py` compares them with the PDF files independently
- `tests/` — Command-checking tests (which commands fix, damage, or do nothing), full-shift checks, and checks of every drill. The drill shell and editor are compared with the real bash, GNU tools and vim when those are installed
- `agents/informed.mjs` — Deterministic reference agent policy for RL & verification suites
- `design/` — Domain knowledge map (`knowledge.json`), progression beats (`levels.json`), and public LPIC-1 / Linux man-page source excerpts (`sources/`)
- `docs/lpic1-game-design-plan.md` — Approved game design plan
- `ga.json`, `requirements.json`, `env-card.md` — Game-Anything manifest, frozen requirements (`R1`–`R16`), and RL environment card
- `qa/` — Verification report (`verification.json`), independent requirements review (`review.json`), blind playtest (`playtest-v2.json`), rule-source review (`source-review.json`), and delivery receipts (`sessions/flow-delivery-*.json`)
