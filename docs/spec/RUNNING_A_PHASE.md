# Running a phase with several sessions and GitHub

Written on 25 December 2026, during Phase 9, at the owner's request (“Note the current setup for sessions and github to assist in completion of phase 10 in the future”). It says how Stages 28 to 34 were run, what it saved and what went wrong, so that Phase 10 can start where Phase 9 ended. It starts nothing: a phase begins with its plan and the owner's word (`CLAUDE.md` §8.2).
Beside it: [the tools](RUNNING_A_PHASE_TOOLS.md), every script in full with a way to unpack them, and [the lessons](LESSONS_FOR_BUILDERS.md) given to every builder and reviewer. The working rules of Phase 9 are `.claude/commands/run-phase.md`.

## Before Phase 10 starts
1. **Ask the owner to carry these rules over.** They were approved for Phase 9 alone: `run-phase.md` accepts only the number 9, and so does the recovery tool (`.claude/phase-9/`). Phase 10 needs its own runner, recovery branch and approval, put to the owner with its plan. `.claude/` and `CLAUDE.md` are not edited inside a stage.
2. Unpack the tools, set the paths at their head, and put the base commit and the inherited examples of the day into the suite.
3. Read STATUS: open items handed to Phase 10, and the timing history below.
4. Name the temporary checks branch. Each session may push only where its own rules allow.

## Who does what
| Role | Does | Never |
|---|---|---|
| **Coordinating session**, one | Freezes requirements, starts sessions and agents, joins their work, asks for reviews, plays the long games, measures speed, writes the one commit of a stage, keeps the record and talks to the owner | Builds a stage itself; edits a reviewer's candidate |
| **Building sessions**, up to three at once | One stage or a part of one, on a machine and a temporary branch of their own | Push anywhere else, open a pull request, set pins, raise versions, write records, start another stage |
| **Agents of the coordinating session** | Reviews (fresh ones), corrections of units built here (the same builder, resumed), joining, records, planning on paper | Commit, stage, or touch `.claude/` |

What suits a session of its own: a unit that is large and touches few files others are changing. What does not: two units in the same functions, anything during a timed run, and the last joint test of a stage.

## Starting a building session
1. **Freeze the requirements first**, with the owner's answers at their foot. A planner drafts them on paper while the stage before is still being checked: `inventory.md` where a stage collects old items, `checklist.md`, `design.md`. The owner's questions then come up days before they hold anything up.
2. **Make the base.** The work under a new stage is usually not committed yet. Join the current versions in a copy, check types and a few tests, run the suite on GitHub, and make that tree the first commit of a temporary branch (`git commit-tree`, parent: the last official commit). The second commit adds `handoff/papers/`. The builder measures its change from the first.
3. **Write a session brief** (the form is in the tools): where it works and where it never pushes, the papers in reading order, what decides whether the work is right, what not to do, which checks are its own, how it hands in, and how the owner likes to be written to.
4. Start it with `create_session`: the repository, `source_revision` and `outcome_branch` both the temporary branch, and a prompt that repeats the owner's main rules in short.
5. It reports to the coordinator by `send_message` to `@parent`. Its word is a report, not the owner's: an answer of the owner's that it passes on is looked up in that session's own transcript (`list_events`) before it is acted on, and kept as evidence.
6. Joining: take the difference between its base and its commit, without `handoff/`, and lay it on the current tree by three-way. Stages 32 and 33 met in two places, Stage 32 and its older base in 43. The sooner a unit is joined, the cheaper.

## The course of a stage
1. Build. An early review only for units that decide how money, capital or saves work.
2. The whole stage is built: join, run the suite on GitHub, and give it **one full review** by two fresh reviewers who divide it (money, tax, capital and reports; authority, orders, saves, tests and the merge).
3. Every finding goes back in **one batch** to the builder who wrote it. Only related tests while mending. Aim: under 30 minutes; at 45 the owner is told what takes the time.
4. The same reviewers recheck the fixes and what they touch; a fresh one gives the final word on the whole. The full review is repeated only where a fix changed how money or capital is reckoned or what is saved.
5. **Two correction rounds** follow a full review. If it still fails, stop and go to the owner. Early reviews have two of their own.
6. Then tests and records only: the ten-year game, speed, records checked by script, the final chain, one commit, the six official checks, exact counts read, the record moved to DONE before the next stage is opened.
Reviews that found nothing were rare: of the full reviews of Stages 29 to 32 every first one failed. Plan for a round.

## GitHub
**The limit is 20 jobs at once** on this account (measured, and what a free plan allows). The repository is public, so its standard machines cost nothing. Anything over 20 waits in line; nothing fails. So:
- One large run at a time, the one a stage waits on first. A full run is about 45 jobs.
- After a small fix: tests, types and examples alone, about 16 jobs. Every final version: everything.
- A part nobody asked for takes no machine, and the summary passes it only if it was not asked for.

