# Exam mode

A separate page (`game/exam.html`) with exam-style questions. It shares only the saved progress with the game.

## What follows LPI, and what is our own

| Point | Source |
| --- | --- |
| 60 questions in 90 minutes, multiple-choice and fill-in-the-blank | lpi.org, LPIC-1 overview (read 2026-12-26) |
| One question for each weight point of an objective | lpi.org FAQ (read 2026-12-26) |
| 200 to 800 points, 500 to pass, right answers needed not published | lpi.org FAQ (read 2026-12-26) |
| "Choose two" counts only when both are right | Our choice. LPI does not say how it scores these |
| Share of typed questions (15%) and "choose two" (5%) | Our choice. LPI gives no numbers |
| 80% as a margin before booking | Our suggestion, not an LPI rule |
| Short Exam, practice by objective | Our own |

## Questions

- 190 for exam 101 and 189 for exam 102, at least three for each weight point, so three mock exams in a row bring no question twice.
- Written for this game from the public objectives. LPI's Learning Materials (CC BY-NC-ND 4.0) were only used to check facts. No text was copied, and no question comes from a real exam.
- The format is described at the top of `game/exam.js`. `tests/exam.test.mjs` checks the counts and the form of every question, and that the longest option is not a good guess (it is right in about 30% of the cases, and chance would be 25%).

## How the facts were checked

- Shell, text-tool, permission and network-mask questions: the central commands were run with the real tools.
- Options of admin commands (systemd, shadow, dpkg, apt, cups, chrony, util-linux and others): looked up in the manual pages.
- Not every single sentence was looked up. Well-known facts such as port numbers, runlevels or vi keys were written from knowledge.

## Not settled

- How close the wording and the difficulty are to the real exam. Nobody with exam experience has reviewed the questions.
- Whether the estimate says anything about the real score. That would need learners who take both.

## Review

A question that went wrong comes back the next day, then after 1, 3 and 7 days, until it was right on four review days. A question that was right the first time does not come back for review, but can appear in later exams. Mock exams prefer new questions, then missed ones, then those seen longest ago. Answers count in the objective map as attempts. Mastery there still comes only from faults and drills.
