# Rack Zero: critique and implementation plan

Reviewed 2026-12-26 at commit `f01ceac`. The question: is this a good game, and does it help someone pass LPIC-1?

## Verdict

**The concept is good, but today the game would not reliably prepare anyone for LPIC-1, and in places it teaches the wrong thing.**

- **It rewards wrong commands.** I won a Stage 1 shift with 98% SLA and 100% Security by typing only wrong or destructive commands, including `truncate -s 0 /etc/passwd`. It rejects many correct ones, such as `kill 1842`.
- **It can be won without recalling anything.** Learning Mode supplies every command. Outside it, coloured buttons show which answer is safe.
- **It covers under half of the exam**, with one exercise per topic area and no variation.
- **It has no memory of the learner.** Nothing tracks weak topics or brings them back later.

Fix the command checking first. Adding content on top of the current parser would multiply the wrong lessons.

| Area | Rating | Why |
|---|---|---|
| Premise and theme | Strong | Triage under pressure across mixed distros gives commands a reason to exist |
| Choice of misconceptions | Strong | `-G` without `-a`, `kill -9` on zombies, `2>&1 >file`, and `disable` vs `mask` are worth teaching |
| Free diagnosis, costly change | Strong | Rewards looking before acting, a real administrator's habit |
| Command correctness | **Failing** | Keyword matching accepts wrong commands and rejects right ones |
| Recall practice | Weak | Answers are on screen in every mode |
| Exam coverage | Weak | Touches objectives worth about 54 of 120 weight points |
| Retention | Missing | No mastery record, spacing or review |
| Exam readiness | Missing | No multiple-choice, fill-in-the-blank or timed practice |
| Desktop experience | Fair | Clear and responsive, but the terminal shows only 2-3 lines |
| Phone experience | **Failing** | Terminal output is hidden completely |

## How I tested

- Read all the game code and design documents.
- Ran about 170 commands through the real parser.
- Simulated 1,000 shifts per track for each of several simple strategies.
- Played in Chromium at desktop and phone sizes.

**Limits:** no human learners were tested, so the learning conclusions are reasoned from the design and from published research, not measured. The simulations seed random numbers slightly differently from the browser kernel, so treat percentages as approximate. LPI's website was blocked here; objective weights come from search results quoting LPI's pages, and I did not open the pages themselves.

## Findings: learning

### 1. The terminal rewards wrong commands (critical)

`parseCommand` in `game/shell-parser.js` looks for keywords, not meaning. Each command below, typed on a blade with the matching fault, is reported as "resolved cleanly":

| Typed | What it would really do | Game says |
|---|---|---|
| `systemctl mask` | Error: no unit given | Masked unit and remounted fstab |
| `apt remove app-worker` | Uninstalls the broken service | Package repaired |
| `kill -15 1` | Signals init, not the worker | Flushed WAL, reaped zombie |
| `truncate -s 0 /etc/passwd` | Destroys the account database | Truncated log, fixed permissions |
| `usermod -aG sudo nobody` | Gives admin rights to the wrong user | `opsbot` fixed |
| `ip route del default via 10.20.4.1` | Deletes a route | Gateway replaced |
| `ufw allow 23/tcp` | Opens Telnet | Opened 8443, removed SUID |
| `firewall-cmd --panic-on` (Rocky) | Drops all traffic | Hardened |

This matters most because a learner trusts the green "OK".

### 2. It rejects correct commands (critical)

These fail with "command not recognized", even for commands the game knows:

- `kill 1842`, `kill -SIGTERM 1842`, `kill -s TERM 1842`, `pkill`, `killall`
- `sudo apt install --reinstall app-worker` (though `sudo systemctl mask ...` works)
- `systemctl --now mask legacy-sync.service`
- `chmod -R 2770 /srv/team`, `gpasswd -a opsbot sudo`, `timedatectl set-ntp yes`
- `find / -perm /u+s`, `du -sh /var/log`, `crontab -l`, `cat /etc/passwd`

