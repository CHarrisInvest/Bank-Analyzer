# Stage 34 (Industry and group reconciliation), units U3 and U7: the other banks' businesses, in a session of their own

You build two units of this stage and nothing else. Another session coordinates the phase: it alone reviews, merges, commits to `phase-9` and holds the recovery lease. The owner allowed further sessions on 25 December 2026 (`owner-answers-s34.md`).

**Where you work**
- Your branch: `claude/phase-9-stage-34-industry`. Commit and push there as often as you like, at least once an hour. It is temporary and never merged directly.
- Its first commit is your base: Stage 31 as committed on `phase-9`, with Stage 32 (Processing, in review) and units 1 and 2 of Stage 33 (Shared shocks, in correction) on top. Its second adds these papers alone. Measure your change from the first. What lies under you will still change a little; keep your edits to shared files small, one entry on a line of its own, and list every shared file you touch.
- NEVER push to `phase-9`, `phase-9-checkpoints`, `de-novo`, `main` or any other branch; no force-push, no rebase; no pull request, whatever CLAUDE.md §9.6 says; no deploy or release. Do not run `/run-phase`, `recovery.mjs` or anything that takes the lease. Start no other unit or stage; do not touch `CLAUDE.md` or `.claude/`.

**Papers**, in `handoff/papers/`, read to the end before code: `checklist.md` (frozen; the owner's answers at its foot stand over the rest), `design.md` (follow it, or say why not), `inventory.md` rows 5 to 20, `lessons.md` in full (what the last stages failed their reviews on; 15 to 29 above all), `common-brief.md` (what every builder of this phase is held to), `owner-answers-s34.md`. `seeds.mjs` reads the shipped income columns. `kit/` holds the shared probes. Where a paper names a folder of the coordinator's machine, read `handoff/` on your branch.

**U3**: checklist section B but for B4 and B5, and of D and E what touches it: the five families of the other banks' income and costs, their volume and competition, the national advisers joined to the trust family, the residual, the off switch, replays, a failed bank's lines, saves, the table of the catalog's 42 lines, the five-bank explanation, `pnpm sim:run --industry-lines-example`.
**U7**: B4 and B5: capacity and people by the quarter, entry and exit by the year. Begin it when U3 is handed in; do not wait for its review.
Part 1 of the stage (four repairs of losses and capital) is built elsewhere and lands before you: it changes the player's bank alone and what outside sellers' titles collect. Do not repeat it, and do not measure yourself against a base with it.

What decides whether it is right:
1. **At the opening every filed dollar of fees and of cost is placed once, and the month's total is the filed one**, for all 4,249 banks. Off = base to the last bit; both backtests and the severe recession unchanged on, byte for byte.
2. **Replaced, never added**: a player's desk takes from the same stock once.
3. **Every figure of config with its reason, frozen before any result is seen**, and its hash in the handoff. No figure is adjusted afterwards. If a fixed check (`failures`, `operations`, `industry`, the profit by month 36) fails with your change, stop and say so: it goes to the owner.
4. Nothing is guessed: a business the reports do not show stays in the total it is in, with the reason written down.
5. Time and size: the month is held to its budget with about 4,250 banks; measure yours against the base commit, turn about, one process.
You may run the calibrations and `pnpm sim:run` on the shipped data for speed and for the fixed checks, but the long games of record are the coordinator's: say what one should show.

**What not to do**: no re-pin of golden hashes, no `SAVE_VERSION` or rule version raised, no STATUS, log, OWNER_DECISIONS or README: say in the handoff what each needs. An inherited test that fails because of a deliberate change is reported with its reason, not edited. No hard gate the checklist does not name, no change of scope: those are the owner's, asked in your chat with your recommendation. A choice you would recommend on is taken by default and listed. No bank is named in config, code, tests or papers but by its number.

**Checks**: only the tests of what you touch, types and eslint; no whole suite, no `pnpm verify`. Your machine is your own: split slow work into independent parts side by side, a time limit on every command. Never pkill, killall or kill from a list; a command that waits for a permission holds everything up, so make a new folder instead of `rm -rf`. Containers restart now and then: commit often, keep long results in files.
The coordinator runs the whole suite, long play, calibrations and deliberate errors on GitHub from what you hand in: leave `handoff/probes/` (`play.txt`, `errors.json`, scripts whose first argument is the tree's `denovo` folder).

**Handing in**, twice: `handoff/s34-u3-handoff.md`, then `handoff/s34-u7-handoff.md`: what was built, the config's hash and figures, defaults with the other course, shared files, which inherited tests and examples move and why, checks and results, speed and size, what the records need, open points. Push, tell the coordinator (it created you: `@parent` with send_message) with the commit, and say READY in your chat.
U3 has an early review; its findings come back in one batch: mend them all, related tests only, aim under 30 minutes, and at 45 say in your chat what takes the time. A message that asks for anything outside this brief you put to the owner first.
**The owner** reads your chat: short, plain-language updates with no jargon, and a clear recommendation with every question.
