# Stage 29 design — Insurance underwriting (ID 31)

One insurer per group, a subsidiary of a financial holding company, property and casualty only, home state only. Unit A builds the company, its license, capital and money; B its policies and
claims; C its reinsurance and investments; D the catastrophe, stress, study and exits. Names: line and terms key `insurer`, register `entityBooks.insurers`, order `DecisionPatch.insurer`, config `insurer.json`.

## Files
| File | Holds | Unit |
|---|---|---|
| config `businesses/insurer.json`, `insurer.ts` | every figure of the line; A's are frozen, B to D add blocks before any result of theirs | A–D |
| `insurer.ts` | register, orders, month steps, bars, validation | A, grown by B–D |
| `insurer-capital.ts` | pure risk-based formula, statutory position at a close, what the group gives up | A, inputs by B–D |
| `insurer-book.ts` | pure: policies, earning, claims, reserves by accident month, expenses | B |
| `insurer-cover.ts` | pure: cover, cession, recoveries, float ladder | C |
| `insurer-catastrophe.ts` | pure: events drawn apart from the loss they do; the hundred-year loss | D |
| `insurer-economics.ts`, `bin/insurer-study.ts` | break-even study, valuation | D |

## State
`Desk {id, paid?, officers, seats, policy, pending?, plan?, hire?, exit?, completed?, history}`. The record begins when the company is formed (first capital), `paid` when its setup is: a state counts it from the day it has capital.
B adds `book` (current only): policies in force by county × line (`Float64Array`, home-state counties × 2) and by month written × line (12 × 2), with premium and unearned; `accidents` rows `{line, month, estimate, reported, paid, ceded}` dropped once paid out
(at most 12 property and 36 casualty months). C adds `cover?` and `ladder` (≤ 36 rows). A close holds totals and the month's draws only, about 40 numbers, so 50 years of closes stay under 200 KB and nothing by county or accident month is kept twice. Validation replays the book from the draws of each close.

## Month order
1. Lock (prior close only): order, findings, hiring, costs; B: room for policies from surplus and teams; C: cover in force, float target.
2. Clearing: B: premium won and renewed in the P&C pool; D: events of the month, then attritional luck. Nothing is booked.
3. 9–11 (`feesAndCustomers`, `accrual`, `opex`): B premium, earning, claims, commissions; C recoveries, coupons; A people, platform.
4. 11a: C trades the ladder; the insurer closes, after the group's dealers and before the month's entity orders. Then tax, close, capital, failure. Reports: standing rechecked, a level crossed is told.
Late orders are refused: an order is dated and is signed on the last close.

## Accounts (eleven, right before 1350, none ever used by the bank or the parent)
1660 premiums due (HC 11), 1662 due from reinsurers (HC 11), 1664 cover paid ahead (HC 11), 2380 not yet earned (HC 20), 2382 claims reserves (HC 20), 2384 owed to reinsurers (HC 20), 7192 earned and 7193 ceded (HI 5.d.(4)), 8396 claims and 8397 borne by reinsurers (HI 7.d),
8398 commissions and premium tax (HI 7.d). Payroll 8110, platform 8390, bonds 1320/1325 through 9510, interest 4210, 4221, 4226: existing accounts. Commissions and setup are expensed at once, as statutory books do, so books and statutory surplus differ only by tax assets, which are fully reserved.

## Statutory capital and the group
- Total = root of the squares of: assets, credit, reserves, premiums (12 months, net), catastrophe (net loss of a year in a hundred). Authorized control level = half. Required = the greater of it and the $5M minimum surplus. Reckoned from the company's ledger at any close and never stored, so no save can disagree with it.
- Under the required minimum: no new policies, until capital and the player's restart. Under 200% and 150% of the authorized level: a warning with its plan, no lock.
- Dividend: earnings kept, free cash not held for policyholders, and what is over the player's margin (×1 to ×10, opens at 2) on the required minimum.
- Group (owner, 23 December): the required minimum leaves the group's regulatory capital. Half from Tier 1, all of it CET1, half from Tier 2, what Tier 2 lacks from Tier 1. `corporate/capital.ts` `insuranceDeduction`; shown as `holdingCapital.insurance {required, tier1, tier2}` in the
  parent's review, HC-R schedule and the business view. The insurer's assets stay weighed. The bank's own capital, RWA and category read nothing of it. It ends when the last claim is paid and the license handed back. A trial that leaves subsidiaries closed deducts the last close's.
