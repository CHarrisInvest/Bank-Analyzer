# The whole-stage review of Stage 29 (its first; the stage has two correction rounds of its own for it)

Candidate, frozen: `/tmp/claude-0/s/672673455311/scratchpad/side/w29` (dependencies installed; tree in `s29/tree-d`). Never edit it or `/home/user/Bank-Analyzer`. The stage's whole change over cff85516: `s29/stage.diff`; its files: `s29/w-files.txt`.
Already run on GitHub for exactly this tree, so do not repeat it: every test (only the two golden-hash cases fail, as they must before the re-pin), lint, every typecheck, the 39 inherited examples (34 the same bytes, five only empty rows added), 72 deliberate
errors (four survive, as the builder foretold and explained), and 42 play runs whose result the coordinator adds to `s29/suite-d.report` when they end.
Units A and B had an early review (`rA-report.md`, `rB-report.md`) and two rounds; units C and D and the repairs of round 2 have had NONE: look hardest there.
Owner's answers (in `/tmp/phase9-W3WptQ/evidence/`): owner-answers-s28-s29.md, owner-answers-takeover-rechecks.md, owner-answer-fhc-support.md.
A mistake in written records or wording is noted, not a failure. A result the checklist asks for that is missing or wrong is a finding like any other. BLOCKING is only what is incomplete, untested, unverifiable, unsafe for a dependency or incorrect against the
checklist, proved by you; never play one down, never inflate one. List every finding: the builders will mend all of them in one batch.
Use the shared tools (lesson 14) with orders and seeds of your own; long play as a `probes` folder for GitHub (lesson 15) if you need it: name it in your report. At most 2 processes at once, each with a time limit.
