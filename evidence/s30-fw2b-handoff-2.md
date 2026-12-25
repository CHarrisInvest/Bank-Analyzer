# Stage 30 correction round 2, unit b
Two assertions added in `test/community-shares.test.ts`; no source line changed, no figure moved, unit a's files untouched.
| Line | Test | Line broken |
|---|---|---|
| `game/cra.ts` `developmentCost` | "is told on the act's view at what is still paid for it, in the month's dollars": nothing, a quarter, all and half again held | Caught |
| `corporate/history.ts` `'community.fund'` | "is an investment in the cash flows": first payment against the same bank without it, and an installment | Caught |
Both are in `probes/errors.json` (each added by name; 100 entries as I left it). `community-shares`: 21 passed. Typecheck of sim: my files clean. eslint: 0.

# Rows of funds and credits for the table of readers
"Bank" is the bank's own figure, "group" the holding company's. Funds are only ever the bank's. A share of a fund is no loan, no deposit, no security and no earning asset, and has no allowance: readers of those rightly leave it out.
| Reader | What it takes of a fund or a credit | In it? |
|---|---|---|
| **Balance sheet and ties** | | |
| `bank/bank.ts` ties | 1478 to the register; 1620 and 1625 with credits carried and supported | Yes |
| Statements, RC / HC 11, RC-F; `measures.totalAssets` | Carrying amount, by account | Yes, bank and group |
| `corporate/validation.ts` (basis, schedule, 1620) | Credits carried, used, taken back; refused on a parent or a child | Yes |
| `game/reporting.ts` earning assets, margin, loans | Nothing: pays no rate | Rightly out |
| `bank/catalog.ts` `loanLeaves`, `credit-views`, past due, nonaccrual, Texas, exams' and insurance's late loans | Nothing: no loan | Rightly out |
| **Income and tax** | | |
| Income statement | Impairment in RI 7.d, amortization in RI 9 | Yes, bank and group |
| `bank/tax.ts`: base, current, deferred, reserve, release | Losses, impairment added back, credits, taking back | Yes |
| `corporate/reporting.ts` returns against income tax | Amortization beside current and deferred | Yes |
| `game/reporting.ts` `releaseBenefit` (Forecast, bridge, governance, ratings, earning power) | The month's whole deferred benefit, credits in it | Yes |
| `game/month/bank.ts` `taxOutlook` | Losses to come; a write-off of the last year stays in the yearly cost | Yes; the second as for every one-time cost |
| `month/bank.ts` net charge-offs, provision | Nothing: a write-off of a fund is an expense | Rightly out |
| Cash flows: investing | Money paid in | Yes, now tested |
| Cash flows: operating | Impairment and amortization as adjustments with no cash; tax paid and refunded | Yes |
| `corporate/earning-power.ts`, `governance` recurring result | Impairment as part of cost | Yes, not treated as one-time; inherited |
| **Capital** | | |
| `bank/capital.ts` items, `listed` | Carrying amount at 100%, installments at 20% | Yes |
| `bank/capital.ts` `netDta`; `corporate/capital.ts`; `corporate/planning.ts`; `capital-views` deducted deferred tax | Supported credits out of CET1, risk weights and leverage assets | Yes, bank and group |
| Community bank leverage test | Installments not yet due | Yes |
| `corporate/payout.ts`, `settlement.ts` trials | Through the bank's own measure | Yes |
| `game/capital-views.ts` groups | Funds under other assets, installments under commitments | Yes |
| Group's stress loss | Nothing: no loan. A failed fund is in no stress | Out; not asked by any spec |
| 15% public welfare count | Carrying amount and what is still to pay | Yes |
| Lending limits | Nothing: no loan to one borrower | Rightly out (row 9.30's default) |
| **Liquidity and rates** | | |
| `bank/liquidity.ts` stress draw, stable funding | Installments among commitments; carrying amount among other assets | Yes |
| Liquid assets, collateral, funding room | Nothing | Rightly out |
| `bank/rate-positions.ts`, gap, income simulation | Nothing: no rate | Rightly out |
| Economic value of equity | At its carrying amount, unmoved by rates; credits are not discounted afresh | In, at book |
| Treasury's securities rule | An installment due is not held back | Out: q2's and p2's note, open item, Stage 34 |
| **Supervision and the act** | | |
| Insurance assessment base, exam's capital and earnings | Total assets, Tier 1, income | Yes |
| `game/cra.ts`: record, cost, view (cost, held, booked, level); satisfaction | What is held by the bank and its corporations | Yes; the view's cost now tested |
| Act's service test | The level set, not what is held | By default, told in guidance |
| **Accounts of the line** | | |
| `businesses/profit.ts` balance, risk weight, funding charge, cost, tax by desk, cash | All of it | Yes |
| The same: `originations`, and the memo of expected losses | Loans paid out alone. Money into funds is in neither, nor is a fund's usual write-off | Out: a memo of credit losses, in no result or return on capital |
| `health.ts`, `communityView`, valuations | Shares, credits left, what a failure could take back | Yes |
| Forecast | Signed funds go on, usual failure and write-off | Yes |
| **Screens as they are (Stage 35)** | | |
| `Reports.tsx` returns grid | Shows current and deferred; amortization only in the detail, so the two columns do not add up to income tax | Out: Stage 35 |
| `Capital.tsx` item names | No name for `community:N:funds` and its fellows, nor for the dealer's items before them | Out: Stage 35 |
**Nothing left out in unit b's engine code.**

# The study on what the accounts charge
**Checked first, in played months** (`community-study`, "on a fund / a deposit / a loan"): the desk's own row charges each the Treasury curve at its life **and half a point over it**, to the cent. That is two charges, not one: 0.15 points for the right to repay early, and **0.35 points for money of a year or longer** (`transferRate`, the Home Loan Bank's term spread). The study had left out both on funds and the second on loans. The order named the first; I put in both, because the study is to stand on what the accounts charge. With the 0.15 alone the figures are in the last table.
Changed: `community-economics.ts` (`overCurve`, used for funds, loans and a new line for deposits alone), the worksheet (0.35 + 0.15 written by hand), the margin of `community-view.ts` (one line: the guidance quotes it). The accounts, bands, prices, cases and shared costs ($48,029.84 and $52,076.27) did not move, nor did the yields, which are before funding.

