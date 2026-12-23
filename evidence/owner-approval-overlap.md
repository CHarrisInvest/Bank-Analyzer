# Owner's approval, 23 December 2026, about 21:15 UTC

The coordinator offered three ways to shorten the run and asked "Do you want me to go ahead with 1 and 2?" The owner answered:
"Proceed with 1 and 2. Prepare for 3 starting with the next stage".

1. Overlap building and reviewing. The next unit of a stage is built in a separate copy while the last one is reviewed. All checks stay.
2. Merged units. Stages 31 and 32 are one unit each instead of two; Stage 30 is two instead of three. The whole-stage review stays.
3. Independent stages side by side: prepare now, to start with Stage 29.

How it is applied. This changes only "run units serially", "one agent at a time" and the unit table of run-phase.md. Unchanged: one coordinator and one
lease; a fresh builder and a different fresh reviewer for each unit; two correction rounds a stage; whole-stage review, W13, one chain, one commit and
exact-SHA CI for each stage, committed and accepted in the order of the table; no stage's work is landed on the main tree or published before the stage
before it is DONE. Timed W13 runs and the chain have the machine to themselves. A side copy is a detached worktree outside the repository, saved to
phase-9-checkpoints as a patch in evidence/. recovery.mjs and run-phase.md are not changed. A unit built on an unreviewed one is re-tested and reviewed
on the corrected tree. A stage built early is brought onto the finished stage before it and only then reviewed as a whole.

Dependencies (9.P1): 29 needs 15, 22-23. 30 needs 18, 29. 31 needs 6, 15, 29. 32 needs 18, 22-23. 33 needs 15, 22-23, 29, 32. So Stage 32 can be built
beside Stage 29 once Stage 28 is DONE, and Stages 30 and 31 beside each other once Stage 29 is.
