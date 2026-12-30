# Unit C handed in: reports and capital (3.1, 3.2, 3.3, 3.4, 3.7, 3.8)

Branch `claude/review-9-unit-c`, from `26caaf6`. A commit for each finding. One slip: the engine test of 3.8 (`leverage-framework.test.ts`) went in with the commit of 3.1, so that commit alone fails it; the commit of 3.8 after it mends that.

## What was built, and the test that fails without it

| | Mend | Tests (each seen to fail with the mend out) |
|---|---|---|
| 3.1 | `trust-pool.ts`: once a residual has no par, what the pool pays above its notes goes to the residual's owners: all to the bank on secured funding, its retained share (rounded as holdings are) on a sale. While par is left no payment of a month moves; the value, price and risk weight of a note do, wherever the projection wipes the residual out | `pool-residual.test.ts`: the review's $966,171.57 is now nothing; borrowers' interest = servicing + outside coupons + income kept, every month, both routes, five stress paths; 5240, 4226 and cash against the journal, checks on and off, save, packet and a further month |
| 3.2 | `held-apart.ts` `companyCredit` lists every company's loans by period: leases, a broker-dealer's loans against securities, and community lending. `reporting.ts` `creditOf` gives the bank's and theirs to the schedules and the ratios alike | `company-credit.test.ts`: test 4 of the kit as it was ($1,485.13, $209.75, $53.60); every month, after a reload, a year to date; the bank's own view unchanged; each of the five companies that lend with money lent, and every other company of the catalog a year and a half on |
| 3.3 | `loans.matchedSale` is loan investing. `corporate/cash-sources.ts` names where every source that moves cash stands, operating ones too | `cash-sources.test.ts`: test 3 of the kit ($20,065.99); a gain, a loss, a premium, a discount; a source placed nowhere is refused (below) |
| 3.4 | `books.ts` `investedBy` and `doubleLeverage`, used by the group's books, the parent's schedule, `valuation.ts` and `common.ts` | `double-leverage.test.ts`: test 5 of the kit (0.97740); one company under the parent and one under the bank, each month, counted once |
| 3.7 | `game/reporting.ts` `lossDetail` reads the credit records of each close, community lending with them | `gross-losses.test.ts`: leases and a bought loan, each with months of nothing but a recovery, against the journal |
| 3.8 | `capital.ts`: `cblrTests`, `cblrStatus`, `cblrBars`. The page, the order, the close and a save ask these alone. Grace only for a bank the framework held at the close before. **No new saved field**: the last position says it | `leverage-framework.test.ts` (engine) and `.test.tsx` (page): each test failing alone, at election and after; 4 and 8 quarters; the lower line; saves altered. Each of the five rules taken out by itself fails a test |

## What moves
- 3.1: `mark` discounts the same flows. On 101,568 combinations of terms no accepted issue changes in price, proceeds, value or gain; some refused ones record another quote. Marks move where a projection wipes out the residual: on the $100M tape under stress 3, a sale's kept residual is worth $161,096.24 in month 1, not $126,271.50. Secured funding moves only 5240 and cash.
- 3.4: the valuation's saved `capital.investment` now takes in companies the parent owns directly. Only double leverage reads it.

## Versions
Neither was raised. **3.1 seems to need `RULE_VERSION`**: a save is checked by playing each pool again, and one made before with a residual written off, or projected to be, is now refused as corrupt, not as made under earlier rules. 3.8 may refuse a save whose bank was in grace without having qualified, and closes saved before keep their old cash classes (3.3). `SAVE_VERSION`: no.

