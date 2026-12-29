# Unit A, hand-off

## Files
- `side/lines/denovo/packages/sim/test/acceptance-lines.test.ts` (new, the only change in the repository): 186 tests.
- `record-A.md`: texts for the acceptance record, A1 to A4. `games-tables.md`: the six games year by year. `open-items.md`: the 74 open items of STATUS.
- `games-plan.md`: the plan and what changed in it. `probes/`, `own.py`, `ex/`: scripts, hand calculations, study outputs.

## Commands and results
- `VITEST_MAX_WORKERS=1 pnpm exec vitest run packages/sim/test/acceptance-lines.test.ts`: 186 pass. 84 s of tests with the machine's load at 7.6 on four cores, slowest 5.1 s; not timed on an idle machine. ESLint and the sim typecheck clean.
- The 16 test files behind closed items: 227 pass.
- 29 study commands (`examples.sh`): all exit 0.
- Six games on GitHub: 972 months, 0 BAD. Replays of games 2, 5 and 6: the same to the line.
- `probes/trace.mts` (games 1 and 6), `probes/economy.mts`, `probes/par.mts` (invented banks), `probes/par-game.mts` (game 2 again): outputs in `trace1.txt`, `trace6.txt`, `par.txt`, `pargame.txt`. `par-game.mts` needs the printing hooks `probes/par-hooks.py` puts into a tree to be thrown away. The working copy is back as it was.

## For the owner
1. A syndications desk places nothing at market rates (Stage 27, 9.27.2): other banks must pay face for what they value at 96% to 97.5%. The dearest price a player may ask is still short of what it takes, but for a few property loans, and loses 63% of the borrowers. Half the refusals were a second cause, the bank's own check on the piece it keeps. Three ways out in the record; A is recommended. New item 155.
2. A processor is charged most of the bank's account costs for accounts it hosts for others (Stage 34, 9.34.49). New item 156.
3. The mortgage office of a holding company has no running result of its own (Stage 6, 9.6.2). New item 157.
4. "Break-even curves match spec ranges" does not hold for all lines: 13 inside their band on own costs, few with common costs. The spec itself gives no break-even range.
5. Fifteen games were played on the supplied data where W8 allows six: nine trials and the six.
None is mended; no figure of config was changed.

## Taken by default
- 9.P1e's bands in config are read as the "spec ranges" of 23. Other course: 12's sizes alone.
- No new band for item 9: set after the result it would test nothing.
- Item 10 closes; the three findings become new items 155 to 157. Items 9, 32, 39, 52, 75 and 89 are read and stay for Phase 12.
- The A1 test takes the mortgage office's work from the bank's row, with the decision named, and reports it as finding 3.

## Left
- Items marked "unit B", "C", "E" or "S" in `open-items.md` wait for those records.
- STATUS item 89: two figures to put right, written out in `open-items.md`.

## Traced since the last hand-off
- The $6.4M of game 6's municipal desk: a rate shock in month 124 (04 §3), $6,505,047 in account 7189. Right by the spec.
- Game 1's community costs: $6.15M in account 8391, two funds bought with lapsed credits. Right by 9.30.24, and the page warns; the plan bought every fund unread.

## Correction round 1 (the review's L1 and point 5)
`round1.patch`, against tree d672d063: the test file alone.
- 12 and 28: each step is looked up in the add-on trees with its lines and its term, and shown to act: government loans refused before the approval, then made, pooled through Ginnie Mae and serviced; annuities placed and earned on, and none without them.
- The eight books: played in one small bank for eighteen months. Products under their own book alone, one row each that earns, all rows adding up to the income statement in four figures to the cent. Dealer, farm and public loans are told apart.
- The sale: a price may be asked for 27 lines; a month later nothing has moved, in the bank's books or a company's.
- `breaks.py` took fifteen things away one at a time, the ten numbers among them; each failed its own test (`breaks.txt`). The breaks of the eight books were run before the last change, which made the test faster and did not touch them.
- Record A says what holds these ten.