| $3 billion bank, own desk, middle prices | No shared costs | By revenue | By risk weight |
|---|---|---|---|
| Break-even paid in | $21.9M | $69.1M | $73.1M |
| Can hold (its tax) | $54.8M | $54.8M | $54.8M |
| A year at that | +$292,702 | −$128,039 | −$163,486 |
| Payback | month 94 | never | never |
| Bad case: break-even against $27.4M | $29.8M, never | $94.0M, never | $99.4M, never |
| Partner's desk: break-even | $9.7M, month 85 | $60.1M, never | $64.4M, never |
| Of 108 cases can break even / pay back | 77 / 68 | 23 / 16 | 23 / 14 |
| Ordinary, of 54 | 48 / 42 | 16 / 12 | 16 / 10 |
| Bad, of 54 | 29 / 26 | 7 / 4 | 7 / 4 |
| By bank $1B, $3B, $10B: break even | 15, 27, 35 | 0, 6, 17 | 0, 6, 17 |
| The same: pay back | 6, 27, 35 | 0, 3, 13 | 0, 3, 11 |
| By price, cheapest, middle, dearest: break even | 33, 24, 20 | 17, 6, 0 | 17, 6, 0 |
| Own desk, partner's: break even | 32, 45 | 10, 13 | 10, 13 |
| Paid in: below, within, above the band | 0, 72, 36 | 0, 0, 108 | 0, 0, 108 |
| Months: within, above, none | 44, 24, 40 | 8, 8, 92 | 8, 6, 94 |
| A second team undoes a profit | 2 | 3 | 5 |
**Misses, kept:** new markets yield 4.90%, under 5% in 72 of 108 cases on each basis, as before. The base case on its own costs stays inside its bands. In the bad case even a desk with no shared costs no longer covers itself: it needs $2.4 million more than its tax lets it hold. With shared costs every case is over the band of what is paid in.
**Loans alone:** at the middle price no amount covers the desk: 0.75 points over the curve, less 0.4 of losses and half a point charged, is 0.15 points short. Only at the dearest price is there a margin (0.35 points: $76.5 million). The guidance now says "At them no amount of lending covers the desk's costs" in place of $133.8 million. **Deposits alone:** never, at any price.
Sentences: "Counted as the accounts count it, half a point over the Treasury curve on all it holds, an own desk at a $3 billion bank breaks even at $21.9 million paid into funds and earns back its start by month 94, before shared costs. With them it would need $69.1 or $73.1 million and has tax for $54.8 million."
These replace every study figure of `b1-handoff.md` and `fw1b-handoff.md`.

| With the 0.15 points alone, for comparison | None | By revenue | By risk weight |
|---|---|---|---|
| Break-even; payback | $19.6M; month 83 | $61.7M; never | $65.3M; never |
| Break even / pay back of 108 | 84 / 74 | 30 / 23 | 25 / 19 |

**In a unit a file:** one assertion of `test/community-cash.test.ts` ("previews an order ...") asked for a break-even above $10 million and now asks for none.

**For Stage 34:** the accounts add 0.15 points for the right to repay early to all this line holds (`profit.ts`, the communities' row), though a share of a fund and a deposit cannot be repaid early. Only its loans can. Taking it off them would better the desk's row, and move the shared costs by revenue and the study with it.

## Checks
| Command | Exit |
|---|---|
| `community-study` 12 tests, `community-shares` 21, `community-routes` 14, that one of `community-cash` | 0 |
| Typecheck of sim; `eslint` on the files changed | 0 |
| `sim:run --community-example` twice | 0, same bytes; its study cases change, its shared costs do not |
| Deliberate errors: the charge left out of the study, of the view, of the accounts | 3 of 3 caught. `errors.json` 102 |
