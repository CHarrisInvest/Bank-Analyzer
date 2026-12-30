# Unit A: securities and trades (1.1, 3.9, 2.1, 2.2)

Branch `claude/review-9-unit-a`, over `3bb2e06`: one commit a finding, and one for money lent overnight (2.2, asked for by the coordinator). **No pinned game moved, no config figure moved, no save or rule version needs raising** (no saved field was added or changed).

## What was built

| | Mend | Tests that fail without it |
|---|---|---|
| 1.1 | `transferToHeldToMaturity`: the whole of a holding moves the whole of what was bought of it, and the source is set to zero. The strict check is as it was | `securities-orders.test.ts`, "moving a pool into held to maturity": the review's bank on the shipped data ($18.03M, checks on and off), 300 sizes and ages, a part and then the rest |
| 3.9 | `beginSecuritiesMonth` amortizes holding by holding, whatever the net | Same file, "what is frozen…": the review's two bills; a holding that comes due against one that offsets it. A property test holds the ladder to its total, its account and equity at every close |
| 2.1 | New `game/securities-orders.ts`, `fillSecurityOrders`: a sale takes the lots named, as far as pledges leave. What is left in held to maturity, in every class, is reclassified once the last order is filled. Nothing sold, nothing given up | Same file, "selling out of held to maturity": the $9M stays, what is left is reclassified in every class, a second order. These five fail on the old code. The cases for pledges, no fill, giving up and frozen marks call the new function, so they cannot run on the old code |
| 2.2 | A purchase is cut to the cash above the operating minimum, money lent overnight included. The bank's own cash goes first; the rest is called back before the purchase is paid for, so cash is never under the minimum for it. The ticket asks the engine (`securityQueue`), which fills the queue on a copy by the same function the month uses | Same file, "buying with the cash there is", and `apps/web/test/trade-ticket.test.tsx`. With the cut taken out, all seven engine tests there were then and two screen tests fail. Five more engine tests, under "with its spare cash lent overnight", and one of the ticket hold the overnight money: three mutations (not counted, not called back, its interest forgotten) each fail at least one |

**The review's cases now.** 1.1 loads and forecasts. 3.9 ties every month. 2.1 leaves $9,000,000 for sale. In 2.2 four sales raise $9.00M once, $28.04M of the $48M is bought and $19.96M is told as not bought.

**Other places that split `made`.** A sale (`made × (par − sold) / par`) is exactly zero when all is sold; a taint moves it whole; a month's repayment does not touch it. 120 runs to the last cent, three kinds of pool from one cent to $18.03M, found only the transfer.

## Points for the reviewer

- **Money lent overnight.** `callFedFunds` returns it in the securities step. What was called back is handed to the funding step in `MonthWork.calledBack` (not saved), so the month's interest is still on the average of what was lent as it opened and as it ends. The change list shows it as cash lent overnight brought back; the funding step may bring back more, on a second line, to restore the cash target.
- **$218,313 is still borrowed in the review's $48M month.** The purchase takes all cash above the minimum when it is filled, and the month's operating costs come after it. That follows the brief's default. The game ends as one that had ordered exactly the $28.04M.
- A sale out of held to maturity now posts its gain to 7520 (held to maturity), not 7510.
- Where a pledge limits a sale, each part is rounded down, as the funding step does, so that no pledge is left a cent short. This holds for securities for sale too.

## Corrections after stage 1's review (findings 2 and 3)

