# Unit A: securities and trades (1.1, 3.9, 2.1, 2.2)

Branch `claude/review-9-unit-a`, four commits over `3bb2e06`, one a finding. **No pinned game moved, no config figure moved, no save or rule version needs raising** (no saved field was added or changed).

## What was built

| | Mend | Tests that fail without it |
|---|---|---|
| 1.1 | `transferToHeldToMaturity`: the whole of a holding moves the whole of what was bought of it, and the source is set to zero. The strict check is as it was | `securities-orders.test.ts`, "moving a pool into held to maturity": the review's bank on the shipped data ($18.03M, checks on and off), 300 sizes and ages, a part and then the rest |
| 3.9 | `beginSecuritiesMonth` amortizes holding by holding, whatever the net | Same file, "what is frozen…": the review's two bills; a holding that comes due against one that offsets it. A property test holds the ladder to its total, its account and equity at every close |
| 2.1 | New `game/securities-orders.ts`, `fillSecurityOrders`: a sale takes the lots named, as far as pledges leave. What is left in held to maturity, in every class, is reclassified once the last order is filled. Nothing sold, nothing given up | Same file, "selling out of held to maturity": the $9M stays, what is left is reclassified in every class, a second order. These five fail on the old code. The cases for pledges, no fill, giving up and frozen marks call the new function, so they cannot run on the old code |
| 2.2 | A purchase is cut to the cash above the operating minimum. The ticket asks the engine (`securityQueue`), which fills the queue on a copy by the same function the month uses | Same file, "buying with the cash there is", and `apps/web/test/trade-ticket.test.tsx`. Seven engine tests and two screen tests fail with the cut taken out |

**The review's cases now.** 1.1 loads and forecasts. 3.9 ties every month. 2.1 leaves $9,000,000 for sale. In 2.2 four sales raise $9.00M once, $28.04M of the $48M is bought and $19.96M is told as not bought.

**Other places that split `made`.** A sale (`made × (par − sold) / par`) is exactly zero when all is sold; a taint moves it whole; a month's repayment does not touch it. 120 runs to the last cent, three kinds of pool from one cent to $18.03M, found only the transfer.

## Points for the reviewer

- **$218,313 is still borrowed in the review's $48M month.** The purchase takes all cash above the minimum when it is filled, and the month's operating costs come after it. That follows the brief's default. The game ends as one that had ordered exactly the $28.04M.
- A sale out of held to maturity now posts its gain to 7520 (held to maturity), not 7510.
- Where a pledge limits a sale, each part is rounded down, as the funding step does, so no pledge is left a cent short. This holds for securities for sale too.

## Taken by default

| Taken | The other course |
|---|---|
| Reclassification waits for the end of the queue. "Give up held to maturity", then "sell all available for sale" in one month sells only what was for sale before, as the ticket shows it | Reclassify at once; a later sale would then take both positions |
| "The cash there" leaves out money lent overnight, which comes back only in the funding step | Count it: no borrowing would follow. As it is, a bank that lends its spare cash overnight can buy little until it changes that setting. **Worth the owner's look** |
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

- Passed: `securities-orders`, `securities`, `save`, `economy-game`, `game`, `funding`, `wholesale`, `forecast-closure`, `promised-lines`, `treasury-policies`, `reporting`, `bank`, `finance`, `runs`, `rate-risk`, `loan-market-filings`, `policies` (sim and config), `guidance`, `trade-ticket`, `host`, `change-reasons`, `alert-names`, `worker-imports`. `rate-risk` ran once the cut was in, before the ticket was built.
- Passed: types of `sim`, `web` and `config`; eslint on changed files; the six browser tests of the treasury files.
- Random play: 360 bank-months of random orders, checks on and off, each saved, reopened and played on alike, with a forecast packet every third month. No failure; 180 cuts, 17 reclassifications.
- Not run: the whole suite, `pnpm verify`, the calibrations, the other browser tests, and any timing of a month or a forecast.
