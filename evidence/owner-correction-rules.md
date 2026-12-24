# Owner's instruction, 24 December 2026, about 18:30 UTC

"From now on, have the original builder make corrections, batch all faults from a review, and run only related tests while fixing. Run the full suite once at the end. Aim for corrections under 30 minutes. If one goes past 45, tell me what's taking the time."

Applied from the next correction:
- The builder who wrote the unit is resumed with every finding of the review in one list. This replaces "a fresh builder" and "never resume an agent" of run-phase.md for corrections only. Reviewers stay fresh and independent.
- While fixing: the tests of the faults and of what they touch, typecheck and eslint on changed files; one test per fault shown to fail without its repair; one short play (five minutes at most) where the fault was found by play. No broad runs of deliberate
  errors, no long random play, no whole suite, no inherited examples.
- At the end: the full suite once, on GitHub.
- The clock: 30 minutes is the aim. A timer runs from the order; at 45 minutes the owner is told what is taking the time, from tools/timing.py.
Measured basis: s29-timing.md.