## Taken by default, with the other course
1. 3.1: a residual with value and no par is weighed at 1,250%, the formula's limit for the thinnest first loss. *Other:* none, as before, which would hold no capital against it. **Not in the brief; it touches capital.**
2. 3.1: the ratio of holdings stays while par is left. *Other:* ownership throughout, tried: it moves ordinary sales and studies by some cents.
3. 3.2 and 3.7: a figure that does not tie stops the engine's checks (development and tests: `corporate.company-loans-are-in-a-schedule`, `bank.gross-losses-tie-to-net`), never a report or a game. Reports, on Regulatory schedules and on Performance, then says what loans and allowance are not counted. *Other:* stop the report, as first built, or say nothing.
4. 3.8, an election in a month that ends no quarter holds from that month's end, as the engine measures every month. No quarter of grace is counted. *Other:* from the quarter's end.
5. 3.8, a new bank with no close yet may elect; its first close decides. *Other:* refuse until the first month end.
6. 3.8, an election whose first month end misses a test is out, not in grace. *Other:* grace, since the bank met them when it elected.
7. 3.8, a standing election may be sent again, or taken back and made again in the month. Given up for a month, it is a new one.
8. No style or rule of the house elects it (tested). The other banks' framework is as they filed and was left alone.

## Inherited tests changed
- `capital.test.ts`, "gives grace to a bank with more than a quarter…" (named in the brief) and "allows no more than eight quarters…", and `finance.test.ts`, "applies the community bank leverage ratio…": all put a bank that never qualified in grace. Each now qualifies first; the limits are as they were.
- `interest-desks.test.ts`, "pay what they missed into the trust…": asked for nothing kept at no par.
- `figures-reports.test.ts`, "have the holding company's own schedule…": left the insurer the parent owns out of double leverage.

## Correction of 30 December: the broker-dealer
**The fault.** A dealer lends its clients against their securities on its own ledger (1472), which is an account of loans. The list had leases and community lending only, so the tie failed and every report of such a group threw. **Why the test missed it.** It played every company, the dealer too, but for six months: the dealer had lent nothing yet, and nothing asked whether it had.

**Now.** The dealer's loans are counted by product, with no allowance (it has none), what is written off, what comes back, and none late: a client short of collateral is sold out in the month. Every company's ledger was gone through. Five lend: `leasing`, `leasingCompany`, `brokerDealer`, `cdc`, `cdcCompany`. Each is tested with money lent. The other sixteen are played for 18 months; one that comes to lend and is not among the five fails the test. Advances from the bank to a company are claims within the group, no loans, and leave on consolidation.

## Correction of 30 December: the review's five
1. **Cash sources.** The scan of the text and the games of the one test are gone. `post` in `accounting/ledger.ts` shows each entry to a watcher that only `vitest.setup.ts` sets: in a test, a posting by the engine that moves cash from a source placed nowhere is refused at once, whether the game checks its invariants or not. The engine's checks ask the same at each month's end (`corporate.cash-sources-are-placed`), for the browser tests and `sim:run`. The shipped build sets no watcher, runs no check and never throws there. Two points and not one, because a game played with the checks off would get past the month's end alone. `insurer.estate` and `loans.matchedOpening` are placed as operating: claims handed on, and interest received. Renamed, `insurer.estate`, `trust.failed` and `title.mistakes` each fail tests. The full suite then met two more, both put together from parts or posted by one test: `repurchase.interestPaid`, for which operating is right, and `affiliate.advance`, which is on the misplaced list with its partner `affiliate.collect` (below). Every source put together from parts was gone through by hand after that: the four overnight lenders, the ten kinds of desk, and every line's own prefix. None is left. `loans.matchedOpening` cannot be posted by any game: the settlement refuses interest at purchase on another bank's loan (`industry/matched-book.ts:290`), and a test in `matched-player.test.ts` holds that. It stays named. The watcher at once found six more that nobody had placed, all of government-insured home loans: `mortgage.buyout`, `.collection`, `.insuranceReceived`, `.insuranceRemitted`, `.share` and `.shortfall`. Operating is right for three: the insurance premium collected from borrowers and handed on (`insuranceReceived`, `insuranceRemitted`), and a partner's part of the gain on loans made to be sold (`share`). For `buyout`, `shortfall` and `collection` it is only where they stand today: they are on the misplaced list (below). What a test posts by hand is its own.
2. **An election that comes to nothing is told**: an amber alert (`cblrLeft`, with the tests missed) at that month's end.
3. **A save with the election altered in both places is refused**: `cblrBars` asks what the last close says.
4. **The last close and the bank's own position** are held to one framework status by a test that fails with the line out.
5. **Pools page:** a note that losses ended reads "Written off"; "Repaid" is left for one that was paid while a later one is owed. With none owed any more the page says "Nothing owed", since it cannot tell then which was paid and which was lost. `pools.test.tsx`.

