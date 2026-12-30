# Unit D: funding rules (2.3, 2.4, 2.5)

Branch `claude/review-9-unit-d`. The rule: 2.3 `d864091`, 2.4 `93fbfbb`, 2.5 `60757a5`. 2.5 was then taken further: pledges `ad37244`, a desk's undrawn lines `15a0776` and `b3ae8e2`, and after the first review `d276278` and `5270445`, which replace the reckoning of 2.5 by one walk of the month's funding; after the recheck `76f7a41`. `64720f4` moves the asset-based desk's tests.

**The standard game did not move.** The owner allowed it to. All four games kept every hash, so no pin has to be set again for this unit.

**Versions.** `RULE_VERSION` must be raised: the same save, near a limit, now plays on differently, which is what `save/identity.ts` says it is for. `SAVE_VERSION` need not be: nothing saved changed its layout.

## What was built

| | Mend | Fails without it (`treasury-policies.test.ts`) |
|---|---|---|
| 2.3 | `survivalShortfall` is the largest shortfall at any day up to the target. It and `survivalDays` share one reckoning (`daysLasted`), so it is zero exactly where the days reach the target | “asks for an early shortfall however many days…” ($1M at 30 days and at 90); “never asks for less over more days…” (property, and every day from 1 to 360 on a played bank) |
| 2.4 | A new signal, `wholesaleRoom`, is the one allowance. `fundingCalls` spends it in turn: certificates for survival, then the two term steps in the waterfall's order. `advanceRoom` and `certificateRoom` are now each source's own limit alone | “spends one allowance for wholesale funding…” (25.91% becomes 25%; property over both orders and lots); “keeps a bank whose two term steps both turn on the limit inside it” (on a played bank's own signals) |
| 2.5 | Lending ends where the month's funding would first pass the floor on liquid assets or the cap on wholesale funding: one walk (`fundingAhead`), held to both limits by `lendingWithinLimits`. The review's case is $2M, where it was $5M | `funding.test.ts`, “lending inside the board’s limits” (6 tests, two of them properties over random banks); `lending-room.test.ts` (10, in games); `desk-room.test.ts` (5) |

**The walk (2.5).** It follows `fundBank` step by step:
1. What is owed overnight is repaid, with its interest. What is left over the operating minimum (`operatingMinimum`, which holds the draws a desk's borrowers have asked for) is the cash in hand, and is lent first.
2. Then each step the bank turns to, in its own order, last resorts included. Each part says what cash it brings (less interest and the Home Loan Bank's 4.5% stock), what it adds to assets and to wholesale funding, and what stops being liquid. Lines and limits that are shares of assets grow as the step finds them. Securities are the bank's own money only where the waterfall sells them.
3. It ends at the first limit that would be passed, and `held` names that one.

The securities are valued once. `pledging.ts` now has the valuation (`holdingsOf`) apart from the arithmetic (`pledge`), so the walk can pledge again after each step. The two reckonings laid over each other are gone; with the walk and that split there is more code in all, not less.

| The review's cases | Before | Now |
|---|---|---|
| Random banks ending over the wholesale cap | 147 of 1,500 | 0 of 1,800 |
| Random banks ending under the floor | 51 of 600 that owed overnight, by $3.8M at most | 1 of 700 that owed overnight and 1 of 1,200 others, by $3,100 at most |
| Random banks that could lend over $50,000 more | 292 of 1,500 | 0 of 1,800 |
| Asset-based bank, month 55: allowed, and the most that fits | $10.28M of $34.45M | $34.42M of $34.45M |
| The same bank opening month 36 with overnight debt | $2.94M lent, 7.4% liquid | nothing allowed; the game's month ends at 13.2% |

**The gap that is left.** What is allowed is under the most that fits by about $0.03M in $200M of assets, because the month's interest makes assets a little smaller than the walk takes them for. It can be over by whole lots, and by the parts a sale is reckoned in (eight): under a dollar in ten thousand of assets.

**What a bank may lend on:** its cash over the operating minimum, the securities it could sell, and the steps of its waterfall marked as funding lending, never brokered certificates or the discount window (“never plans to lend on its last resorts…”, `lending-room.test.ts`).

**What the month sets aside.** Draws already asked for are paid as the next month opens, and count against the floor in the walk. Undrawn lines, where a desk has promised any, are held to `cover`: what is over the floor and what the credit lines would lend under the wholesale cap, as at the base. The alert on borrowers turned away now says which it was: the limit (with bills, draws asked for and the month's repayments named), the lines already promised, or the hold on the bank's growth (`--shocks-example`, month 20, where the business plan leaves less than the wholesale cap would).

**The walk is tied to `fundBank`.** “foresees all that the month’s funding would raise…” (`funding.test.ts`) asks a random bank for more than it could ever raise, so that the funding step takes every step to its end, and holds the walk to what was then borrowed, sold and left short. The standing is drawn too: a run, the window late or shut, the facility, brokers barred or already used, a member short of capital or at its lender's limit, money lent overnight, debt to repay, any order of the steps.

**The asset-based bank is rightly held.** Months 12 to 51: under its 15% floor at 32 of 40 month ends at the base (lowest 8.7%), over its wholesale cap at 2, loans of $198.0M at the end. Now under it at none (lowest 19.1%), over the cap at none, loans of $127.1M. A new test keeps this bank as it is.

**Played games.** A bank whose floor is raised to 60% in month 24, when it stood at 60.6%: at the base under the floor at each of the next 12 month ends, now at none. The asset-based bank with its cash invested, 46 months: under the floor at 11 at the base, now at 1 (the month above, with nothing lent). Desks with floors set near where they stood, 24 games of 24 months: under the floor at 7 of 576 month ends, all of one finance desk paying draws it had promised.

## What moved, commit by commit

Each commit against the one before, in a worktree of its own, Node 24, checks on. “After 2.5” is the same for every later commit of 2.5 played: `ad37244`, `b3ae8e2`, `d276278` and `5270445`.

| Game | Hash at 24 / 120 months, base and after every mend alike |
|---|---|
| `save.test.ts`, no company failing | `9cdc2ded67b7ba17` / `cdb91a8395d08767` |
| `save.test.ts`, as played | `9cdc2ded67b7ba17` / `d39e07f00d2aa7f3` |
| `economy-game.test.ts` | `a4f2a65d990f12ad` / `fdd02e3623f9990f` |
| Ten-year game (`DE-NOVO`, every bank and market) | `a6683bd91722f854` / `51a5881f26086403` |

| Ten-year game | Base | After 2.3 | After 2.4 | After 2.5 | The walk |
|---|---|---|---|---|---|
| Profit in the quarter to month 36 | $60,404.54 | same | same | same | same |
| Ten-year net income | $8,343,308.38 | same | same | same | same |
| Assets at month 120 | $391,766,367.65 | same | same | same | same |
| Loans at month 120 (average over the game) | $208,667,162.36 ($89,947,427.86) | same | same | same | same |
| Borrowed at month 120 (average) | $0 ($211,622.49) | same | same | same | same |
| Liquid assets over assets at month 120 (lowest month end) | 47.07% (36.83%) | same | same | same | same |

**Cause.** None of the four games comes near a limit. The lowest month end is 36.8% liquid against a floor of 15%; each outlasts the whole stress scenario at every month end; the funding rule is never short, and no borrower is turned away for want of money. The one thing that differs is a signal the rule reads: `advanceRoom` in 2.4, which no longer has the wholesale limit in it. Nothing is called for, so nothing follows from it.

## Defaults taken, with the other course

- **All undrawn lines taken at once may put a desk's bank under its floor.** The bank always has the money, but it pays out of its liquid assets first. The review's figures at a floor of 15%, every line drawn at each of 36 month ends: asset-based under it at 36, lowest 11.4%; warehouse at 36, lowest 5.1%; finance companies at 34, lowest 5.0%. In play it was 10 of 1,080 months, against 224 at the base. The other course keeps all of it back, and turned borrowers away from banks far over their floor. **For the owner.**
- **Draws asked for are charged whole**, though the same lines are partly repaid in the month they are paid. It is why the asset-based bank ends most months near 20%. The other course is to net the repayments expected.
- **The discount window placed before other steps by the player makes lending too tight**, on the safe side: its pledge is charged from the first dollar, not only once loans no longer secure it. The recheck's figures: 48 of 1,870 random banks, $2M to $3M at the middle and $4.3M at most, every one with the window early. The other course is to split its draw as the Home Loan Bank's is.
- **The walk does not foresee spare cash being put into bonds that are only partly liquid.** With 60% mortgage pools, 30% municipal and 10% notes and a floor of 50%, six banks over 24 months were under the floor at 17 of 144 month ends, by 3.4 points at most (112 at the base). It cannot happen with the shipped mix, which is notes. The other course is to have the securities rule leave the floor its room.
- **A survival target in part days counts as the next whole day**, as `survivalDays` counts whole days. The other course is to show the days with a fraction.

## Inherited tests changed

- `treasury-policies.test.ts`, “holds lending…”: $5M becomes $2M. It held the fault as right.
- `treasury-policies.test.ts`, “raises money and turns borrowers away…”: starts at month 30, not 24. At month 24 the bank was inside the limit and only the old rule took it outside.
- `funding.test.ts`, “tells of a limit in the month…”: funding is run by hand. By policy the bank no longer goes outside.
- `labels.ts` has one more sentence for borrowers turned away and a fuller one for the floor; no test held the old words.
- `shocks-projection.test.ts`: the storm's bank is allowed 35% of wholesale funding by the player. It stood over the 25% cap from month 13 (26% to 33%), so the cap now decided its loans, storm or none. All 7 tests pass, no assertion touched.
- `promised-lines.test.ts`, “names the board’s limit…”: the player's order buys municipal bonds, not bills. The month's lending used to break the limit; now the order has to.
- **The asset-based desk (21 tests in four files): no lower floor was needed.** Held inside 15%, the bank still opens its lines, the first in month 20 and not 21, and the borrower's file is the same to the cent one month earlier. A lower floor only moves it further (month 19 at 10% and under).
  - `abl-corrections.test.ts` and `bin/abl-corrections.ts` (14 tests): every month is one less; no amount changed.
  - `abl.test.ts`: `active()` looks one month sooner and the months follow. “reconstructs file…” now totals two borrowers, not three: balance $969,711.04, reserves, one audit, two files serviced, each with its reason beside it. The first borrower's figures are as they were.
  - `abl.test.ts`, “tests 36 actual installation months…”: the case needs a bank short of its floor for months. `installed` in `bin/abl.ts` now has the board ask for 60%, the most it may, from month 31 until it is eased, and then go back to 15% (it was funding by hand and 5%). The case is kept: 16 refusals as it is signed, one order signed and stopped by the floor at settlement, and the second line opening in month 33.
  - `limits-held.test.tsx`: the line falls due in month 53, not 54, and the run goes on to month 66, not 64, to pass the limit on all.
  - `risk-lines.test.tsx`: looks at month 9 of the desk, not 10, when its first line opens.
- `treasury-policies.test.ts` and `apps/web/test/change-reasons.test.ts`: the new signal is added to an invented bank.

The kit's `funding-mechanics.ts` needs `wholesaleRoom:$` added to its invented bank, or 2.4 prints NaN. With it, all three print the right answer.

## Other faults seen, left alone

1. **What a bank could lend where no limit holds** does not net the Home Loan Bank's stock: one that lends it all sells up to $0.8M of brokered certificates or goes to the window (the review's; older).
2. **The order of the month, and room set aside for large loans that close later.** Loans are made before the month's repayments come in. And room is set aside for every loan approved, though a large one is paid out whole in a later month, when it is counted again. Both are older than this unit. They cost nothing while limits were not truly held; now they cost a bank near one some of its lending.
   - The cards bank in month 18: it lends at 24.3% of a 25% wholesale cap. $2.03M is approved and has room set aside, $0.64M is paid out, $0.48M of repayments come after, and two months' bills are kept back. It refuses $0.57M, and at the base, lending it all, it ended at 21.3%.
   - The asset-based bank in month 25: $5.9M over its floor when it lends, $4.2M at the end ($2.1M asked for and due next month, $1.3M allotted to loans that close later, $0.4M of bills, $0.4M of repayments).

   | Held though the base ended inside | Months | Refused beyond the base |
   |---|---|---|
   | `--cards-example` | 1 of 28 | $0.57M of $2.03M |
   | `--issuing-example` | 1 of 120 | $0.65M of $2.03M |
   | `--brokerage-example` | 1 of 116 | $0.40M of $2.34M |
   | `--brokerage-corrections` | 1 of 34 | $0.40M of $2.34M |
   | `--wealth-example` | 2 of 294 | $0.56M of $4.69M |
   | `--shocks-example`, games played (turn about in one log: a size, not to the cent) | 7 of 168 | $8.47M of $31.36M |

   **The mend I would make**, in the forming of loans and not in the funding rules: set aside only what the month will pay, that is the ordinary closings and the large loans that close whole in it, and count a waiting loan once, when it is paid. It touches every bank near a limit. The coordinator agreed to leave it for the owner.
3. **The player's own queued advances and certificates are not taken from the funding rule's allowance** in Policy mode. Found by reading.
4. **The Funding screen's “What the bank could lend this month”** ignores the board's limits where they bind (the review's, by reading; older).

## Shared files and records

No file here is named for another unit in the plan. `bank/funding.ts`, `bank/pledging.ts` and `apps/web/src/labels.ts` are touched too, which the brief does not list. **`operatingMinimum` in `bank/funding.ts` is Unit A's own function, copied to the letter so that the two join**; `month/treasury.ts` is left to Unit A, whose version calls it. `packages/sim/test/funding.test.ts` and `promised-lines.test.ts` are the likeliest to meet another's change. Records need: the design log's entry, the five defaults above as rows of the owner's decisions (the first for the owner), and the four points put to the owner. The examples that print other figures: `--abl-example`, `--abl-corrections` and `--ndfi-example` (its specialty lender closes a $2.03M loan a month later, month 21, for want of room over the floor). With the stages joined, `--cards-example`, `--issuing-example`, `--brokerage-example`, `--brokerage-corrections`, `--wealth-example` and `--shocks-example` print other figures too. `handoff/unit-d-readme.md` lists the figures of `denovo/README.md` that move. `--warehouse-example`, `--warehouse-corrections` and `--batch-a` print the base's to the byte. No config changed and no spec line contradicts the mends.

## Checks

Node 24.24.0, at the code of `5270445`; after it only a comment in `state.ts` was added. All pass.

- **`packages/sim`, 620 tests:** the changed files (treasury-policies, funding, lending-room, desk-room, promised-lines, abl, abl-corrections), the pinned games (no pin touched), and their neighbours: every test file that plays an asset-based, fund-finance, warehouse or correspondent desk, and those of lending, loan trades, funding, runs, policies and enforcement.
- **`apps/web`, 703 tests:** the desks and limits, the games and records, and the names and words of alerts.
- **Types** of `sim` and `web`; **eslint** on the changed files.
- **Key lines broken one at a time:** 26, the review's nine among them, and every one fails a test. (Four of the tests were added or sharpened for it, and those lines broken again.)
- **Copies:** a bank held by a limit in 25 of 48 months, checks on and off. Same hash both ways; from month 19 on, each month's save, reload, forecast packet and further month agree.
- **Worked examples:** as the records section says; `--warehouse-example`, `--warehouse-corrections` and `--batch-a` to the byte.
- **Forecast of 24 months** on the ten-year game at month 120 (middle of 15 runs, base and mended turn about, nothing else running): base 149, 142, 144 ms; now 152, 146, 146 ms, 2% on average. A stage allows 225.

**Not run:** the whole suite, `pnpm verify`, the calibrations and the browser tests (the coordinator's).

**After the recheck, on the joined tree, at `76f7a41`:**
- 668 `sim` and 703 `web` tests: the changed files, the desks, community development, securities orders, the storm projections, the pinned games and the neighbours above. Types of both, eslint.
- The recheck's nine broken lines fail a test each, as do its first nine, its other breaks of the walk and three of this round's own.
- The four games keep every hash. All 12 worked examples print, to the byte, what they did before this round, so the README list stands.
- The forecast was not timed again: this round adds no work to a month.