**The suite** lives on the temporary checks branch and is never merged. The coordinator puts one saved tree on that branch with the suite's own files beside it (`suite.sh push TREE "what it is"`). Options:
| Setting | What runs |
|---|---|
| none | Lint, types, all tests in eight parts, each counted exactly once; every inherited example beside the base commit |
| `NEW="name"` | An example the base does not have |
| `PROBES=folder` | `play.txt`, long random play, order pairs and altered saves, on up to 12 machines; `errors.json`, deliberate errors that a named test must catch, on 6 |
| `CHAIN=yes` | The fourteen steps of `pnpm verify` by its own commands and judgment, on 13 machines, but for the timed budgets |
| `CHAIN="web-build browser-list e2e1 e2e2"` | Those steps of the chain alone, here the browser tests; with `TESTS=no` nothing else, on four machines |
| `TESTS=no` with `PROBES` | Probes alone. With `game.mts`, the ten-year game or any fixed check on any commit, each on its own machine: how changes are shown one at a time |

**What stays on the coordinator's machine:** everything timed. GitHub's machines differ by up to three times: one ran every file 2.7 times slower than its neighbours and two tests timed out. Before a timeout is run again, compare that machine's other files with an earlier run. Speed is measured by `w13.sh`, three runs of the commit before and three of the candidate in turn, with nothing else running, and the ten-year game with its budgets once.
**The official checks** ("De Novo checks", six jobs) run on the push of a stage's commit and are read there, with the exact counts.

## What it cost and saved (24 and 25 December 2026)
| | Time |
|---|---|
| Final chain here, beside a reviewer | 41 to 50 minutes |
| The same chain on GitHub, beside other runs | 20 minutes |
| Whole suite with long play on GitHub | 5 to 47 minutes; long play and the queue set it |
| A builder's correction in one batch | 9 to 24 minutes, once 42 |
| A full review by two | 20 to 105 minutes; deliberate errors one after another take longest |
| Joining a stage onto another | 10 to 20 minutes; Stage 32 took 90 with the search for known faults |
| Two stages in two sessions | Each at its own pace; the reviews and commits stay in line |
What holds a stage up is building and reviewing, not GitHub.

## What went wrong, and what is done about it
- **The container restarts**, three times on 25 December. Agents are resumed by their number and lose little if they write long results to files. A chain that is cut off has no verdict and is run again, whatever its steps had printed. That is one more reason for GitHub.
- **A command that needs a permission stops an agent** until the owner answers: `rm -rf` cost 38 minutes. Agents make a new folder instead, and never use `kill`, `pkill` or `killall`.
- **Too many at work on four cores** makes tests time out and speeds mean nothing. At most two processes an agent, one while something is timed.
- **Saves of the record** collide if two run at once (the timed one tries again), and stop at any file a tool leaves in the tree.
- **A running shell script must not be edited:** the shell reads on in the new text.
- A report was read before its reviewer had finished it, and the owner was told too little. Wait for the agent's own word that it is done.
- An older fault that a stage only makes visible is reported with its size and goes to the owner. It is not mended inside the stage, or “switched off, the game is the same to the cent” can no longer be shown.

## Closing a phase: the branches
The owner asked for this on 29 December 2026 (9.36.58). Phase 9 left 16 working branches behind. It is the last step of a phase, once its acceptance is merged and the checks have passed.
1. **Look first.** For each working branch: is a session still at work on it, has it an open pull request, and does it hold code, tests or notes that are nowhere else? Code or a test that is missing from the phase's branch goes to the owner before anything is deleted.
2. **Archive.** One branch, `phase-<number>-archive`: the notes of each branch in a folder of its own, a README with each branch's last commit, and every last commit as a parent of the archive's, so that all their history is kept. Say at its head that it is never merged: it holds no game, and a merge would delete the game's files. `phase-9-archive` is the example.
3. **Check it on GitHub**, not on the machine: each branch's last commit is in the archive's history.
4. **Delete.** Give the owner the list of what goes and what stays. A cloud session of Phase 9 was refused the deletion (403), so the owner did it on the branches page.
5. **Check again** from a fresh copy of the repository, and say what is left.

What stays: `main`, `de-novo`, and the phase's own branch, recovery branch and archive for as long as its tools ask for them by name. Once Phase 10 has a runner of its own, put to the owner whether `phase-9`, `phase-9-checkpoints` and `phase-9-archive` become tags, which keep all their history and leave the list of branches. The runner and the documents that name them change first.

## The owner's rules in force at the end of Phase 9
Each with its date in the evidence on `phase-9-checkpoints` (`owner-*.md`), and to be confirmed for Phase 10.
- One commit a stage on the phase's branch, in order, only when every gate has passed. (Stage 34 has two, by the owner's leave.) No pull request, merge, deployment or release without the owner's word.
- One full review a stage; early reviews only for money, capital and saves; two correction rounds; rechecks limited to the fixes.
- The builder who wrote it mends it, everything in one batch, under 30 minutes, with word at 45.
- The full suite, long play, deliberate errors and the final chain on GitHub; speed here.
- Once the chain has passed, a change of tests or records alone does not run it again: every unit test, types, lint and the new deliberate errors do, on the final version, after a script has shown that nothing else changed. Anything else that changed runs the whole chain (the owner, 25 December 2026; 9.33.48).
- Stages may overlap and several may be built at once; further sessions and GitHub are used where they help, with quality and integrity kept.
- No figure is adjusted after its result is seen. A fixed check that fails goes to the owner.
- Records are checked by script and do not fail a review; a result the checklist asks for does.
- The owner is written to in short, plain messages, with a clear recommendation beside every question.