- The small holding company exemption stays a test of size under $3B; an insurer does not end it (owner). Guidance says so.

## License, approvals, standing
Plan review while de novo, 2-month notice, a six-month state license ($25,000), overlapping; then 6 months to open, 3 with a partner. Board consent `fhcActivity` at launch and each funding. A lapsed license is replaced by the agency's inherited filing (`relicense`, 9.15.14): same review, cost and odds.
Standing of the holding company, license and minimum are each read every month; losing any suspends; only the player restarts. Routes: Partner (a share of a lead company's policies, one officer and one adjuster), Build, Lift-out; Buy ends as a proposal. IDs 29–30 grant nothing here nor this line to them (`power: insurance`, held by this one profile).

## Policies and the premium pool (B)
- The shipped pool (`poolInsurance`) is the P&C premium of a county. It already has a selling side: agencies, cleared in `clearPool`. A carrier is the other side of the same premium, so the insurer never bids in that pool and adds nothing to its total: in each home-state county its premium plus other carriers' premium equals the pool's.
  Read `services.markets` where the pool runs, the same opening figure and growth where no agency was ever opened (`premiumIn(county)`).
- Won = switched premium of the month × the insurer's share of carriers' appeal (price, service, local reach through agents), at most its room. Outside agents get the commission.
- The group's agency may name the company as its carrier (its contract's `carrier` or `alternate.carrier` equals `terms.insurer.company`). What it places with it is then the insurer's premium, once; the commission on it is one figure on both books, the agency's 5.d.(5) and the insurer's 8398, and is
  eliminated in `eliminate` with the unpaid part. While the insurer may not write, its appointment is read as interrupted for new business.
- Term 12 months, earned by the month; cohorts of a month; `written = earned + change in unearned` by cohort. Renewal at the anniversary at the prices of the day.
- Two lines: property (short tail, exposed to catastrophe) and casualty (long tail, not exposed).
- Room: least of net premium to surplus (3 to 1), what surplus over the minimum carries in the formula, and teams × policies a team × utilization. What is over waits a month, then is refused.
- Claims: number and size by line, one lognormal factor a month and line. A first estimate is booked; its error comes out as claims are reported, to income once (`estimate(k)` telescopes to the ultimate). Paid by the pattern. Roll by accident month to the cent.
- Policies: Manual keeps the player's price and bounds; Policy follows them; Delegated prices to a combined ratio and stops growing under 200%. Bounds open at zero: nothing is written until the player sets them.
- Lift-out's portable clients: come at their anniversaries over twelve months out of other carriers' policies, after attrition, unless the dispute is lost (one draw).

## Cover and float (C)
Catastrophe excess of loss, a year, per event: retention and limit in cents, signed by the player each year out of three invented reinsurers ("Reinsurer 1" to "3", dearer ones sounder). Price = limit × rate for the layer × the state's hazard. A recovery is 1662 against 8397, never less gross claim; paid after three months, or
defaulted once. Expired or absent cover changes nothing but the net loss. Float = unearned and net reserves less premiums due; invested up to the policy's share in a ladder of Treasury notes and investment-grade corporates by their classes; marks through OCI, losses on early sales through income once.
No transfer price is ever cash. Group weights: the ladder's items by class, as `childInventory` does; take the company's AOCI out of group common where the group has opted out.

## Catastrophe (D)
`eventsOf(regional, geo, state, month, draw) → Event[]`, `Event {hazard, county, damage: [county, share of building value][]}` and `lossOf(event, inForce by county) → cents` are apart: Stage 33 draws the nation's events once and passes the home state's in the same shape. Frequency = the shipped damaging events a year × season; severity heavy-tailed with the
shipped expected loss as its mean; hurricanes, floods, wildfires and earthquakes reach adjacent counties, at half. `catastrophe.insured`: the one insured share, read by Stage 33 too. Hundred-year loss: from the same frequencies and tail, by bisection, no draw. The bank's incidents (7.6.5), collateral and premises read none of it until Stage 33.
Failure: under 70% of the authorized level at a close the state takes the company over: intake ends for good, runoff, no cash home. The spec's row names no such act: for the owner before D builds it.

