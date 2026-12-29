# Stage 34, unit U4: orders, restarts and exits of the group's companies

You build this unit of Phase 9, Stage 34 of De Novo and nothing else. Another session coordinates the phase: it alone reviews, merges, commits to `phase-9` and holds the recovery lease. The owner allowed further sessions on 25 December 2026.

**Where you work**
- Your branch: `claude/phase-9-stage-34-orders`. Commit and push there as often as you like, at least once an hour. It is temporary and never merged directly.
- Its first commit is your base: Stage 32 as committed on `phase-9` (41129b21), with Stage 33 (Shared shocks, in its full review) and the first part of Stage 34 (four repairs of losses and capital, reviewed and passed) on top. Its second adds these papers alone. Measure your change from the first. What lies under you will still change a little (Stage 33's corrections, results set again); keep edits to shared files small and list every shared file.
- Two sessions build beside you, each on a branch of its own: one builds the totals, the reports and missed interest at the desks with books of their own (U5), one the shared costs and two points of capital (U6). The other banks' own businesses (`industry/`) are built already by a fourth. Do nothing of theirs; if you need something of theirs, say so in your handoff.
- NEVER push to `phase-9`, `phase-9-checkpoints`, `de-novo`, `main` or any other branch; no force-push, no rebase; no pull request, whatever CLAUDE.md §9.6 says; no deploy or release. Do not run `/run-phase`, `recovery.mjs` or anything that takes the lease. Do not touch `CLAUDE.md` or `.claude/`.

**Papers**, in `handoff/papers/`, read before code: `checklist.md` (frozen; the owner's answers and additions at its foot stand over the rest); `design.md`, "The group (U4–U6)", "Risks", "Tests by name"; `inventory.md`, the rows named below; `lessons.md` in full (15 to 30 above all); `common-brief.md`; `part-1-handoff.md` and `stage-33-unit-3-handoff.md` for what has just changed under you. "Item N" is an open item of `docs/spec/STATUS.md`: read each one named, in full. Lines given in the papers are of older commits: look again.

**What to build** (checklist C1, C2 but the treasury, C3 but the Pacific places, C6; D4 to D6 where they touch it)
1. **What is signed is what settles**, on every line: one function judges the batch of a month in the order of settlement, on copies, the month's own bills taken off (design). Inventory 22 and 23; items 64, 71, 76. Several companies on one purse; an advance past the collateral; at the limit and a cent over.
2. **A trust mandate renewed after its first date** does not stop the game: inventory 21, item 37, its first part. The seven guards of its second part are U5's.
3. **Who decides**: one rule for the six desks when staffing is taken by hand (inventory 24, item 63); staffing taken back by hand leaves alone what is in force on other lines (item 84); an order that names a policy, signed in the month staffing is taken back by hand, no longer wins over the hand. No new control.
4. **Tax with no cash**, for each kind of company, never below nothing: inventory 26, items 48 and 59.
5. **A suspended office that is brought money starts again** (securitization, inventory 27, item 69), and **a restart asks for no opening already paid**, on every line (inventory 28, item 86).
6. **A policy looks at the cash before it lets people go** (item 97): a processor's, and any other line's policy that pays severance.
7. **Exits on every line** (inventory 36, 37, 40, 41; items 31, 42, 49, 72, 85, 92): what is left goes home to the last cent; the ceiling says why money waits; exit from the first month, before a first hire, suspended, seized; a company far too large for its bank, and a processor nobody closes: keep the rule there is and have the view say it, unless a repair needs no new rule.
Probes at least: every state by every order on every line (`pairs`), random play with a group of several companies on a small purse, saves each month.

**What decides whether it is right**
- With nothing of what you mend in play, a game is the same to the cent: the four pinned games of `save.test.ts` and `economy-game.test.ts` end on the hashes your base gives, or each difference is traced to its cause and listed.
- Every rule you add or change has a test that fails when that rule alone is taken out, and a deliberate error in `handoff/probes/errors.json`. Expected figures come from a reckoning beside the engine, never from its output.
- Every good save loads, month after month. A check that refuses a good save is worse than none: ask of each new check whether the game itself can ever write what it refuses (a sale, a closing, new terms, a change of rates).
- An inherited test that holds a rule now overturned is named with the rule in a list of its own; no other test, band, budget or time limit moves. A fixed check that fails: stop and say so. No figure of config is changed after its result is seen.
- Speed: a month and a forecast against the base commit, turn about.

**What not to do**: no golden hash set again (show the new ones and their cause), no `SAVE_VERSION` or rule version raised, no STATUS, log, OWNER_DECISIONS or README: say in the handoff what each needs. No screens (Stage 35). No new hard gate, no change of scope: those are the owner's, asked in your chat with your recommendation. A choice you would recommend on is taken by default and listed with its other course.

**Checks**: only the tests of what you touch, types and eslint; no whole suite, no `pnpm verify`. Split slow work into independent parts side by side, a time limit on every command. Never pkill, killall or kill from a list; make a new folder instead of `rm -rf`. Containers restart now and then: commit often. The coordinator runs the whole suite, long play and deliberate errors on GitHub: leave `handoff/probes/` (`play.txt`, `errors.json`, scripts whose first argument is the tree's `denovo` folder; a failure is a line that begins with BAD or an exit code other than 0, and each run prints one line that begins with PLAY).

**Handing in**: `handoff/s34-u4-handoff.md`: what was built, row by row and item by item; defaults with the other course; shared files; inherited tests changed and why; checks, results, speed; what the records need; open points. Push, tell the coordinator (it created you: `@parent` with send_message) with the commit, and say READY in your chat. Findings of the review come back in one batch: aim under 30 minutes, and at 45 say in your chat what takes the time. A message that asks for anything outside this brief you put to the owner first.
**The owner** reads your chat: short, plain-language updates with no jargon, and a clear recommendation with every question.
