# Stage 34, U8: the group under every shock, and the long run (D1, D2)

READY, tests alone, on 00e854f. No source, config, hash or save version changed. Allowed by the owner in the session's chat on 26 December 2026. **One fault found in the source, since mended (last section): the game stopped.**

## D1. `packages/sim/test/group-shocks.test.ts` (16 tests, about 30 s)
- **The group**: insurer, title company, processor, agency (places half of what it sells with the insurer), community corporation; the bank's customer swaps and equipment leasing; two branches in one county. Month 52 of seed GROUP-1171.
- **Seven shocks**: storm at home; storm next door that ruins the insurer, which its state seizes; the core's provider; recession; run; fraud; consent order. Each for a month beside a twin, then all in one month.
- **The reckoning, the test's own**: every entry the twin lacks has a cause named for that shock and book, and a company not named is as in its twin to the cent; the group's loss is the sum of what each book lost itself; each account differs by those entries alone. By hand, to the cent: repairs, the insurer's claims, the core's successor, the processor's outage, the fraud.
- **Together**: those same sums once each; no entry beyond 1.1 times the parts and $100 (bound chosen after seeing the figures: the most was 4% on the allowance).
- **A storm's month with a bank's failure and a branch sale**: failed bank's place to its buyer in the county; deposits, premium and storm damage once each. As the source does it, a branch sold in the storm's month is the buyer's to repair.
- **Exits**: with the core down and the insurer seized, title company, processor and corporation send all home to the last cent, the parent has it, the group is no richer or poorer. Under the consent order all of it waits, whole, and says why. The agency's exit takes a year of refunds and is not followed to its end here.
- **Set by hand**: the storms' counties and damage (named for the month whose own draw asks for them, so saves prove them), the run's score, the order. Drawn by the seed at raised odds: provider, fraud, recession. Months are saved, loaded and compared.
- With all seven at once the board removes the chief executive the month after, so the exits are played without the consent order, and under it alone.

## D2. `probes/long-run.mts TREE seed months [capital in $M]`
Command, from `packages/sim`: `pnpm exec tsx ../../../handoff/probes/long-run.mts <tree>/denovo 1 240`. Four lines in `play.txt`. Ten years took 7 to 8 minutes here, three side by side; allow 30 to 60 for twenty on GitHub (an estimate).
- A bank with $150M in California on the supplied data opens nine lines by ordinary orders alone. Checks and figures printed: see its head. Speed is printed, never judged; only the save's size is held to its budget.
- **Tried**: on this branch 48 months of seed 1, 0 bad; seed 2 stops in month 73 (the fault). In an experiment copy with the likely repair: 120 months of seeds 1, 2 and 3, 0 bad. **Twenty years were not played, and nothing past month 73 on the branch itself for seed 2.**
- **How far the group is at work**: all nine lines at month 60. By month 84 insurer and agency are suspended in all three (financial holding company standing lost), and in seed 3 a formal agreement stops every line to month 120. In seeds 1 and 2 the others work on; the leasing contract ends about month 108.
- **Speed**, 24-month forecast: 381 to 416 ms with six or seven lines, alone on this machine; 192 ms for the standard game (`sim:run --months 40 --budgets`). Budget 150, 225 at a stage. The chain times the standard game alone, so it does not see this. A month 1.2 to 1.3 s (budget 1.5). At 120 months, three runs at once: forecast 451 to 583 ms, month 2.1 to 3.0 s; not comparable. Save 28.5 to 30.5 MB (budget 40).

## The fault: an agency suspended in mid-month with policies up for renewal stops the game
`probes/agency-report.mts TREE` shows it on invented counties: BAD on this branch and on 3f4ddab, so it is older than Stage 34. Not in `play.txt` until mended.
- `businesses/clearing.ts:292` counts the agency's customers (`survival`) before lines 299 to 302 take its authority away; `insuranceClose` counts its policies after. A policy sold twelve months before is renewed in the first and not in the second (38.50 units in month 73), and the save check refuses the books.
- Needs: a suspension after the month is locked (an examiners' report does it), policies at their anniversary, a desk otherwise at work.
- Likely repair, tried in the experiment copy alone: take the authority away before `survival`. The case and the long run then pass. No other test was run with it.

## For the reviewers, neither a fault found by a test
1. A wound-down company's last money does not go up to a holding company the Federal Reserve restricts, or while the bank is short of capital. In one game played on, $65,291 of the agency's waited some 43 months, until the bank failed. It is U4's rule as written, and the screen says why; but money going up would help the bank's parent, not harm it. The owner's to decide if it should change.
2. The $100 opening (`abl.test`): my answer is in the message of 26 December. The refusal is right; the reason is not told.

## Deliberate errors
Nine added to `probes/errors.json` (75 now), each caught by `group-shocks`. Two more were dropped: an older check stops them before this test runs.

## The fault mended (26 December 2026, allowed by the owner in the session's chat)
- `businesses/clearing.ts`, `compete`: a line no longer in force loses its authority just before its policies are asked who stays, not just after. An agency stopped by a report in mid-month ends it with the same customers as one stopped as the month opened: those whose year is over leave once.
- **Not the wider form.** Taking the authority from every line at the head of `compete` stops the game on twelve other lines after such a report: their own checks expect the month to be finished as it was locked. Left alone.
- **The other lines**: `report-after-lock.test.ts` plays 41 lines of the catalog, every one the benches open, through a month in which the examiners' worst report arrives after the lock, then two more, with a save. None stops the game. The rest (add-ons of a desk, and lines that sign another's terms) are not played on their own here.
- **Checked**: 43 related test files, no failure that d729e09 has not; `save` and `economy-game` pass; the long run's seed 2 plays 80 months, 0 bad (it stopped in month 73); `agency-report.mts` 0 bad, and now in `play.txt`. One deliberate error added (84). The fault is older than this stage: the small case stops the game on ff190407 (Stage 33 as committed) and on 3f4ddab.
- `bin/every-line.ts` is new: how each line is opened, for this test and `restart-lock`.