- **2a.** Where an earlier order gives up held to maturity, the ticket and the queue now give that as the reason nothing moves.
- **2b. Said, not counted.** What is raised of an advance or certificates rests on what holds the bank's growth that month. That is set by the regulatory calendar and spent by the deposits the month brings, so the engine cannot say it beforehand by the month's own limits. A guess would promise cash the month may not raise. A row short of cash now reads "There is cash today for $X of it. The $Y ordered in Funding is not counted here: what is raised of it comes in first." The ticket says the same. The note is in the error colour only where what is ordered could not cover the shortfall.
- **3.** Six tests in `securities-orders.test.ts`, one for each line. Each line was broken alone, the four promised draws one by one, and each was caught. So were the two new sentences, by `trade-ticket.test.tsx`.
- Code changed: `TradeTicket.tsx`, one figure added to `SecurityQueueView` (`ordered`), and one export. Nothing the month does was touched, so the pinned games were not run again.
- Run: `securities-orders`, `securities`, `trade-ticket`; types of `sim` and `web`; eslint on changed files; the four browser tests of `treasury.spec.ts`. The ticket was looked at in both themes, before the last change of a clause in its words.
- Rounding down keeps the par sold within the pledge's share. The value of what is left is itself rounded, so a cent's margin is tested on twelve ladders and not proved.

## Taken by default

| Taken | The other course |
|---|---|
| Reclassification waits for the end of the queue. "Give up held to maturity", then "sell all available for sale" in one month sells only what was for sale before, as the ticket shows it | Reclassify at once; a later sale would then take both positions |
| "The cash there" counts money lent overnight. Reason: it comes back without borrowing, which is all 9.R.6 asks. The coordinator reports it to the owner in stage 1 | Leave it out, as first built: a bank that lends its spare cash overnight could then buy little until it changed that setting |
| The ticket lets a purchase beyond the cash be ordered, and says how far it goes. It used to refuse, so an advance ordered the same month could not pay for it | Refuse on the ticket what the month would cut |
| A ladder that is cut is a smaller ladder by the same rule: level rungs, the emptiest first | Cut every rung by the same share |
| What was cut is a line of the change list, not an alert | A new kind of alert |

## Inherited tests changed

- `securities.test.ts`, one: it held the old order. Now sold, then reclassified $3M (was $4M, before the sale).
- `forecast-closure.test.ts`, two: they spent more than the bank had to make it fail in month 24. It now has $24M of surplus and buys $24.5M, and still fails in month 24.
- `promised-lines.test.ts`, three: they drained the bank by a purchase; the operating minimum is set to 0 for it.
- `game.test.ts` (a title and a comment) and `host.test.ts` (a comment): words only.
- `e2e/treasury.spec.ts`: steps added for the ticket.

Five tests in two files relied on a purchase that borrows. I judged that not "many" and changed only their setup.

## Files shared with other units

- **Unit E:** `apps/web/src/engine/host.ts`, one line, and `engine/api.ts`, a method and two types.
- `game/loop.ts` (one method), `index.ts`, `labels.ts` (one change line, one alert's words), `ui/guidance.json` (words only).
- `bin/loan-market-filings.ts` now exports its loader of the shipped data, for the test of 1.1.

## For the records

- Log and decisions: the defaults above, and 9.R.6 as built. `09` §2 should say that orders fill in turn and that a purchase stops at the operating minimum.
- Regenerate `treasury-trade` and `treasury-trade-sale` on the owner's machine. I looked at the ticket here.

## Other faults seen

None beyond the unit. `trustCash` in `securitization.ts` writes out the same operating minimum as the new `operatingMinimum`; they agree today.

## Checks run (Node 24)

- Passed after the last change to the code: `securities-orders`, `securities`, `save`, `economy-game`, `game`, `funding`, `wholesale`, `forecast-closure`, `promised-lines`, `treasury-policies`, `reporting`, `bank`, `finance`, `runs`, `rate-risk`, `trade-ticket`, `host`; types of `sim` and `web`; eslint on changed files; the four browser tests of `treasury.spec.ts`.
- Passed before the change for overnight money, and not run since: `loan-market-filings`, `policies` (sim and config), `change-reasons`, `alert-names`, `worker-imports`, `treasury-desk.spec.ts`. `guidance` passed with the new words.
- A bank that lends overnight for 24 months and orders no trades has the same hash before and after that change, in two styles.
- Random play: 720 bank-months of random orders, 360 of them with the use of spare cash changing, checks on and off. Each month was saved, reopened and played on alike, with a forecast packet every third month. No failure.
- Not run: the whole suite, `pnpm verify`, the calibrations, the other browser tests, and any timing of a month or a forecast.
