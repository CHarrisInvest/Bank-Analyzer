# Stage 1, the money half: 1.1, 3.9, 2.1, 2.2, 3.5, 3.6

Reviewed `3df32bf1` against `3bb2e063` (whose `denovo/` is the same as `d3b98153`). Scripts and outputs: `reviews/money/`; the scripts were run from `r1/denovo/packages/sim/zz-*.mts` (untracked).

**Verdict: FAIL.** The books hold: no fault was found in any posting. Two findings should be mended, both in what the player is told.

## Findings

### 1. Should mend: the fee of a replacement license is still quoted at opening prices (3.6, half mended)

The plan's row for 3.6 asks for one function for "quote, payment and history, on every line". The launch quote is mended. The quote for a new license, once the old one has run out, is not.

- **Shown (reproduced, `zz-lic.mts`).** An insurance agency whose license ends in month 26, played to month 27. Its license panel says the filing costs **$4,500**. The player signs, the month is played, and the applications list and the business's `filingCosts.relicensing` say **$4,809.46** was paid. The price level is 1.0688. The gap grows with the game.
- **Where.** `packages/sim/src/businesses/agency-view.ts:97` (`cost: c.config.agency.filing * …`, shown by `agency-words.ts:32`); `packages/sim/src/businesses/company-license.ts:34` (`cost: (filing?.cost ?? 0) * 100`, shown by `insurer-words.ts` for the insurer and the title companies; read, not run).
- **The board is asked for the same low sum:** `agency-license.ts:29`, `cost: r.cost * 100`. The builder lists this one as an older fault, but not the two quotes.
- **An inherited test holds the old fault as right:** `family-insurer.test.ts`, "stops for want of its review…", expects `filed.cost * 100` to equal `license.cost`.
- **Fixed sums in words, same cause (read).** `config/data/ui/families/agency.json:112`, "The state's license costs $1,500 for each kind of cover it needs", is on the launch form beside the table that now shows the month's prices. Also `agency.json:12`, `insurer.json:871` and `wealth.json:49`.
- **New or older:** the fault is older. It is inside the finding this change says it mends.

### 2. Should mend: two sentences on the trade ticket are false in the case shown (2.1, 2.2; new)

**a. "Nothing is left to move."** (reproduced, `apps/web/test/zz-words.test.tsx`, output `words.txt`)
- Steps: hold $9M of notes for sale and $1M held to maturity. Queue "Give up held to maturity", then "Move all of the treasury notes to held to maturity". Or queue the sale of the held-to-maturity notes first, then the move.
- The queue says "Nothing is left to move." All $9M is there. The reason is that an earlier order gave up held to maturity.
- While the order is still on the ticket, the text is "Nothing of them is left to move: the orders below take it all", and Add is disabled (read).
- Where: `TradeTicket.tsx:140` and `:245`. A purchase in the same place already gives the right reason (`:135`).

**b. "There is cash for $X of it."** (figures reproduced, `zz-adv.mts`; the sentence read)
- Steps: a member of the Home Loan Bank with $18,623,584 free orders a $3,000,000 advance and a purchase of $20,623,584. This is the course the guidance recommends.
- The queue is reckoned with $1,999,999 cut, so the row says in the error style that there is cash for $18.62M. The month takes the advance and buys all $20,623,584. Nothing is cut.
- `securityQueue` does not know of advances or certificates already ordered. The draft's own line says "today" and mentions them; the row in the queue (`TradeTicket.tsx:136`) says neither.
- Least mend: the same "today" and the same remark on the row. Better: count what is ordered.

### 3. Small: key lines that no test holds

Each was broken alone, run against the tests named, and put back.

| Line broken | What would go wrong | Tests run, all passed |
|---|---|---|
| `securities-orders.ts:74`, `position.spare` replaced by `freeToSell` for a held-to-maturity sale | A bank that holds only held-to-maturity securities could sell none of them | `securities-orders` |
| `:77`, rounding down where a pledge limits the sale | A pledge a cent short; the builder claims it cannot be | `securities-orders` |
| `:107`, the check that anything is held to maturity | Giving up an empty book closes it for two years | `securities-orders` |
| `:137`, the month's opening in the ticket's reckoning | Maturing notes shown as saleable, their cash not counted | `securities-orders`, `trade-ticket` |
| `decisions/funding.ts`, the house's minimum under a department head | Ticket and month use the player's own share | those two, `funding`, `treasury-policies` |
| `bank/funding.ts:54`, what is promised to finance companies and asset-based borrowers | A purchase spends it | `securities-orders`, `funding` |

