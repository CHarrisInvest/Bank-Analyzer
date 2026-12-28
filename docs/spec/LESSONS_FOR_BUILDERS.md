# Lessons for builders and reviewers

Gathered from the reviews of Phase 9, Stages 28 to 34, as they were given to every builder and reviewer. The numbers are cited in the papers of those stages. Tools and folders named here are in [the tools](RUNNING_A_PHASE_TOOLS.md).

# Lessons for every builder (from the reviews so far)

Before you hand over, do these yourself; a reviewer will.
1. Orders in pairs. For every order your line accepts, give it and then each other order the same case or entity can take in the same month
   (runoff, conversion, restart, renewal, funding, advance, distribution), and save, load, make the forecast packet and continue identically.
2. Random play. A few hundred bank-months on invented banks with random orders, every invariant on, a save and reload each month,
   without steering around any sequence that fails.
3. Mutations. Break about twenty key lines one at a time in a scratch copy (limits, dates, rounding, signs, guards at settlement, the last
   unit of a balance) and show that a test fails for each.
4. New accounts reach every reader: statements, tax-equivalent income and margin (game/reporting.ts, 20 §2.1), earning assets, RWA, CBLR,
   liquidity, rate positions, EVE, HC reports, profit attribution, entity validation.
5. Saved fields. Whatever a saved record holds is checked against what the rest of the save can prove. Alter each field and load.
6. New accounts go before 2377 in coa.json: an inherited test holds 2377 and 7187 as the chart's last.
7. A hard gate the spec's table does not name is the owner's to add (CLAUDE §2.9). Follow the table's words.
8. Every judgment figure has its reason in the config's source text, study points and small conventions included.
9. Do not change inherited lines beyond what your unit needs. Report faults found there.
10. Experiment copies. Never copy, link or install into another tree's `node_modules`: copy the source without any `node_modules`, then run
    `pnpm install --offline --frozen-lockfile` inside your copy. A reviewer's copy once re-linked the main checkout's tools through itself.
    Afterwards check that nothing under the main `denovo/node_modules` points into the scratch folder.
11. `CLAUDE.md` and `.claude/` are not edited in a stage; the recovery tool does not carry them. Notes for later sessions go in STATUS's handoff.

Stopping processes. Never `pkill`, `killall`, or pass `kill` a list you computed. Put a time limit on a run when you start it (`timeout 300 …`) and let it end. If you must stop one, stop the single process you started, by the id its
start printed, after looking at that id with `ps -p`. On 24 December 2026 a computed list ended every process on the machine.

12. Full suites run on GitHub (the owner, 24 December 2026). Do NOT run the whole Vitest suite or all the inherited examples here. Run the tests of what you changed and of its neighbours, typecheck, and eslint on changed files. When you hand
    over, the coordinator puts your version on the temporary checks branch (all tests in eight parts, lint, types, every example beside the base) and everyone uses that result; a reviewer is given it for the exact version under review. If it
    fails, the version is not handed on. Examples you expect to change: name them, with why.
13. Records are checked by `tools/records.py ROOT STAGE [outputs]` (links, decision rows, files named, blanks, figures against the runs). A record's error is corrected, and does not fail a review. A result the checklist asks for does: a study
    left out or wrong is a finding like any other. The script cannot tell whether a cited row says what is claimed: open it.
