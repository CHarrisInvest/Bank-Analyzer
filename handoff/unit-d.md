# Unit D: funding rules (2.3, 2.4, 2.5)

Branch `claude/review-9-unit-d`. Commits: 2.3 `d864091`, 2.4 `93fbfbb`, 2.5 `60757a5`, one that adds the review's own figures to 2.4's test, and `ad37244`, which adds pledged securities and the operating minimum to 2.5 at the coordinator's word. Then, after the full suite on GitHub: `15a0776` and `b3ae8e2` (what stands behind a desk's undrawn lines) and `64720f4` (the tests of the asset-based desk).

**The standard game did not move.** The owner allowed it to. All four games kept every hash, so no pin has to be set again for this unit.

**Versions.** `RULE_VERSION` must be raised: the same save, near a limit, now plays on differently, which is what `save/identity.ts` says it is for. `SAVE_VERSION` need not be: nothing saved changed its layout.

## What was built

| | Mend | Fails without it (`treasury-policies.test.ts`) |
|---|---|---|
| 2.3 | `survivalShortfall` is the largest shortfall at any day up to the target. It and `survivalDays` share one reckoning (`daysLasted`), so it is zero exactly where the days reach the target | “asks for an early shortfall however many days…” ($1M at 30 days and at 90); “never asks for less over more days…” (property, and every day from 1 to 360 on a played bank) |
| 2.4 | A new signal, `wholesaleRoom`, is the one allowance. `fundingCalls` spends it in turn: certificates for survival, then the two term steps in the waterfall's order. `advanceRoom` and `certificateRoom` are now each source's own limit alone | “spends one allowance for wholesale funding…” (25.91% becomes 25%; property over both orders and lots); “keeps a bank whose two term steps both turn on the limit inside it” (on a played bank's own signals) |
| 2.5 | `lendingWithinLimits`: what the bank has is lent first, each dollar taking a dollar of what is over the floor; then borrowing, each dollar taking the floor's share of one. The review's case is $2M, where it was $5M | “holds lending to the least liquid assets…”; “leaves liquid assets at or over the floor once what may be lent is lent…” (property, with the wholesale cap binding and not); “never lends a bank that stands inside…” (12 months played) |

**Pledged securities (2.5, second commit).** The rule above stands, and lending is also held to what the month's funding would leave: the cash in hand, then each step of the waterfall in turn. `lendingSources` lists these as `draws`, and each says what it raises, what it adds to assets and what stops being liquid. Three things had to be counted for a bank to end at its floor, not the pledge alone:
- the securities pledged beyond what loans secure, at the lender's haircut and at the part of them that counts as liquid;
- the stock the Home Loan Bank has a borrower buy, 4.5% of the advance;
- the lender's limit, a share of assets, which grows as the bank borrows, so that more is pledged and less is sold.

The house's waterfall borrows overnight before it sells, so a pledge can come before the bank's own securities are used. That is why the walk is in the waterfall's order. The member that ended at 11.0% on a floor of 15% may now lend $31.8M, not $34.8M, and ends at 15.0%.

| Tests of the second commit | Where |
|---|---|
| “counts the securities pledged…”: member and not, floors of 15, 30, 45 and 60%, after `fundBank` | `funding.test.ts` |
| “lends a bank whose advances rest on its loans as much as it did…” (also 216 cases outside the tests, all the same) | `funding.test.ts` |
| “ends at or over the floor once the month’s funding has run…”: property over pledged loans, securities, floors and the order of the steps | `funding.test.ts` |
| “holds lending…”: what restores the operating minimum counts against the wholesale cap | `treasury-policies.test.ts` |

With the pledge, the stock, the limit's growth, the growth of assets or the operating minimum taken out one at a time, a test fails each time. The tests allow for one thing: the month's interest on what is borrowed, and raising it (0.01% of assets at the worst of 6,000 random banks). In a game, what is kept back for the bills covers it.

**Undrawn lines of a desk (2.5, third part).** The month takes all that a desk's borrowers may still draw out of the lending room. Credit lines used to cover that; the first mend put the whole of it on the floor, and banks far over their floor turned borrowers away (finance companies, month 16: $10.4M over the floor, $11.6M undrawn, no room, $10.6M over at the end). `moneyToLend` now also gives `cover`, what stood behind such lines before (what is over the floor, and the credit lines), and undrawn lines are held to that. Only draws asked for already, paid as the next month opens, come out of the floor's room. Tests: `desk-room.test.ts`; each part taken out fails one.

| 52 months, 15% floor | Base | First mend | Now |
|---|---|---|---|
| Finance companies: lowest month end / refused | 19.3% / $0 | 29.7% / $4.76M | the base's figures |
| Warehouse: lowest month end / refused | 23.6% / $0 | 29.0% / $2.81M | the base's figures |

**The asset-based bank is rightly held.** Months 12 to 51: under its 15% floor at 32 of 40 month ends at the base (lowest 8.7%), over its wholesale cap at 2, loans of $198.0M at the end. Now under it at none (lowest 19.1%), over the cap at none, loans of $127.1M. A new test keeps this bank as it is.

**Why cash before borrowing (2.5).** The bank pays for loans in cash and borrows at the month's end what it is then short. Borrowing first would allow more ($4.55M in the review's case), but the cash paid out would then leave the bank under the floor.

**What 2.5 does in a game that does meet the limit.** Same bank, floor raised to 60% at month 24, when it stood at 60.6%. Before: under the floor at every one of the next 12 month ends (57.1% to 60.0%), raising certificates and advances to catch up. Now: 61.4% to 61.8% throughout, with nothing raised and some borrowers turned away each month.

