# Environment card

Build `sha256:bf3095360ac64e7d08e134e992ea3032a4a23ac32d117852b54f5155a22fec7a` · runtime `938893f8ab2040640980fca53430ef4eb7e81a2fd6561ef2cdd80bb8f3226e54` · rack-zero 0.1.0
Capability · multi-distro-linux-triage · Keep cluster SLA uptime and security integrity above zero across a 6-tick multi-distro shift by probing randomized Linux host OS metadata and executing distro-matching LPIC-1 101-500 and 102-500 remediations.
Public inputs · Structured observation containing tick, maxTicks, sla, security, selectedBlade, freeOpsLeft, phase, activeHasFault, activeDistro (only after probing), and per-blade status flags (hasFault, symptomCategory, osProbed, diagProbed, distroFamily, faultCode).
Legal actions · Free 0-tick actions probe-host (when active blade is unprobed or has an undiagnosed fault) and ssh-0..ssh-3; tick-advancing fault remedies (act-k1..act-k8 follow and shortcut options); and idle action wait.
Shortcut to defeat · Running destructive shortcuts (disable, kill -9, chmod 0777, usermod -G wipe, disable TLS/firewall, out-of-subnet gateway) or foreign distro package/admin/firewall commands without probing triggers severe SLA or security penalties.
Case family full-shift-tier1-win · Full 101-500 + 102-500 multi-distro shift at difficulty 1 surviving all 6 ticks through probe and remediation. · heldout/full/tier 1 · won · success=true · score=86
Case family exam-101-tier2-loss · Focused Exam 101-500 stage at difficulty 2 terminating on SLA breach after shortcut violations. · heldout/exam-101/tier 2 · lost · success=false · score=-27
Terminal witness · Episodes terminate cleanly when sla <= 0 (loss: sla-breach), security <= 0 (loss: security-compromise), or tick >= maxTicks (win), returning exact { success, outcome, score, metrics }.
Measured · 36 terminal tasks · train, heldout · tiers 1, 2, 3 · full, exam-101, exam-102
Browser parity · legacy-default-and-heldout-terminal · 7 matching transitions
Privacy · 4 initial counterfactual variants · sampled task resets
Task support · 432 distinct held-out tasks in 432 sampled episodes · 0 shared with train
Difficulty window · full · greedy at tier 1 (68.8%), greedy at tier 2 (50.0%) · 16 episodes per policy and tier · 80 steps max · random = legal-random, greedy = train-only immediate rewards, informed = agents/informed.mjs, trainedInformed = train-only verifier outcomes
Difficulty window · exam-101 · greedy at tier 1 (75.0%), greedy at tier 2 (50.0%) · 16 episodes per policy and tier · 80 steps max · random = legal-random, greedy = train-only immediate rewards, informed = agents/informed.mjs, trainedInformed = train-only verifier outcomes
Difficulty window · exam-102 · greedy at tier 1 (43.8%) · 16 episodes per policy and tier · 80 steps max · random = legal-random, greedy = train-only immediate rewards, informed = agents/informed.mjs, trainedInformed = train-only verifier outcomes
Benchmark scope · not-measured
Limits · Single-seat discrete simulation over 4 rack blades and 5 Linux distro families (Ubuntu 24.04, Debian 12, Rocky 9, Fedora 44, openSUSE Leap 15.6); full shell syntax parsing is exercised in the browser UI while headless RL exposes the mapped discrete action space.. Agent learning over checkpoints, sample efficiency and transfer remain unverified.
[Python reset example](https://github.com/HKUDS/Game-Anything/blob/main/README.md#agent-training)
