# Unit C handoff — loss, fixed team, the cycle, exit, views, forecast (IDs 32 and 33), Stage 28

Work is in `/tmp/claude-0/s/672673455311/scratchpad/side/c`. Everything against unit B's tree (identical to the main checkout when I compared): `s28/c1-src.diff` (`patch -p2` from `denovo/`; a dry run applies cleanly to unit B's tree).
Design: `s28/design.md`, "Loss, cycle, exit and study", checklist map, defaults 9.28.27 to 32. README text, ready to paste: `s28/c1-readme.md`. Nothing committed, nothing re-pinned, no version raised.

## Scope, point by point
| # | Done | Evidence |
|---|---|---|
| 1. C1 cycle | One bank in two copies: its economy as it goes, and the same with the chance of a recession put near certainty, so the game draws the recession itself. Clients, signed deals, fees, spreads, idle quarters side by side; the flows alone against hand figures | `capital-markets-cycle` 1 to 3; `cycle` in the example |
| 2. C2 loss | Rates two points up and spreads doubled on what is left: price coupon by coupon, marked once, through the line, capital, risk weights and economic value (department); own equity, net capital and group capital, bank untouched (ID 32). Shares can go to nothing. **An issuer can now fail** (below). **N8 closed**: the group is retested with the closing on the subsidiary's books | cycle 4 to 8. The 5% test at the cent, liquidity and rate positions stay in unit A's `capital-markets-books` |
| 3. C3 team | Floor with no client at appendix B's pay, payout on top, three (six) places, a queue, sales that hold places | cycle 9, 10 |
| 4. C4 study | `capital-markets-economics.ts` and an independent worksheet. All 2,916 cases agree; the month runner earns the same flows | `capital-markets-study` (10 tests), example, `c1-readme.md` |
| 5. D4 exit | Intake, book, sales in hand, severance once, valuation, partner comparison, no buyer, no early proceeds. **A wound-down subsidiary's money comes home** | `capital-markets-exit` (10 tests) |
| 6. D5 views | Month, quarter, year to date, year and trailing, under both allocations, for each line and entity: desk closes added up in the test against the line, the statements, cash, equity and the group | `capital-markets-views` 1 to 3 |
| 7. D7 forecast | No client, no failure, book and sales run on to the end, worker's copy equal, nothing mutated, applied beside draft, a run in progress, a bank that fails inside the horizon | views 4 to 9. A fan of 50 paths with a live desk changes nothing (probe `c1-p8.mts`) |
| 8. FHC standing | Fixed, see below | `fhc-standing` (3 tests), no business line |
| 9. Example | All of it, 27 KB, about 20 seconds | `s28/c1-example.json` |

### Issuer failure
W8 odds a year: 2 in 10,000 general obligations, 1 in 1,000 revenue bonds, 5 in 1,000 companies, times credit stress; recovery 60%, 40%, shares nothing. In config with reasons before the first run (`c1-config.sha256`, 23:20 UTC). No frozen figure changed: only the two `failure` blocks and their sentences in `source` were added.
The position goes that month for what is left, with no coupon. Its draw has its own generator (credit entity 22), so no client, order or sale of units A and B moved.

### Money left in a wound-down subsidiary
What the rules say: 9.17.4 bans distributions to protect net capital and segregation, and names no end to it. `settle.ts` lets no subsidiary in runoff take any order but equity for arrears (9.16.18). So the money of **every** wound-down subsidiary stays in it today (swap office, leasing, agency, mortgage office, ID 27).
For IDs 32 and 33 only: once the desk is discharged, or was never opened, a voted `distribute` order sends home cash over the tax owed, earnings first and then paid-in capital. The other lines are unchanged; the coordinator may want the same for them.
While the bank is short of capital the board refuses it, like every entity order (9.28.29). That is the one case where the parent might need the money most: a choice to look at.

### FHC standing
`standingSteps` (`game/month/organization.ts`) holds the lines that read the standing, unchanged, and runs in the same reports phase after the regulatory calendar's own report step (`month/index.ts`). An action raised by a finding past due then restricts the same month. In a financial holding company's game the standing's alert now stands after the calendar's; a game with no FHC is the same (pins below).

## Study results and misses
Table and reasons in `c1-readme.md`. In short, on the desk's own costs:
- **Municipal, base ($10M, 70 bp, 15% unsold)**: $36,954 an issue against $1,410,000 a year needs 39 issues; one team closes 36. No break-even, by $80,000 a year. $3M issues never pay.
- 246 of 486 cases break even within a team's reach: 132 inside $200M to $600M, 114 above it (two and three bankers, or thin spreads). 77 are paid back: 16 inside 24 to 84 months, 60 sooner, 1 later.
- **Investment bank, base (nine mandates)**: breaks even at nine, $4.50M of fees, inside the band; the year then leaves $163,000 and a ramp of over $2M is not repaid in ten years.
- All 486 break even within reach: 288 inside $3M to $8M, 198 above (mostly three bankers). 108 are paid back: 54 inside the band, 54 sooner (18 mandates a year at full fees or better).
- No adverse case is paid back in either line.
- With the bank's shared costs ($70,648 a month by revenue, $68,710 by risk weight on the example's small bank): 189 and 192 break even, 56 paid back under each. A subsidiary is given no shared costs (9.17.9), so ID 32's three columns are one.
- Same break-even at $1B or $3B as above the advised size. At $1B the house limits leave room for fewer large issues.
Payback misses cluster because the setup and ramp are small beside a year that pays and never covered by one that does not. Nothing was tuned.