14. Shared tools, in `the coordinator's scratch folder/tools/kit/`. `probe.mts`: `sound` (save, load, packet, identical continuation), `pairs` (every order alone and beside every other, both ways round, from saves you name: always include the
    first, second and third month of the line's life, a suspended, a winding-down and a closed one), `random` (seeded play with your own reckoning each month), `altered` (which changed fields a load still accepts). `mutate.py` breaks one line at
    a time in an experiment copy and puts it back. `known.mts` and `try-insurer.mts` show their use (`pnpm exec tsx FILE TREE` from `packages/sim`, with a `timeout`). Use them instead of writing your own. A builder runs all four before
    handing over; a reviewer runs `pairs` and `random` with orders and seeds of its own, and still does its arithmetic by its own script. End a script with `process.exit(0)`.
15. Long random play and runs of deliberate errors go to GitHub too (the owner, 24 December 2026). Hand over a folder of probes with the code: `play.txt`, one line for each run ("script.mts args"; a script is started from `packages/sim` with the path of
    the tree's `denovo` as its first argument, imports `./probe.mts`, loads the engine by that path, takes a seed or a part from its arguments, prints PAIRS / PLAY / BAD lines and ends with process.exit); and `errors.json`, the list `mutate.py` reads, each
    with the test files that should catch it. The coordinator runs them beside the full suite, four play and six error machines at once. Here, run each script once for a minute to see that it works, and no more. `tools/kit/try-insurer.mts` is a pattern.
16. Corrections (the owner, 24 December 2026): the builder who wrote the unit makes them, all the findings of a review in one batch, running only the tests of the faults and of what they touch, typecheck and eslint; one test for each fault shown to fail
    without its repair; the full suite once at the end, on GitHub. The aim is under 30 minutes; at 45 the owner is told what takes the time.
17. (Coordinator) The record's lists are append-only, as the evidence is: never reword an entry already saved, add a correction after it.
19. (Coordinator) At a stage's end the record is saved as DONE, and that save seen to pass, before it is moved on to the next stage; `lastApprovedStage` is the stage itself at DONE; `completedUnits` is filled as units pass.
20. A study's shared costs are measured over months of a line AT WORK, by a rule for choosing them written before the run. It went wrong in Stages 29 and 30 in the same way.
21. A probe takes the tree's path as its FIRST argument and has no path of its own in it: on GitHub /home/user does not exist. Try each script once exactly as `play.txt` calls it.
22. (25 December 2026) A study's shared costs are never a flat sum somebody wrote down. They are measured on the line's own example at work, by revenue and by risk weight, with the function of `bin/capital-markets.ts` (`wouldShare`), and a test holds that the study prints both. Wrong in Stages 29, 30 and 31, three ways. The coordinator opens the study and asks where the figure comes from before any full review begins.
23. (25 December 2026) What is accepted when signed is what settlement does, or it is refused at signing. Four faults in Stage 30 and three in Stage 31 were of this kind. One table in the tests: every state of the line's company (setting up, at work, first bill unpaid, suspended for each cause, winding down, wound down) by every order (capital a cent under, at and over; advance; dividend; restart; exit), signed, played through the month, saved and loaded; and every cure an event names is possible. Two orders of one month that undo each other are refused, whichever comes second.
24. (25 December 2026) No table that serves another purpose is taken for a list of all states, counties or products: the foreclosure table lacks MP, AS, FM, MH and PW, which 15 supplied counties are in. Play an office there.
25. (25 December 2026) A test named for a rule is shown to fail when that rule alone is taken out. Two tests passed for another reason (Stage 31, a refused license; Stage 30, the bars on the bank's own state).
26. (25 December 2026) Every total a screen gives of loans, deposits or losses includes the new line, by a test against the ledger (`community-totals.test.ts` is the pattern); a new line's holdings join it.
27. (25 December 2026) Every kind of holding a rule touches has a test: the bank's own, led, titled, SBA, held one by one, in a desk's own book. Stage 33 was right in all and tested in some.
28. (25 December 2026) An inherited rule a new stage makes show is reported with its size and left alone; it goes to the owner, never into the stage, where "off = base" would be lost.
29. (25 December 2026) A test's report (`.vitest/`) or any other file a tool leaves in the tree stops the recovery tool's saves: look at `git status` before handing over.
30. (25 December 2026) A line of long play is judged on GitHub by its exit code and by lines that begin with BAD: a script says a failure in such a line, or ends with a code other than 0, and prints one line of what it played that begins with PLAY. One of Stage 29 told its failures in the middle of a line, and would not have been heard; its 30 lines were played again.
31. (28 December 2026) A mend is checked first for what it may itself have broken: in three of the four pieces of Stage 36’s first part the second review found its fault there. The last mend takes away rather than adds.
32. (28 December 2026) An older fault met beside the work is named with how to show it and goes to the owner in one list; on the owner’s word it becomes a row of the checklist, never a silent extra.
33. (28 December 2026) A builder’s random play against a model of the rule, kept beside the game, finds what tests by hand do not: one sound save refused in 5,300 months.
34. (28 December 2026) Never point a cleaning command at a path under `/dev`, `/proc` or `/tmp` itself.
