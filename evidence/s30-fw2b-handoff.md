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
**One difference seen, left alone:** the accounts charge the desk's holdings the curve's rate and 0.15 points for the right to repay early, funds and deposits too, though neither can be repaid early. The study charges funds the curve alone. On what a share carries it is worth about 0.05 cents a year on each dollar paid in: the base break-even would be near $19.7 million, not $18.7 million. Changing it moves the desk's row and the shared costs by revenue, so it is for the records or a later stage.