Of 68 everyday commands I tried on a healthy Ubuntu blade, 62 were unrecognized, including `grep`, `sed`, `tar`, `cp` and `cd`. Four of the six accepted gave nonsense: `lsblk`, `lsmod`, `lspci` and `lsusb` all print a directory listing, because anything starting with `ls` is treated as `ls`.

### 3. Some feedback is false (critical)

- **Partial fixes count as complete.** Most faults describe two or three problems, but one command clears them all. `chmod u-s` alone claims it also opened the firewall. `usermod` claims it repaired the cron file.
- **False errors on healthy hosts.** Ubuntu reports that group `sudo` does not exist and that `ufw` is not found.
- **A taught fix does nothing.** The source notes recommend SIGHUP to release a deleted log, but `kill -HUP 1842` does not fix that fault.
- **`dpkg -V` counts as a repair.** It only verifies files.
- **Masking is oversold.** `systemctl mask` without `--now` does not stop a unit that is already running.
- **Debian 12 logs.** Fresh installs no longer include rsyslog [6], so `/var/log/auth.log` and `syslog` are normally absent. The game says Debian uses them.

Check before keeping: my recollection is that openSUSE does not enable `wheel` for sudo by default, and I am unsure whether Fedora Server 41 writes `/var/log/secure` by default.

### 4. The answers are always visible (high)

- **Learning Mode:** the `Fix:` button inserts the full command. I won with 98% / 100% by pressing chips and Enter 14 times, typing nothing.
- **Safety Net:** after one mistake it prints the exact answer instead of a hint.
- **Normal mode:** each fault offers labelled buttons, with the harmful one in orange. "Hide Hints" removes the text but leaves the colours and icons.
- **Diagnosis:** probing any blade names its fault, and output carries notes such as "ROGUE SUID!" and "OUTSIDE /26 SUBNET!". The learner never has to interpret real output.

Practice testing and spaced practice were the two techniques rated high utility in a major review of ten study methods [1]. In another study, students who tested themselves remembered more after 2 days and 1 week than those who restudied, although restudying looked better after 5 minutes [2]. The game currently delivers mostly the restudy side.

### 5. Coverage is narrow (high)

LPI gives each objective a weight; each exam's weights add up to 60 [3]. I counted an objective as "touched" if the game exercises any part of it, which is generous.

| Exam | Touched | Weight | Untouched |
|---|---|---|---|
| 101-500 | 101.3, 102.4, 102.5, 103.4, 103.5, 104.2, 104.3, 104.5 | **25 / 60** | 35 / 60 |
| 102-500 | 107.1, 107.2, 108.1, 108.2, 109.1, 109.2, 109.4, 110.1 | **29 / 60** | 31 / 60 |

The largest gaps:

| Objective | Weight |
|---|---|
| 103.1 Command line | 4 |
| 103.3 File management (`cp`, `find`, `tar`) | 4 |
| 105.1 Shell environment | 4 |
| 105.2 Simple scripts | 4 |
| 109.3 Network troubleshooting | 4 |
| 110.3 Encryption (SSH, GPG) | 4 |
| 103.7 Regular expressions | 3 |
| 103.8 `vi` | 3 |

- The real weight practised is far lower than "touched". User and group management (107.1, weight 5), for example, is one `usermod` command.
- Tags such as "104.1-104.5" overstate what is covered, and `fstab` belongs to 104.3, not 101.
- The firewall tools in K8 may not be named exam objectives. I could not confirm this; check before expanding K8.

### 6. No variation, no memory (high)

- There are eight faults, always with the same service, user, port, PIDs and gateway. After about two shifts a player can recite eight fixed sentences.
- Only the last five results are saved. Nothing records which topics were missed.
- The debrief lists the rules seen, not what the player did wrong. My all-wrong win received no correction.

### 7. No exam practice (high)

Each exam is 60 multiple-choice and fill-in-the-blank questions in 90 minutes [4]. The original design ruled out quizzes. That suits the shift itself, but learners still need separate practice in the real format.

## Findings: game experience