## Unit B's review findings 1 to 3 (`rB-report.md`)
1. `investment-bank.test.ts`: shares signed first, then bonds, and then more shares, each at the cent.
2. `investment-bank-authority.test.ts`: in a month both desks close and hear of clients, orders and clients are drawn again in the test from generators 18 to 21, each desk's own. `investment-bank-guards.test.ts`: an order naming another kind, or none, is refused as it is given.
   All four mutations are now killed (`c1-mut-b.log`).
3. Checked by hand: nine mandates all done pay $5.774M; with 85% of placements placed and six sales in ten closed, $4.501M. Payout of 30% and $1.584M of pay with loading are 57% and 65% of those. Both sentences of `source` corrected. Every other key of the file is unchanged (same hash without `source`).

## Decisions, with the other course
Rows 9.28.27 to 32 of `design.md`.

## Hand calculations
`s28/c1-hand.py` (Decimal, constants typed from the config text) against `c1-example.json`: 21 figures of the three losses and the severance, 0 differences; closing contributions and break-evens by hand beside the study's. The tests carry their own sums.

## Files of units A and B, and inherited code, that I edited
| File | Reason |
|---|---|
| config `capital-markets.json`, `investment-bank.json`, `capital-markets.ts`, `investment-bank.ts` | `failure`; the 1% to 3% of advice became `ADVICE_FEES`, read by the study |
| `capital-markets-book.ts` | `fails`, recovery, `Sale` type; `part`: a share of an issue in whole denominations no longer loses one to the last bit of a product (0.7 of $25M gave one bond short) |
| `capital-markets.ts` | `luck`, group retest, message, validation |
| `investment-bank.ts` | `kindActivity` exported |
| `settle.ts` (inherited) | `homeward`, `groupStands`; `permitted` and `apply` ask `homeward` |
| `entity-validation.ts` (inherited) | the same order in a save |
| `selectors.ts` (inherited) | ceiling of a closed subsidiary, valuation, guidance |
| `month/parts.ts`, `month/business.ts`, `month/organization.ts`, `month/index.ts` | generator 22; FHC standing |
| `bin/capital-markets.ts`, `bin/investment-bank.ts`, `bin/run.ts` | example. The three entries keep their `signed` deal; months are shorter rows and `health` has no monthly list |
| test `capital-markets-authority` (unit A's, this stage) | it said a closed subsidiary may distribute nothing; now it checks advance and capital only |
No inherited test was edited.

## Limits
- Random play is on invented banks with odds of failure raised to 90% a year. With the frozen odds a failure is rare.
- Whether an issuer failed is bounded in a save (`luck` between 0 and 1), not drawn again, like the other draws.
- The study leaves issuer failures out: under a tenth of a basis point of par.
- The group retest costs a trial close in a month a subsidiary signs or an investment bank holds securities (0.25 ms on the example's bank).
- Valuation is of the last twelve closes; securities held are no part of it.
- Not done: W13 timing, browser tests, any game on the supplied data, re-pin, README, STATUS, log, OWNER_DECISIONS (integration).

## Tests and exits
| Check | Result |
|---|---|
| Full Vitest, two halves (`c1-all-1.log`, `c1-all-2.log`) | 3,707 passed, 2 failed: the golden hashes of `save.test.ts` and `economy-game.test.ts`. It includes every neighbour named in the orders |
| After it only three test files and the two sentences of `source` changed. All tests of the two lines, all of config, FHC standing and syndication reconciliation again | 326 passed |
| eslint `packages`, `apps/web/src`; typecheck of six packages, on the final code | 0 |
| Four invented pins without the five empty accounts (`c1-hash.mts`) | all return |
| 38 examples (`cli-c1/`) | 38 exit 0; 33 byte for byte with `cli-base`; abl, brokerage, correspondent, ndfi and warehouse equal unit B's, explained there |
| Mutations (`c1-mut.log`, `c1-mut-2.log`, `c1-mut-b.log`) | 32 broken lines, 31 killed, two of them only after I strengthened a test. Survivor: the check that a saved distribution of a broker-dealer at work is refused, which the consent check of the same record also makes |
| Random play (`c1-long.mts`, `c1-long-muni.mts`, logs 1 to 7) | 726 bank-months in seven games, both lines, recessions, failures, runoffs, money sent home, new mandates after. Save, reload and packet every month and a copy with a second instruction. No engine fault. Three games ended early: two managements removed, one bank failed |
| Longest single test | about 7 seconds with the machine shared |

New tests: cycle 10, exit 10, study 10, views 9, FHC standing 3; one added to unit B's files and two extended.

## Undone
Nothing of the nine points. For integration: README text, records, re-pin.
