# Unit C handed in: reports and capital (3.1, 3.2, 3.3, 3.4, 3.7, 3.8)

Branch `claude/review-9-unit-c`, from `26caaf6`. A commit for each finding. One slip: the engine test of 3.8 (`leverage-framework.test.ts`) went in with the commit of 3.1, so that commit alone fails it; the commit of 3.8 after it mends that.

## What was built, and the test that fails without it

| | Mend | Tests (each seen to fail with the mend out) |
|---|---|---|
| 3.1 | `trust-pool.ts`: once a residual has no par, what the pool pays above its notes goes to the residual's owners: all to the bank on secured funding, its retained share (rounded as holdings are) on a sale. While par is left nothing moves | `pool-residual.test.ts`: the review's $966,171.57 is now nothing; borrowers' interest = servicing + outside coupons + income kept, every month, both routes, five stress paths; 5240, 4226 and cash against the journal, checks on and off, save, packet and a further month |
| 3.2 | `held-apart.ts` `companyCredit` lists every company's loans by period; `reporting.ts` `creditOf` gives the bank's and theirs to the schedules and the ratios alike. A company's loans and allowance are tied to its own ledger: one whose loans no schedule counts stops the report | `company-credit.test.ts`: test 4 of the kit as it was ($1,485.13, $209.75, $53.60); every month, after a reload, a year to date; the bank's own view unchanged; every company of the catalog |
| 3.3 | `history.ts`: `loans.matchedSale` is loan investing. `cashGroup` names where a source stands | `cash-sources.test.ts`: test 3 of the kit ($20,065.99); a gain, a loss, a premium, a discount; every source that moves cash named, in every desk and company at work and in the source text |
| 3.4 | `books.ts` `investedBy` and `doubleLeverage`, used by the group's books, the parent's schedule, `valuation.ts` and `common.ts` | `double-leverage.test.ts`: test 5 of the kit (0.97740); one company under the parent and one under the bank, each month, counted once |
| 3.7 | `game/reporting.ts` `lossDetail` reads the credit records of each close, community lending with them, and is tied to net | `gross-losses.test.ts`: leases and a bought loan, each with months of nothing but a recovery, against the journal |
| 3.8 | `capital.ts`: `cblrTests`, `cblrStatus`, `cblrBars`. The page, the order, the close and a save ask these alone. Grace only for a bank the framework held at the close before. **No new saved field**: the last position says it | `leverage-framework.test.ts` (engine) and `.test.tsx` (page): each test failing alone, at election and after; 4 and 8 quarters; the lower line; saves altered. Each of the five rules taken out by itself fails a test |

## What moves
- 3.1: `mark` discounts the same flows. On 101,568 combinations of terms no accepted issue changes in price, proceeds, value or gain; some refused ones record another quote. Marks move where a projection wipes out the residual: on the $100M tape under stress 3, a sale's kept residual is worth $161,096.24 in month 1, not $126,271.50. Secured funding moves only 5240 and cash.
- 3.4: the valuation's saved `capital.investment` now takes in companies the parent owns directly. Only double leverage reads it.

## Versions
Neither was raised. **3.1 seems to need `RULE_VERSION`**: a save is checked by playing each pool again, and one made before with a residual written off, or projected to be, is now refused as corrupt, not as made under earlier rules. 3.8 may refuse a save whose bank was in grace without having qualified, and closes saved before keep their old cash classes (3.3). `SAVE_VERSION`: no.

## Taken by default, with the other course
1. 3.1: a residual with value and no par is weighed at 1,250%, the formula's limit for the thinnest first loss. *Other:* none, as before, which would hold no capital against it. **Not in the brief; it touches capital.**
2. 3.1: the ratio of holdings stays while par is left. *Other:* ownership throughout, tried: it moves ordinary sales and studies by some cents.
3. 3.2 and 3.7: a report that does not tie stops, as the statements' own reconciliation does. *Other:* show it with a warning.
4. 3.8, an election in a month that ends no quarter holds from that month's end, as the engine measures every month. No quarter of grace is counted. *Other:* from the quarter's end.
5. 3.8, a new bank with no close yet may elect; its first close decides. *Other:* refuse until the first month end.
6. 3.8, an election whose first month end misses a test is out, not in grace. *Other:* grace, since the bank met them when it elected.
7. 3.8, a standing election may be sent again, or taken back and made again in the month. Given up for a month, it is a new one.
8. No style or rule of the house elects it (tested). The other banks' framework is as they filed and was left alone.

## Inherited tests changed
- `capital.test.ts`, "gives grace to a bank with more than a quarter…" (named in the brief) and "allows no more than eight quarters…", and `finance.test.ts`, "applies the community bank leverage ratio…": all put a bank that never qualified in grace. Each now qualifies first; the limits are as they were.
- `interest-desks.test.ts`, "pay what they missed into the trust…": asked for nothing kept at no par.
- `figures-reports.test.ts`, "have the holding company's own schedule…": left the insurer the parent owns out of double leverage.

## Shared with other units
`save/save.ts` (E): one check beside the settings'. `game/loop.ts`, `corporate/validation.ts`, `index.ts`, `decisions/types.ts`: a line or a few each. `guidance.json`: one sentence. `bin/run.ts`: the fourth test in its line.

## Other faults seen, left alone
1. **`sba.delivery` is shown as operating cash**: guaranteed parts of small business loans, sold. In the SBA example $105,419.42, $22,920.03, $48,224.45 and $63,231.79 in months 18 to 21. Named in `cash-sources.test.ts` as misplaced.
2. A sale's residual with its last cents of par: one cent left is held whole, so the bank is given that month's whole residual. Run `waterfall` with `par: 1, held: 1`. Rare in play.
3. `pools.tsx`, by reading: a note with no face reads "Repaid", a residual written off too.

## For the records
9.R.1 is built as answered. Rows are owed for the defaults above, the first in particular. `10` §4.3 could say that grace is for a bank that qualified. Bank > Capital changed: its committed screenshots are to be taken again on the owner's machine.

## Checks
Node 24. Types of `sim`, `web` and `config`, and eslint on every changed file: clean. 109 test files of what was touched and its neighbours: 1,288 tests pass. **`save.test.ts` and `economy-game.test.ts` pass with their pins as they were.** `risk.spec.ts` in the browser: 4 pass. Bank > Capital was looked at in both themes, open, barred and in grace, with no fault measured. A new bank before its first close was checked by the page's test, not by eye.

Not run: the whole suite, `pnpm verify`, the ten-year game, the calibrations, any timing against the commit before, and the other browser tests. Reports read each company's loans once more a month; that was not timed. The comparison of 101,568 terms in 3.1 was made by the agent that built it and not repeated. For some minutes three test runs shared the machine, over the limit of two; the one that ran out of time was run again and passed.
