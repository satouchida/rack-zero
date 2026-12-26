# Exam mode

A separate page (`game/exam.html`) with exam-style questions. It shares only the saved progress with the game.

## What follows LPI, and what is our own

Looked up online on 2026-12-26.

| Point | Source |
| --- | --- |
| 60 questions in 90 minutes, multiple-choice and fill-in-the-blank | [LPIC-1 page](https://www.lpi.org/our-certifications/lpic-1-overview/), [FAQ](https://www.lpi.org/about-lpi/frequently-asked-questions/) |
| One question for each weight point of an objective | [FAQ](https://www.lpi.org/about-lpi/frequently-asked-questions/) |
| 200 to 800 points, 500 to pass. The right answers needed depend on the questions a candidate gets | [FAQ](https://www.lpi.org/about-lpi/frequently-asked-questions/) |
| The passing line comes from expert ratings of the questions (a modified Angoff study), and questions come in random order | [Certification development standards](https://www.lpi.org/value-of-certification/our-certification-development-standards/) |
| Questions with several right answers exist | A candidate's report on [LPI's blog](https://www.lpi.org/blog/2026/02/12/how-i-scored-100-on-the-linux-essentials-exam/), about Linux Essentials. LPI's own pages do not say it for LPIC-1 |
| After a failed exam: wait one week, then 14 days after each further try | [Policies](https://www.lpi.org/policies/), text from 2010 |
| "Choose two" counts only when both are right | Our choice |
| An open question counts as wrong, a wrong answer costs nothing extra | Our choice |
| Typed answers: extra spaces and a leading sudo do not matter, upper and lower case do | Our choice |
| Share of typed questions (15%) and "choose two" (5%) | Our choice |
| 80% as a margin before booking | Our suggestion, not an LPI rule |
| Short Exam, practice by objective | Our own |

No LPI page we found says how right answers become points, how "choose several" and typed answers are scored, whether wrong answers cost points, or whether some questions do not count.

## Questions

- 190 for exam 101 and 189 for exam 102, at least three for each weight point, so three mock exams in a row bring no question twice.
- Written for this game from the public objectives. LPI's Learning Materials (CC BY-NC-ND 4.0) were only used to check facts. No text was copied, and no question comes from a real exam.
- The format is described at the top of `game/exam.js`. `tests/exam.test.mjs` checks the counts and the form of every question, and that the longest option is not a good guess (it is right in about 30% of the cases, and chance would be 25%).

## How the facts were checked

- All commands in the questions, both right and wrong options, were checked on 2026-12-26. Most were run on Ubuntu 24.04 to see that the right ones work and the wrong ones fail or do something else.
- Where running was not possible, the manual page or the built-in help was used: commands that need a running systemd, a printer, an X server, removable hardware or a Red Hat or openSUSE system, and commands that stop the machine.
- Explanations and other facts were not checked sentence by sentence.

## Not settled

- How close the wording and the difficulty are to the real exam. Nobody with exam experience has reviewed the questions.
- Whether the estimate says anything about the real score. That would need learners who take both.

## Review

A question that went wrong comes back the next day, then after 1, 3 and 7 days, until it was right on four review days. A question that was right the first time does not come back for review, but can appear in later exams. Mock exams prefer new questions, then missed ones, then those seen longest ago. Answers count in the objective map as attempts. Mastery there still comes only from faults and drills.