Two more survived and are equivalent, so no gap: the source set to zero (1.1), and what is bought to hold after held to maturity was given up (reclassified at the month's end anyway).

### 4. For the owner's report, not a fault

"The cash there" counts money lent overnight but takes nothing off for money **borrowed** overnight in earlier months. A bank that owes federal funds and takes in deposits can spend them on bonds, and the funding step then borrows the old sum again. It follows the brief's default (read, not run).

## Older faults, unchanged by this

1. **An order can sell what a lender's loan rests on.** `collateralPosition` reckons pledges at the average lendable share of all the securities. After a sale of the class a lender takes, what is left may not secure the loan. Shown on both trees with the same figures (`zz-pledge.mts … 10`): notes and corporate bonds held, $3,191,510 owed to the Home Loan Bank, which takes no corporate bonds. All $8.0M of notes are sold, and the advance stands on nothing. In the random play the pledges were not covered at six month ends of 780; I take this to be the cause and did not trace them.
2. The builder's other older fault 1 (a company at work refused capital in the last month of its agreement: merchant, leasing, dealer, advice and agency lines) is so in the code: `settle.ts`, `permitted`, those lines do not ask for `commit`. Read, not run.

## Checked and sound

- **The review's own cases.** 2.1 leaves $9,000,000 for sale. 2.2 raises $9,002,183.53 once, buys $28,043,559.76 and cuts $19,956,440.24. 3.9 ties at every month. 1.1 on the shipped data is held by the new test, which passes.
- **Random play against my own arithmetic** (`zz-play.mts`): 780 bank-months on 37 invented banks, 1,784 orders in every mix, with date ranges, odd shares, one-cent amounts, advances, changing minimum cash and three uses of spare cash.
  - I reckoned cash, cuts, calls back, prices (each payment discounted), gains, gain accounts, frozen marks released, lots and the closing of held to maturity myself. The rate of a new issue, the pace of prepayment and the month's opening are the engine's. Where a pledge limited a sale I took the par sold from the journal, and checked only that it was no more than ordered.
  - Each month: control totals, frozen total, overnight balance, the bank's own checks, a save with the orders waiting, a save after, both copies alike with checks on and off, and a forecast packet every fourth month.
  - One difference: a cent of a frozen mark in one month, a tie in rounding between my price and the engine's.
- **Cash was never under the minimum for a purchase**, and what was called back was the exact shortfall each time (81 times).
- **Games without orders are the same as the base:** five games of 30 months, three styles, with ladders, pools and purchases held to maturity by rule. State hash and ledger identical at all 50 points.
- **Filing costs posted have not moved:** every line and way that can be signed, launched in two different months on both trees, 368 points. Every journal line and state hash identical.
- **3.5.** A securitization company at work takes capital of one cent and of $100,000; both settle, save, load and play alike. Tried beside an issue of securities, both ways round, and beside a runoff. An advance is now open to it as well and settles; a dividend is refused for its deficit.
- **Mutations:** 17 of 25 were caught by a named test, among them the transfer, the net-zero skip, the pledge limit, taint with nothing sold, the interest on money called back, the cut told, 3.5, and quote, refusal, lists and month of 3.6.
- **Inherited tests that were changed.** Each change is justified. `promised-lines` sets the minimum to 0 to be able to drain the bank, and `forecast-closure` starts with less capital: both still test what they did. The 3.6 tests reckon the fee from the config.

## Not checked

- The browser: no screen was looked at and no browser test was run. The ticket was read as text.
- The whole suite, `pnpm verify`, calibrations and timing.
- Orders during a run on the bank, and in a game on the shipped data beyond the builder's test.
- 1.2 and 1.3, the other reviewer's.
