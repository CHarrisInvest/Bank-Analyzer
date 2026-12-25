# Common brief — Stage 30 Community development (catalog ID 37)

You work for the coordinator of `/run-phase 9` on CHarrisInvest/Bank-Analyzer. Working tree: `/home/user/Bank-Analyzer` (branch phase-9, no commits by you). Base 204a2564 (Stage 29 done).
Read your role in `.claude/commands/run-phase.md`, `CLAUDE.md` in full, `docs/spec/STATUS.md` (top, "Phase 9 run", open items, Stage 29 handoff), 9.P1, `docs/spec/12_business_lines.md`, and the sections and decisions the frozen
checklist names. The checklist is `/tmp/claude-0/s/672673455311/scratchpad/s30/checklist.md`: it controls and nobody edits it. `drafts/side-by-side-30-31.md` says how this stage and Stage 31, built at the same time in another session, keep out of each other's way in shared files: small edits, one entry on a line of its own.

Rules
- Every command: `export PATH=/opt/node24/bin:$PATH`; run pnpm from `denovo/`.
- NEVER commit, stage, push, stash, reset, checkout, change branch, or touch `.claude/`. Another process snapshots the
  working tree every two minutes: write only real source files under the repo (UTF-8, under 2 MiB). Scratch files, probes
  and logs go to `/tmp/claude-0/s/672673455311/scratchpad/s30/` and never in the repo.
- Do not start agents of your own.
- Never change an existing test, fixture, snapshot, pin, budget, timeout or spec requirement to pass. If something
  inherited fails because of a deliberate change, stop and report it.
- Play no game on the supplied data (no `pnpm sim:run --months …`, no `pnpm verify`, no calibrate). Invented fixtures only.
- Judgment figures go in config with their reason, written BEFORE any result is seen, and are not tuned afterwards.
- Reserved for the owner: CLAUDE §2.9, W6, entity-loss pooling, material policy, changes of scope. Report, do not decide.
- Machine: 4 cores. Split slow checks into independent parts and run them side by side in one command (at most 3 at once,
  e.g. two vitest groups with `VITEST_MAX_WORKERS=1` plus one typecheck). Run only the tests a change touches while
  iterating. Probe scripts should finish in about a minute. Never drop a check to save time.
- Style: match the surrounding code (dense TypeScript, short names, comments only where they explain a reason). Comments,
  docs and messages in plain words, no marketing tone.
- Final message to the coordinator: at most 40 lines: READY / CHECKPOINT / BLOCKED (builder) or PASS / FAIL (reviewer),
  file paths, commands with exits, findings with file:line. Put detail in your handoff file.


Read `/tmp/claude-0/s/672673455311/scratchpad/lessons.md` and do all of it. Two more, learned since: a decision or spec section you cite must be opened and must say what you claim; and a check on saves you loosen must be
shown to let in only what the engine itself can write.

Useful models in the code: this stage's nearest relatives are named in your orders. `git show --stat 204a2564` (Stage 29: `businesses/insurer*.ts`, `payTaxFromCash` in `bank/tax.ts`, its tests and `bin/`) and `git show --stat cff85516` (Stage 28) shows every file a new line touches. STATUS "Stage 29 handoff" lists what must be preserved.
Baseline worktree, read-only: `/tmp/claude-0/s/672673455311/scratchpad/base30`. The inherited examples are run beside the base on GitHub.
docs/spec/24 and OWNER_DECISIONS.md are very large: grep and read ranges. 9.P1 is lines 10569-10645 of docs/spec/24.

Stopping processes. Never `pkill`, `killall`, or pass `kill` a list you computed. Put a time limit on a run when you start it (`timeout 300 …`) and let it end. If you must stop one, stop the single process you started, by the id its
start printed, after looking at that id with `ps -p`. On 24 December 2026 a computed list ended every process on the machine.

12. Full suites run on GitHub (the owner, 24 December 2026). Do NOT run the whole Vitest suite or all the inherited examples here. Run the tests of what you changed and of its neighbours, typecheck, and eslint on changed files. When you hand
    over, the coordinator puts your version on the temporary checks branch (all tests in eight parts, lint, types, every example beside the base) and everyone uses that result; a reviewer is given it for the exact version under review. If it
    fails, the version is not handed on. Examples you expect to change: name them, with why.
13. Records are checked by `tools/records.py ROOT STAGE [outputs]` (links, decision rows, files named, blanks, figures against the runs). A record's error is corrected, and does not fail a review. A result the checklist asks for does: a study
    left out or wrong is a finding like any other. The script cannot tell whether a cited row says what is claimed: open it.
14. Shared tools, in `/tmp/claude-0/s/672673455311/scratchpad/tools/kit/`. `probe.mts`: `sound` (save, load, packet, identical continuation), `pairs` (every order alone and beside every other, both ways round, from saves you name: always include the
    first, second and third month of the line's life, a suspended, a winding-down and a closed one), `random` (seeded play with your own reckoning each month), `altered` (which changed fields a load still accepts). `mutate.py` breaks one line at
    a time in an experiment copy and puts it back. `known.mts` and `try-insurer.mts` show their use (`pnpm exec tsx FILE TREE` from `packages/sim`, with a `timeout`). Use them instead of writing your own. A builder runs all four before
    handing over; a reviewer runs `pairs` and `random` with orders and seeds of its own, and still does its arithmetic by its own script. End a script with `process.exit(0)`.
15. Long random play and runs of deliberate errors go to GitHub too (the owner, 24 December 2026). Hand over a folder of probes with the code: `play.txt`, one line for each run ("script.mts args"; a script is started from `packages/sim` with the path of
    the tree's `denovo` as its first argument, imports `./probe.mts`, loads the engine by that path, takes a seed or a part from its arguments, prints PAIRS / PLAY / BAD lines and ends with process.exit); and `errors.json`, the list `mutate.py` reads, each
    with the test files that should catch it. The coordinator runs them beside the full suite, four play and six error machines at once. Here, run each script once for a minute to see that it works, and no more. `tools/kit/try-insurer.mts` is a pattern.
16. Corrections (the owner, 24 December 2026): the builder who wrote the unit makes them, all the findings of a review in one batch, running only the tests of the faults and of what they touch, typecheck and eslint; one test for each fault shown to fail
    without its repair; the full suite once at the end, on GitHub. The aim is under 30 minutes; at 45 the owner is told what takes the time.
17. The cause of most of what Stage 29's reviews missed: a payment falling due in a month without the cash for it, and two events in one month or a month apart. Before you hand over, list every payment the new line makes and what the engine, the check and the save do when the
    cash is not there; and try each pair of its events in the same month and a month apart, monthly checks on, every month saved and loaded. The table goes into the handoff.
18. Say "caught" of a deliberate error only for the last version of the test.