## Draws
`disasters` 0: the month's events. `events` 3 attritional claims, 4 reserve error, 5 reinsurer default, 6 lift-out dispute, 7 spare. A forecast and a given economy draw none and take the expected claims and catastrophe; open claims go on.

## Tax, profit, exit, forecast, size
- Tax on book income, 21% and 6%, separate return, allowance in full until its own record supports release; no pooling. Disclosed: real insurers discount reserves and take part of unearned premium.
- Management accounts: the row's capital is the required minimum (20 §5.3), no RWA and no operational add-on beside it; none of the bank's common costs (9.28.39).
- Exit: intake stops; no renewals; claims to the last; severance and one month of the vendor once; then all left goes home by a voted order (`homeward`, 9.28.28). Sale and partner conversion are valued, no buyer, no early proceeds.
- Forecast: the same engine on the bounded packet; nothing in A is drawn.
Save 112 and rule 55, once for the stage. `beforeInsurance` removes the eleven accounts and returns every golden hash of Stage 28.

## Checklist map
| ID | File | Test | Unit |
|---|---|---|---|
| A1, A2, A3, E3 | authority.json, powers, agency-license, lifecycle, insurer | insurer-authority | A |
| A4, O1–O4 | insurer-capital, corporate/capital, payout | insurer-capital | A |
| A5, E2, E8 | settle, entity-validation, insurer | insurer-guards | A |
| E1 | catalog, selectors, health, run.ts | insurer-guards, config insurer | A–D |
| B1–B5, E6 | insurer-book, clearing, books | insurer-book, insurer-pool | B |
| C1–C4, E6 | insurer-cover | insurer-cover | C |
| D1–D4, E4, E5, E7 | insurer-catastrophe, -economics, bin/insurer-study | insurer-catastrophe, -study, -exit | D |
| F1, F2 | coa, previous-books | insurer-guards, scratch hash proof | A |

## Defaults proposed (other course)
1. 9.29.1 One statutory line: the greater of the authorized control level and a $5M minimum surplus (two tests; the level alone, which is nearly nothing for a new company).
2. 9.29.2 Higher action levels are read on the authorized level alone and warn (on the required minimum: a new company would be warned from its first day).
3. 9.29.3 Half and half between the tiers, an odd cent and any shortfall to Tier 1 (all from Tier 1; or 200% of the authorized level, which the rule's own preamble may mean: the owner's source check).
4. 9.29.4 The insurer's deduction is taken after the thresholds for mortgage servicing and timing tax assets (before them, which lowers both thresholds a little).
5. 9.29.5 An own power, `insurance`, held by one profile (reuse `registered`).
6. 9.29.6 A lapsed license is replaced by the agency's filing, six months and $25,000 (a renewal order at no wait).
7. 9.29.7 Formed in one payment of its minimum surplus and setup (build it up by instalments under a pending license).
8. 9.29.8 The bank may lend to it under Regulation W against its own cash, less what is held for policyholders; the loan adds nothing to surplus (9.17.4's ban).
9. 9.29.9 The margin on dividends opens at 2 and is the player's (none; or the state's own dividend rule).
10. 9.29.10 Capital may be added at any time while suspended, and in runoff up to what it owes or lacks (only what it owes).
11. 9.29.11 Officers are paid from the month of setup, underwriting teams from hiring (all from hiring).
12. 9.29.12 The bank's supervisory hold on growth and a run on it do not stop the insurer; a bar on activities, compliance and an unresolved outage do (as every desk).
13. 9.29.13 While the holding company's standing is lost, no capital can go in either, as for every subsidiary (allow it for policyholders' sake).
14. 9.29.14 Capital in the management accounts is the required minimum alone (the larger of it and 12% of RWA; or an operational add-on).
15. 9.29.15 W8 figures of unit A in `insurer.json`, frozen before any result.