| Finding | Evidence | Severity |
|---|---|---|
| **Phone shows no terminal output** | `#terminal-output` is `display: none` below 760px; commands appear to do nothing | Critical |
| **Terminal is tiny on desktop** | 48px high at 1280x720 and 78px at 1920x1080, while the rack area has large empty space | High |
| **"Certified" with problems remaining** | Fixing two faults and waiting won about 73% of single-exam shifts with four faults left | High |
| **Full Shift cannot be cleared** | It schedules 8 faults but allows at most 6 fixes, so they can never all be cleared; the game never says so | High |
| **Correct play can lose** | Always fixing correctly, but ignoring which meter was low, lost about 36% of Full Shifts. The repo's meter-aware agent won 100% | Medium |
| **Hidden difficulty jump** | Single-exam shifts use gentler drain (0.62 vs 1.0) and penalties (32 vs 44) than Full Shift | Medium |
| **Space triggers the wrong action** | With Sound focused, Space advances the clock and does not toggle sound | High (keyboard access) |
| **Weak completion** | Tab does not complete subcommands or options such as `systemctl m` | Low |

### Why existing QA missed this

- The checks measure the game engine. The "mastery" result compares a random bot with a scripted bot, and both choose action IDs directly, bypassing the terminal.
- The blind playtest was done by an AI agent, and the newcomer review is marked not run.
- I found no automated tests for the parser in the repo.

## Implementation plan

Sizes are relative: S, M, L. Each phase is useful on its own.

### Phase 1: Stop teaching wrong things

| # | Task | Files | Size |
|---|---|---|---|
| 1.1 | Add a parser test suite, starting with the tables in findings 1-3. It should fail today | new `tests/shell-parser.test.mjs` | S |
| 1.2 | Split commands into program, options, targets, pipes and redirections; handle `sudo` uniformly | `shell-parser.js` | M |
| 1.3 | Check the target as well as the verb. Destructive wrong targets get a penalty; harmless ones get a realistic error | `shell-parser.js` | M |
| 1.4 | Accept common equivalents (signal names, `gpasswd`, `--now mask`) | `shell-parser.js` | S |
| 1.5 | Until Phase 2, narrow each fault to the one problem its command fixes; correct the false messages and distro facts | `rules.js`, `shell-parser.js`, `main.js`, `design/` | S |
| 1.6 | Show terminal output on phones | `style.css` | S |
| 1.7 | Let Space work normally on focused controls | `main.js` | S |

**Done when:** every wrong command in finding 1 is refused or penalised, every correct command in finding 2 works or gives a truthful answer, and output is readable at 390x844.

### Phase 2: Make the learner think

| # | Task | Size |
|---|---|---|
| 2.1 | Give each host real state: files, modes, users, groups, units, processes, routes, packages. Commands read and change it | L |
| 2.2 | Define a fault as a starting state plus a goal check, so any valid route succeeds and multi-part faults need every part | M |
| 2.3 | Generate output from state and remove the "ROGUE SUID!" style notes | M |
| 2.4 | Randomise service, user, port, PID, subnet and path per shift | M |
| 2.5 | Replace Learning Mode's answer button with a hint ladder: concept, then tool, then syntax with blanks, then answer | M |
| 2.6 | Fade help with success: guided, then hints on request, then unaided | S |
| 2.7 | Outside guided play, remove fix buttons and hide the fault code | S |
| 2.8 | Give the terminal most of the screen and shrink the rack to a status strip | M |
| 2.9 | "Certified" requires all faults cleared; otherwise "Survived, N open". Give Full Shift enough ticks for all 8 | S |

**Done when:** clicking alone cannot win unaided play, two shifts with the same fault need different commands, and a valid alternative fix passes without special code.

### Phase 3: Make it stick

| # | Task | Size |
|---|---|---|
| 3.1 | Save results per objective in the browser: attempts, unaided successes, hints used, last seen | M |
| 3.2 | Choose faults by spaced review: missed topics return soon, mastered ones after 1, 3, 7 and 21 days | M |
| 3.3 | Rebuild the debrief: what you typed, why it failed, the correct form, and a retry of only the missed items | M |
| 3.4 | Add an objective map showing mastery against LPI weights, including what is not covered yet | S |
| 3.5 | Offer export and import, since browser storage can be cleared | S |

