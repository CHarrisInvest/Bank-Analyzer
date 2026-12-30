# Review of the follow-up: open items 165, 166, 167, 169

Reviewed: `git diff 5b34dd32 HEAD -- denovo` at `01ebafc2` (rule version 67). Node 24. Scripts: `/tmp/claude-0/s/764432006832/scratchpad/reviews/probes/`, output in `reviews/logs/`. They run from `packages/sim` with `pnpm exec tsx bin/<script>`. "Before" is the tree at `5b34dd32`.

**Verdict: FAIL.** Two findings should be mended (1 and 2), five are small. Items 166 and 169 are sound. The arithmetic of 165's sales, and 167 where one or both promises stand alone, are exact to the cent.

## Findings

### 1. Should mend. New. A bank lends on money its funding step no longer raises, and can fail for want of cash (165)

`fundingRoom` (`bank/funding.ts`, about 159 to 200) starts from the new `freeToSell`, but after the sale it still takes the sale off the old average (`spare - free`, with `lendable` of the mix before the sale). `fundBank` now reckons on the mix that is left. The two agreed closely before; now `fundingRoom` promises Home Loan Bank money that rests on notes the sale has taken. With funding run by hand (`limitsBind` off), `moneyToLend` uses that promise alone. The screen's lending capacity is the same figure.

Reproduced in play on the default config with checks on (`zz-165d.mts saleFirst plain 2.5e10`):
- Hands-on bank, $40M of capital, $9M of Treasury notes for sale, corporate bonds held to maturity, a $4.9M advance for a term resting on securities.
- Waterfall: sell securities first, Home Loan Bank overnight second, the other steps off. No real estate lending. All spare cash goes into corporate bonds for five months, then no deposit product is offered.

| | Capacity told as month 6 closes | Month 7 |
|---|---|---|
| Before | $11.23M | Cash $0.78M, bank active, collateral short by a reported $58.8M |
| Now | $7.65M | **Cash −$1.47M, bank failed** (`liquidityFailure`), $4.15M of notes still held |

- Five variants of size and lenders: three fail now and lived before, two fail in both.
- Cause shown: with `spare` reckoned again after the sale (`pledge(sellFrom(...))`, tried and taken out), the same bank is told $4.55M, turns $1.9M of loans away and lives, as do the two other failing variants.
- By unit (`zz-165c.mts`, 2,317 random banks that lend all they are told they may): with the two steps in either order, 129 end over $1,000 shorter of cash than before and 43 less short. Largest gap: told $23.1M, raises $19.0M.
- The house's own order differs by about 0.5% of capacity at most. With brokers and the discount window left on after the sale, none of three games failed.

`follow-up-a.md` names the mismatch ("can put the sale step too high") but not that lending rests on it. No test compares `fundingRoom` or `lendingCapacity` with what `fundBank` raises.

### 2. Should mend. The new "Maximum" is untrue when the holding company has signed money to a company of its own (167)

`supportMost` (`governance/consent.ts`, about 75 to 82) takes off the other promise, the bills and the debts, but not orders already signed for the same cash (`entityBooks.pending`, owner 2). Those are paid before the contribution.

Reproduced (`zz-167c.mts`), financial holding company with $57,847,671.40 free, month 25:
1. Sign $2,000,000 of capital for its advisory company. Accepted.
2. The contribution's ticket still says "Maximum $57,839,152.77", the figure without that order.
3. Sign that maximum. Accepted by the board.
4. The company gets its $2M. The contribution is **denied**, "Support cash committed or unavailable".

This is not a bill that comes later: it is signed, known and due before the promise. The denial itself is older (same result before); the printed maximum is new. The other way round (contribution first, company capital second) is also accepted and then denies the contribution; that follows the builder's rule on later bills, and is listed below as older. By reading only: a listing's one-off costs signed in the same month, and capital for an insurer's policyholders beside an answer, take the same road.

### 3. Small. New. "Available for sale and not pledged" can be far under what one class fetches (165)

`TradeTicket.tsx` 192, `Securities.tsx` 214 ("could be sold today") and `Funding.tsx` 405 show `freeToSell`, the most of an *even* sale of everything. Orders now go by class (`mostOfClass`).
Reproduced (`zz-165e.mts`): $4M of notes, $13M of corporate bonds, $3.5M owed to the Home Loan Bank. The figure says $1,507,298.78; the order for the corporate bonds fetches $13,001,559.76, and the same ticket says so. Before, both were $1,507,298.78. The money is right; the words are not.

### 4. Small. New. A limit for an answer that is refused below itself (167)