## Shared with other units
`save/save.ts` (E): one check beside the settings'. `game/loop.ts` (three checks among the invariants besides), `corporate/validation.ts`, `index.ts`, `decisions/types.ts`: a line or a few each. `guidance.json` and `reports.json`: one sentence each. `bin/run.ts`: the fourth test in its line. `accounting/ledger.ts`: the watcher. `vitest.config.ts`: its setup file.

## Other faults seen, left alone
1. **`sba.delivery` is shown as operating cash**: guaranteed parts of small business loans, sold. In the SBA example $105,419.42, $22,920.03, $48,224.45 and $63,231.79 in months 18 to 21. Named as misplaced in `cash-sources.ts`.
2. **Government-insured home loans bought back out of their pools are shown as operating cash**, and are more like buying and collecting loans: `mortgage.buyout` with `mortgage.shortfall` (what of the price is lost), and `mortgage.collection`, the insurer's payment a month on. In the Ginnie example of `servicing.test.ts`: $16,117.71 and $848.30 out in months 33 to 35, $16,117.71 back in 34 and 35. The books carry them as a claim on the insurer and not as loans, which is the case for leaving them. **The servicing desk's own buybacks are of the same kind** and hide in `servicing.N` among its fees and costs: $14,774.56 to $19,218.86 a month bought, and $777.61 to $1,011.51 lost, in months 26 to 32. That source cannot be moved whole: it would have to be split.
3. **What the bank lends its holding company and collects of it** (`affiliate.advance`, `affiliate.collect`) is shown as operating on the bank's side and is investing by nature, as `entity.advance` is; the parent's side stands rightly among borrowings. On consolidation both leave the books. Size today: nothing. No game orders it: `corporate/settlement.ts` can, and only one test of `holding-capital.test.ts` asks it to ($100).
4. A sale's residual with its last cents of par: one cent left is held whole, so the bank is given that month's whole residual. Run `waterfall` with `par: 1, held: 1`. Rare in play.
5. From the review, left for the owner's list: grace counters in a save are not checked, and the grace alert always says four quarters.

## For the records
9.R.1 is built as answered. Rows are owed for the defaults above, the first in particular. `10` §4.3 could say that grace is for a bank that qualified. Bank > Capital and the pools page changed: committed screenshots that show them are to be taken again on the owner's machine.

## Checks
Node 24, on the last code: types of `sim` and `web`, and eslint on what changed, clean. `company-credit`, `gross-losses`, `cash-sources`, `ledger`, `insurer-ends`, `matched-player`, `servicing`, `desk-accounts`, `pools`, `uncounted-loans`, `funding`, `holding-capital`, `treasury-policies`, `corporate`, `wholesale`, `runs`, `capital-management`, `entity-books`, `distributions`, `instruments`, `organization` and both tests of `leverage-framework` pass, each after the mend it holds. **`save.test.ts` and `economy-game.test.ts` pass with their pins as they were.** `sim:run --dealer-example` and `--dealer-corrections` end well. Each new rule was taken out once and a test seen to fail. Bank > Capital and the pools page (a residual written off and still paid $446) were looked at in both themes, with no fault measured.

The coordinator's run of the whole suite at `05400b41` passed but for five tests of 11,874, which are the two sources above and pass now; all 439 browser tests passed and both pins held.

**Not run here on the last code:** the wide pass over the tests that play companies. It was cut off twice, once at its limit and once by the coordinator, whose runs on GitHub stand in its place. Nothing is claimed from it. Before the correction, on `02f9815`, 1,288 tests passed. Not timed: reports, and the month in the shipped build, where a posting now asks one question more (whether a watcher is set).

The sentence for loans no schedule counts was checked by test and not by eye: no game reaches it.
