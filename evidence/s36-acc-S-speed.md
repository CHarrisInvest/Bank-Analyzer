# Unit S (speed): hand-off

**The target is missed.** The 24-month forecast is about 9% faster, not a third. It will not meet 150 ms. On an idle machine I expect about 185 to 195 ms against the coordinator's 210. That is an estimate; I had no idle machine. Every result is the same to the last bit.

## Measured (machine shared throughout, load 4 to 12; main-thread CPU ms unless said)

Middle of 15 forecasts after one warm-up, base and mine turn about:

| Setting | Base | Mine |
|---|---|---|
| year-10 save, 24 live months first, 3 pairs | 197, 167, 171 (middle 171) | 153, 171, 155 (middle 155) |
| the same, wall | 209, 172, 177 | 190, 215, 165 |
| year-2 save, 96 live months first, 2 runs of base, 2 of mine (first of mine is an earlier build) | 208, 187 | 180, 175 |
| 60 forecasts in one process, 1 pair | 155 | 139 |

- One of the three pairs went the other way (167 against 171), and by wall time mine is slower in that pair and no better than even overall. Take the 9% as rough.
- `pnpm sim:run --months 120 --budgets --strict` under heavy load. Base: forecast 211, preview 240, mean month 1,257. Mine: forecast 244 (OVER), preview 268, mean month 1,913 (OVER), slowest quarter-end 4,684 (OVER). The live month's code is hardly touched, so its rise shows how loaded the machine was. These two runs cannot be compared, and mine does not show an improvement.
- The final measure has to be taken on the idle machine.

## What was changed (all in packages/sim/src), and why no result can change

The effect of each change was not separated from noise, except where a figure is given. The kernel figures are the least of 800 calls on the year-10 book, in microseconds.

1. `core/copy.ts` (new), used in `game/loop.ts` `forecastState` in place of `structuredClone`: 34 to 11 ms on a full `forecastState` in an earlier test. It keeps each object's layout, so the compiled code need not be compiled again for the copy. Same plain data, same sharing; it refuses anything else.
2. `kernels/loan-grid.ts` `liveCells`: a pass first lists the cells with a balance, then works through the list in the same order. Used in delinquency (289 to 205), loss rates (no gain), the allowance (no gain), missed interest (no gain), prepayment speeds (99 to 87), rate positions, draws and runoff. The list is made afresh by each pass and never kept.
3. `kernels/cash-flows.ts` `monthsOnTerms`, used by `bank/rate-risk.ts`: adds a runoff curve as it goes and keeps no array (current income 193 to 98). Same additions in the same order.
4. `kernels/loan-kernels.ts` `rollVintages`: joins the oldest cohorts row by row as before, then moves each array once, not row by row (121 to 83). No row reads another.
5. `core/dmath.ts`: `exp` and `expm1` use six divisions, not thirteen. Halving is exact, so r/6 is half of r/3 to the last bit. 12 million arguments compared with the base: no difference.
6. Small ones: `game/decisions/index.ts` (the month's decisions copied into an object of fixed layout, keys in the same order), `core/tick.ts` (random stream keys made when first asked for), `game/franchise.ts` (sum by product, same order), `game/lending-views.ts` (the scratch grid is emptied only where `originate` writes), `bank/rate-positions.ts` (a deposit line known by number, not by its name).

No cache is kept from one pass to another, so nothing can go stale. The scratch grid of `lending-views` was there before; its shorter emptying relies on `originate` writing the first bucket only, and a test fails if it does not hold.

## Checks

- Complete forecast output, saves and four live months, by the bits, on three games (standard at month 24 and 120, a holding company at 36), and every business line at work (`lines.txt`, 46 lines): all equal to the base (`diff -r ref mine1`). One loop header in `copy.ts` was rewritten for eslint during that run; afterwards the forecast digests and the first live month were checked again on the three games: same.
- State hash at 24 months a6683bd91722f854, at 120 months 51a5881f26086403.
- New `packages/sim/test/quick-kernels.test.ts`, 11 tests. Six deliberate faults were tried: four were caught at once, one after the test was strengthened, and one changes no result (going on with an empty product in the allowance).
- 48 test files of what was touched and its neighbours, 678 tests, all passed, with `save.test.ts` and `economy-game.test.ts` passing on their pins as they stood. List: `tests.txt`; output: `tests.out`.
- Typecheck of `@denovo/sim` and eslint on the changed files: clean. The whole suite, the browser tests and `pnpm verify` were not run.

## Why it stops here

- The time is spread over about 1,500 functions. The largest single one is 5% (`addLifetimeLosses`), and that is arithmetic that must be done.
- By file and phase: credit 19%, the monthly valuation and business lines 19%, decisions 10%, the counties 7%. The valuation is part of the forecast's output each month, so it cannot be left out.
- In a profile of 24 forecasts after 96 live months, 28% of the time was in functions not yet fully compiled, and roughly 15% looked like the compiler's own work on the main thread (about 1,000 compilations). That share is read from unnamed native frames, so it is approximate.
- What I still see is worth 0.5 to 2% each: repeated scans of the loan grid (about 9 `loanBalances` a month), the rate positions made a second time for the quarter's tax outlook, the arrays of `payingAt`. Together perhaps 5 to 8%, which would not reach 150 either.

## For the coordinator or the owner

The strict budget will still fail at acceptance. The courses I see: a larger change to how a forecast is played (a stage of its own), or the owner's decision on the budget or on what a forecast shows each month. I changed neither.

## Not done

The live month (second in order): profiled only. At year 10 garbage collection is 13%, `totalRights` in `industry/state.ts` 8% with what it calls, `layout` in `markets/loan-transfers.ts` 4%. Nothing there was changed.

## Decisions by default

- The small changes of item 6 were kept, though none was shown to pay alone. The other course is to drop them for a smaller diff; items 1 to 4 do not depend on them.

Faults found in the game: none.