**Done when:** a topic missed today reappears first tomorrow, and the learner can see their weakest objectives.

### Phase 4: Cover the exam

Move scenarios into data files, each with an objective ID, starting state, goal check, hints and common mistakes. Then add content by weight:

1. **101-500:** 103.1, 103.3, 103.7, 103.8, 103.2, then 101.x, 102.x and 104.x.
2. **102-500:** 105.1, 105.2, 109.3, 110.3, then 107.3, 108.3, 110.2, and 106.x and 108.4.

Not everything suits an incident. Use short **drills** for `vi`, regular expressions and text filters, and **questions** for factual topics such as printing, X11 and boot managers.

**Done when:** every objective has at least one activity, and those weighted 3 or more have at least three varied ones. Size: L, and the largest part of the work.

### Phase 5: Exam mode

- Build an original question bank of multiple-choice and typed-answer items. Do not use leaked exam questions.
- Offer a 60-question, 90-minute mock per exam, drawn by objective weight, with results by objective.
- Show a readiness estimate with a clear note that it is not an official score. LPI uses a scaled score, reportedly 500 of 800 to pass [5].
- Send missed questions into the Phase 3 review queue.

**Done when:** each exam has at least 180 reviewed questions, enough for three mocks without repeats.

### Measuring whether it works

- **Pilot:** 5-8 LPIC-1 candidates. Give a 20-question test before play, immediately after, and 7 days later without review.
- **Target:** at least 20 percentage points better after 7 days than before. This number is my proposal, not a research benchmark. A pilot this small shows direction, not proof.
- **In the game:** track the share of faults solved unaided on first attempt, by objective.
- Run a small version after Phase 2, before investing in Phase 4 content.

### Risks and constraints

- **Game-Anything compatibility:** bots depend on the current action IDs. Keep them as an adapter while the terminal moves to state checks. `requirements.json` is marked frozen, so new goals need new entries.
- **QA receipts will go stale** once game files change. The verification tool is not in this repo, so `ga verify` must be rerun where it is installed.
- **Simulator scope:** full Bash is not the goal. For unsupported commands, say "not simulated here" rather than implying the command is wrong.
- **Accuracy:** have someone with LPIC-1 or equivalent knowledge review scenarios and questions, and check outputs against real distro containers.

### Decisions for you

1. **Is a quiz-style exam mode acceptable?** The original plan said "never a quiz". I recommend it as a separate mode.
2. **Is phone play a priority?** Typing long commands there is hard. I recommend phones for drills and questions, desktop for shifts.
3. **Full coverage, or honest partial coverage?** If Phase 4 is too much, call the game a troubleshooting companion instead of exam preparation.

## Sources

1. Dunlosky et al. (2013), [record at Duke](https://scholars.duke.edu/publication/954654)
2. Roediger and Karpicke (2006), [Test-Enhanced Learning](https://psychology.ecu.edu/wp-content/pv-uploads/sites/216/2019/03/Roediger-Karpicke-2006.pdf)
3. LPI, [exam objectives](https://www.lpi.org/our-certifications/exam-101-102-objectives/) and [wiki, v5.0](https://wiki.lpi.org/wiki/LPIC-1_Objectives_V5.0). Search returned most weights. For 106.3 and 107.3 it returned none, and for 108.2 and 108.3 the page version was unclear, so those four rest on my memory. Each exam's total comes to 60
4. LPI, [exam 101 page](https://www.lpi.org/our-certifications/exam-101-objectives/)
5. [Open Exam Prep](https://open-exam-prep.com/study-guides/lpic-1-101/introduction/exam-overview), a third-party site
6. Debian 12 logging: [Thomas-Krenn](https://www.thomas-krenn.com/en/wiki/Replacement_of_/var/log/syslog_by_journalctl_in_Debian_12)

All sources were read as search results, not in full.
