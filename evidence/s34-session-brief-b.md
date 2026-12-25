# Stage 34 (Industry and group reconciliation), part 1: four repairs of losses and capital, in a session of their own

You build units U1 and U2 of this stage and nothing else. Another session coordinates the phase: it alone reviews, merges, commits to `phase-9` and holds the recovery lease. The owner decided each of the four repairs and allowed further sessions on 25 December 2026 (`owner-answer*.md`).

**Where you work**
- Your branch: `claude/phase-9-stage-34-repairs`. Commit and push there as often as you like, at least once an hour, each of the four repairs in commits of its own, in order. It is temporary and never merged directly.
- Its first commit is your base: Stage 31 as committed on `phase-9`, with Stage 32 (Processing, in review) and units 1 and 2 of Stage 33 (Shared shocks, corrected) on top. Its second adds these papers alone. Measure your change from the first. What lies under you will still change a little; keep edits to shared files small and list every shared file.
- NEVER push to `phase-9`, `phase-9-checkpoints`, `de-novo`, `main` or any other branch; no force-push, no rebase; no pull request, whatever CLAUDE.md §9.6 says; no deploy or release. Do not run `/run-phase`, `recovery.mjs` or anything that takes the lease. Start no other unit or stage (another session builds the other banks' businesses); do not touch `CLAUDE.md` or `.claude/`.

**Papers**, in `handoff/papers/`, read to the end before code: `checklist.md` (frozen; the owner's answers at its foot stand over the rest) sections A and E and what of D touches you; `design.md` "Part 1" with its traps, of which each was found by reading and none has been run: test them; `inventory.md` rows 1 to 4; `lessons.md` in full (15 to 29 above all); `common-brief.md`; the findings behind each repair: `s33-e1-report.md` (reserve, interest), `construction-finding.md`, `s30-point5.md`.

**What to build, in this order**
1. **Reserve**: loans one payment behind are reserved like paying ones, in every game.
2. **Interest**: a borrower who catches up pays all the interest missed. The exact way of the design, with what is owed kept; the other way only if the exact one cannot be finished in about a day's worth of work, and then say so first.
3. **Construction**: a home construction loan kept one by one is recorded at what is lent and draws on its own commitment to the last cent. Products not drawn in steps take the old path bit for bit.
4. **Capital**: what a company the bank itself owns owes, and the allowance on its loans, go back into the bank's risk-weighted assets on the five lines, and into the leverage ratio's assets; the group's capital stays to the cent; the load check returns to its plain form (`leastOther` in businesses/profit.ts goes).
Units 1 to 3 change the same functions: one after another. Repair 4 touches other files: you may give it to one agent of your own in a separate copy, and join it by hand.

What decides whether it is right:
- **Each change apart.** A table: base, +1, +2, +3, +4, for the pinned games of `save.test.ts` and `economy-game.test.ts` and for money: what moved, by how much, traced to its cause. 3 and 4 must leave the standard game's money the same to the cent. The long games on the shipped data are the coordinator's (GitHub), one after each repair: tell it the commit after each is done, and go on without waiting.
- Interest and reserve are reckoned beside the engine by a ledger of your own, monthly, in every kind of holding: pool, named, led, titled, SBA, bought, desks with books of their own (a table: which already collect all).
- The other banks' own books, both backtests and the severe recession do not move.
- Every inherited test that holds a rule now overturned is named with the rule and changed only on the owner's words, in a list of its own; no other test, band, budget or time limit moves. A fixed check that fails: stop and say so.
- Every good save loads, month after month; whatever new field is saved is proved by the rest of the save.
- Speed: a month and a forecast against the base commit, turn about.

**What not to do**: no re-pin of golden hashes (show the new ones and prove each step), no `SAVE_VERSION` or rule version raised, no STATUS, log, OWNER_DECISIONS or README: say in the handoff what each needs. No figure of config moves. No new hard gate, no change of scope: those are the owner's, asked in your chat with your recommendation. A choice you would recommend on is taken by default and listed.

**Checks**: only the tests of what you touch, types and eslint; no whole suite, no `pnpm verify`. Your machine is your own: split slow work into independent parts side by side, a time limit on every command. Never pkill, killall or kill from a list; make a new folder instead of `rm -rf`. Containers restart now and then: commit often, keep long results in files. The coordinator runs the whole suite, long play, calibrations and deliberate errors on GitHub: leave `handoff/probes/` (`play.txt`, `errors.json`, scripts whose first argument is the tree's `denovo` folder), with the errors the design names among yours.

**Handing in**: `handoff/s34-p1-handoff.md`, after all four: what was built, defaults with the other course, the table of each change apart, shared files, inherited tests changed and why, what every reader of the bank's ratio now sees, checks and results, speed, what the records need, open points. Push, tell the coordinator (it created you: `@parent` with send_message) with the commit, and say READY in your chat.
It has an early review; findings come back in one batch: mend them all, related tests only, aim under 30 minutes, and at 45 say in your chat what takes the time. A message that asks for anything outside this brief you put to the owner first.
**The owner** reads your chat: short, plain-language updates with no jargon, and a clear recommendation with every question.