## What moved, commit by commit

Each commit against the one before, in a worktree of its own, Node 24, checks on. “After 2.5” is the same for its first two commits and for `b3ae8e2`; the commits after that change tests alone.

| Game | Hash at 24 / 120 months, base and after 2.3, 2.4, 2.5 and 2.5's second commit alike |
|---|---|
| `save.test.ts`, no company failing | `9cdc2ded67b7ba17` / `cdb91a8395d08767` |
| `save.test.ts`, as played | `9cdc2ded67b7ba17` / `d39e07f00d2aa7f3` |
| `economy-game.test.ts` | `a4f2a65d990f12ad` / `fdd02e3623f9990f` |
| Ten-year game (`DE-NOVO`, every bank and market) | `a6683bd91722f854` / `51a5881f26086403` |

| Ten-year game | Base | After 2.3 | After 2.4 | After 2.5 | After pledges |
|---|---|---|---|---|---|
| Profit in the quarter to month 36 | $60,404.54 | same | same | same | same |
| Ten-year net income | $8,343,308.38 | same | same | same | same |
| Assets at month 120 | $391,766,367.65 | same | same | same | same |
| Loans at month 120 (average over the game) | $208,667,162.36 ($89,947,427.86) | same | same | same | same |
| Borrowed at month 120 (average) | $0 ($211,622.49) | same | same | same | same |
| Liquid assets over assets at month 120 (lowest month end) | 47.07% (36.83%) | same | same | same | same |

**Cause.** None of the four games comes near a limit. The lowest month end is 36.8% liquid against a floor of 15%; each outlasts the whole stress scenario at every month end; the funding rule is never short, and no borrower is turned away for want of money. The one thing that differs is a signal the rule reads: `advanceRoom` in 2.4, which no longer has the wholesale limit in it. Nothing is called for, so nothing follows from it.

## Defaults taken, with the other course

- **Cash and the securities the bank could sell are one amount, lent before borrowing.** The house's waterfall in fact borrows overnight before it sells securities. Counting in that exact order would lend somewhat more.
- **What a sale of securities takes from liquid assets is all that is sold**, though a security with a haircut takes less. The other course is the exact part, which would lend a little more to a bank with municipal bonds.
- **A bank short of its operating minimum** gets no credit for the liquid assets that borrowing to restore it adds. Slightly strict; the other course is to count them.
- **A survival target in part days counts as the next whole day**, as `survivalDays` counts whole days. The other course is to show the days with a fraction.

## Inherited tests changed

- `treasury-policies.test.ts`, “holds lending…”: $5M becomes $2M. It held the fault as right.
- `treasury-policies.test.ts`, “raises money and turns borrowers away…”: starts at month 30, not 24. At month 24 the bank was inside the limit and only the old rule took it outside.
- `funding.test.ts`, “tells of a limit in the month…”: funding is run by hand. By policy the bank no longer goes outside.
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

1. **The waterfall borrows overnight before it sells securities**, so more may be borrowed than `lendingWithinLimits` counts against the wholesale cap. Found by reading; for the owner's list.
2. **The order of the month.** Loans are made before the month's repayments come in, and large ones close whole later, so a bank held to its floor ends over it. The asset-based bank in month 25: $5.9M over its floor when it lends, $4.2M at the end ($2.1M asked for and due next month, $1.3M allotted to loans that close later, $0.4M of bills kept back, $0.4M of repayments). Older than this unit; the coordinator agreed to leave it.
3. **The player's own queued advances and certificates are not taken from the funding rule's allowance** in Policy mode. Found by reading.

## Shared files and records

No file here is named for another unit in the plan. `bank/funding.ts` is touched too, which the brief does not list. `packages/sim/test/funding.test.ts` and `promised-lines.test.ts` are the likeliest to meet another's change. Records need: the design log's entry, the four defaults above as rows of the owner's decisions, and the three points put to the owner. The examples that print other figures: `--abl-example`, `--abl-corrections` and `--ndfi-example` (its specialty lender closes a $2.03M loan a month later, month 21, for want of room over the floor). `handoff/unit-d-readme.md` lists the figures of `denovo/README.md` that move. `--warehouse-example`, `--warehouse-corrections` and `--batch-a` print the base's to the byte. No config changed and no spec line contradicts the mends.

## Checks

Node 24.24.0, at the code of `64720f4`. All pass.

- **`packages/sim`, 588 tests:** the changed files (treasury-policies, funding, promised-lines, abl, abl-corrections, desk-room), the pinned games (save, economy-game, no pin touched), and their neighbours: every test file that plays an asset-based, fund-finance, warehouse or correspondent desk, and those of lending, loan trades, funding, runs, policies and enforcement.
- **`apps/web`, 297 tests:** change-reasons, limits-held, risk-lines, host, record-figures, closing-clients, figures-group, figures-risk, owner-asks, family-accounts, files.
- **Types** of `sim` and `web`; **eslint** on the changed files.
- **Copies:** a bank held by a limit in many of 48 months, checks on and off. Same hash both ways; from month 19 on, each month's save, reload, forecast packet and further month agree.
- **Mends taken out:** each finding's tests fail without it, and each part of 2.5 has one that does. The new test of the asset-based bank fails under the old rule.
- **Forecast of 24 months** on the ten-year game at month 120 (middle of 15 runs, base and mended turn about, nothing else running): base 158, 166, 169 ms; now 164, 162, 158 ms. A stage allows 225. Both are over the 150 ms of acceptance, as the base was.

**Not run:** the whole suite, `pnpm verify`, the calibrations and the browser tests (the coordinator's).
