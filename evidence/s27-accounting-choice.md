# Stage 27C · Matched credit accounting decision requested

Separate from the previously approved split in industry/month.ts. This records a request under the runner's reserved architecture and material policy rule and 9.P1f. A request does not give authority. The approved split and its no-trade verification can proceed independently.

## Why a decision is needed

The confirmed 9.P1 row 27 requires a single settlement, loss transfer and servicing through failure and reload. STATUS 1/12/17/18/22 includes real counterparties and matching led-loan cash flows. The current accounting models handle the same economic event differently.

- 14 §4.6, 22 §5.2, sim/src/industry/credit.ts 466–477 and 507–514. AI applies book-wide losses and collections to cohorts. For unsecured charge-offs it nets collections immediately. Collateral can wait for liquidation. An ordinary AI book has no separate per-credit recovery calendar.
- 9.26.13/35/36, sim/src/businesses/syndication-book.ts 212–226, 244–260, sim/src/credit/delinquency.ts recoveryDue. The agent administers the claim, collecting the participant's share as receipts come due in months 6–24. Example in cents. For a 10,000 charge-off and 1,900 collectible, the owner loses 8,100 and retains the right to 19 receipts of 100. Crediting the 1,900 immediately and passing on the 19 receipts too overstates cash by 1,900. Giving the bank a second independent draw can also put the two owners of one credit into different payment states.
- 06 §2.3 requires separate allowance and deferred loan fees or costs. 9.8.9 provides a position-level precedent for treatment of discount. The discount-as-allowance rule in 6.8.5 is for whole-bank resolution. It cannot cover the premium on a performing-market acquisition. The existing game/programs.ts 489–546 purchases at par. B also fills above and below par. Setting cash equal to face at settlement would undo the verified prices.

## Recommendation for owner

Use one matched-loan record per distinct right with ownership shares and a single servicing and cash-flow history, keeping matched amounts out of duplicate pooled credit processing. Reconcile that record to gross principal and the books' own ACL and capital calculations. Track the difference between consideration and face separately for the buyer. Amortize as yield while paying, accelerate on prepayment, and calculate terminal gain or loss from remaining carrying amount. Record actual receipts once, preserving outstanding claims after charge-off, sale, servicer failure and assumption. Keep ordinary AI book-wide behavior and historical replay unchanged. No new day-one buyer profit, synthetic match or credit authority.

This limits the new work to matched positions, but adds state, reconciliation, performance, W9 and reload checks in C/D. Replacing the whole AI credit model with per-loan schedules would be far larger and would alter inherited economics and calibration. Keeping two independent loss schedules cannot close the required tests. Do not implement this separate extension before the owner decides.

Verify C1–3 and D1–3 on the frozen checklist. Include both sides at par and off par, zero and partial performance, actual claims at each month including the final cent for concurrent recoveries, actual authority and cash after paid reviews, controls, restrictions, servicing, capital, tax, failure, interruption and historical replay. No waiver of remaining gates.