`filingStanding` (`game/applications.ts` 495) shows `max(supportMost, what is signed)`. Reproduced (`zz-167e.mts`): answer signed at the most, $1,014,382.01; then a rating ordered ($25,000). The limit shown stays $1,014,382.01. Lowering the answer by a cent, by $10,000 or by $24,000 is refused ("Lacks unencumbered parent cash"); only the exact old sum, or $989,382.01 and less, is taken. The signed answer survives the refusal.

### 5. Small. Key lines no test holds

- `beyondLoans` without customers' repurchase sweeps (`customerRepo`): `pledged-sales`, `treasury-management` and `wholesale` all pass. The code is right; my own arithmetic covers it. The new test leaves sweeps out.
- `ownerBills` without a listing's yearly costs (`corporate/ratings.ts`): `support-consents` passes.
- `unsigned(b.terms)` and `commit && set` in `permitted`: the line tests I ran pass without them. Both look to be held by other checks as well.

### 6. Small. New. Two comments stand over the wrong function

The comment of `service` is now over `monthInterest` (`corporate/instrument-books.ts`, about 124), and that of `payable` over `stateFee` (`businesses/title-company.ts`, about 221).

### 7. Small. The refusal at a cent over the maximum gives no reason

The contribution comes back as `instrument / notAllowed`. The ticket shows the maximum but nothing says it is what the company's bills leave. By reading.

## Older faults, seen and left

- Company capital signed *after* a contribution for all the cash is accepted, and the contribution is then denied: `ownerFree` does not ask what is promised.
- Two of the five variants in finding 1 failed before this change too (−$0.34M and −$0.44M): the promise ran ahead of the funding step there already.
- `fundingRoom` leaves out the Home Loan Bank's stock and the interest, up to about 5% of what it promises.

## Checked and found sound

**165.** My own arithmetic, lender by lender from the holdings, over 46,305 sales in turn on about 65,000 random banks (`zz-165.mts`): three lenders, every class, for sale and to maturity, public funds, sweeps, loans and securities together, part shares, date ranges, one-cent sales.
- No sale left a lender or a secured deposit uncovered.
- None was cut where $1,000 more would have uncovered nobody. (First run: my probe sold from the wrong designation after a sale to maturity; mended. The three left in the second run sold nothing in the probe itself.)
- A bank already short sells nothing, as before.
- `fundBank`: none of the random banks was left short of collateral, where 28 to 77 were before.
- `fundingAhead` agrees with `fundBank` within whole lots of brokered money and terms (up to $8,900 on $53M).
- The ticket and the month fill by one function.

**166.** Every one of the 21 company lines, 2,646 orders in each tree (`zz-166.mts`): approved, formed, at work, winding down, and formed then wound down; the three months before the end to two after; capital of a cent and of $100,000, setup, advance, dividend.
- Every order taken was paid.
- Every difference from before is the one the rule names: at work, nine lines and their advances are now taken in the last month; formed or not yet formed, seven or eight lines are refused in the last two months and after.
- The builder's wider cases are right. A formed insurer that stopped is refused capital, but files a new license, starts again and is then given capital and its setup; so do an agency, a title and a settlement company. I found no dead end, and no payment refused that should pass.
- With bills unpaid in the very month the agreement ends (`zz-166c.mts`, 13 lines): the cure is taken and paid, saved and loaded alike. Leasing companies wind down there, and more than they owe is refused as it is signed.

**167.** (`zz-167d.mts`, `zz-167a.mts`, `zz-167e.mts`.)
- With a line of credit, with a term loan through its quarters and its last month, and with a rating's yearly fee: over 16 months the most is accepted and paid, a cent more is refused, and exactly nothing is left over.
- Answer and contribution together, both ways round: both paid.
- After an answer at the most, a rating, the bank's rating or a plan amendment leaves the save readable, and month, save and forecast packet agree. Repayments, issues and dividends are refused at that point, or come to nothing.

**169.** Quote, cash check, payment, record and load read one `stateFee`. The two texts name no sum and the order states it. Flat fee put back in three places: each caught.

**The same games.** 60 months ALPHA `a85e21f1990583fc`, 36 months BETA hands-on `d379d36c28b12878`, 48 months GAMMA chair `2c3213656ea6cd14`: the same hash in both trees. The two pin files are unchanged in the diff.

**Tests.** The seven files of the change pass (258 tests). Of 25 lines broken one at a time, 21 are caught by a test (two of those outside the files of this change); the other four are in finding 5. The changes to inherited tests are justified: each follows from the owner's rule or the new fee, and the refusals in `support-consents` are still tested, by a bill nobody knew of.

## Not checked

The whole suite and the two pinned test files (left to GitHub); browser tests and the screens as drawn (words read in the source); speed, beyond the builder's own figures; the same rules in a game with county markets; sales while the emergency facility is open (by reading: as before). The records still list the four items as open.
