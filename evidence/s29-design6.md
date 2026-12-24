# Stage 29 design — Insurance underwriting (ID 31)

One insurer per group, a subsidiary of a financial holding company, property and casualty only, home state only. Unit A builds the company, its license, capital and money; B its policies and
claims; C its reinsurance and investments; D the catastrophe, stress, study and exits. Names: line and terms key `insurer`, register `entityBooks.insurers`, order `DecisionPatch.insurer`, config `insurer.json`.

## Files
| File | Holds | Unit |
|---|---|---|
| config `businesses/insurer.json`, `insurer.ts` | every figure of the line; A's are frozen, B to D add blocks before any result of theirs | A–D |
| `insurer.ts` | register, orders, month steps, bars, validation | A, grown by B–D |
| `insurer-capital.ts` | pure risk-based formula, statutory position at a close, what the group gives up | A, inputs by B–D |
| `insurer-book.ts` | pure: policies by month written, earning, claims and reserves by accident month | B |
| `insurer-policies.ts` | the market of its state, room and price, the month's customers, appointment of the group's agency, postings, ratios | B |
| `insurer-validation.ts` | every close worked again from what it recorded, tied to its ledger and to the agency's closes | B |
| `bin/insurer-market.ts` | invented market of three counties, an agency and an insurer; the policies' part of the example | B |
| `insurer-cover.ts` | pure: the storms' law read for a layer, reinsurers and their price, cession, recoveries, failure | C |
| `insurer-float.ts` | pure: bonds, their market, coupons, sales, purchases, what is invested | C |
| `insurer-storms.ts` | pure: how a state is struck and how hard (`strikesOf`), the month's events (`eventsOf`) apart from what one costs (`lossOf`), the average between two amounts, the storm of a hundred years | D |
| `insurer-catastrophe.ts` | `stormsOf`: the month's events put on one company's policies; the seam unit C left | D |
| `insurer-economics.ts` | break-even study, valuation of a sale and a conversion | D |
| `bin/insurer-study.ts`, `bin/insurer-disaster.ts` | the study worked again by hand; the example of storms, takeover, way out and study | D |

## State
`Desk {id, paid?, officers, seats, policy, pending?, plan?, hire?, exit?, completed?, history}`. The record begins when the company is formed (first capital), `paid` when its setup is: a state counts it from the day it has capital.
B adds `book?` (current only, dropped when the company is wound down): `counties` of the home state, `pool` and `own` by county (`Float64Array`, cents a year), `rate`; `outside` and `agency`, policies by the month written `{month, premium, base, unearned}` (at most 12 each); `accidents` `{line, month, ultimate, booked, paid}`, dropped once paid
(at most 12 property and 36 casualty months). Also `appointment? {agency, share}` and `moves?` (whether a hired team's customers may follow). A close holds `work?`: about 45 numbers of the month. `quote` and `next` live in the plan only, between lock and close. C adds to the desk `cover?` (as signed, with `from`; dropped by the lock after its twelfth month) and `failed?` (numbers of reinsurers that failed it), to the book `ladder` (bonds `{kind, due, par, rate}`, at most two bought a month and 36 months long, so ≤ 72 rows), to a claim `storm?` and `cover? {reinsurer, retention, limit, received}`, and to the work of a close `storms?`, `cession?` and `float?`, each there only when something is in it. A close holds totals and the month's draws only, about 40 numbers, D adds to the desk `seized?` (the close at which its state took it over), to the book `worst?` (the storm of a hundred years for a cent of property premium), to the work of a close `worst?` (as the month opened and closed) and `expected?` (a month that draws none), and to a close `estate?` (the last one of a company its state took over: no work, no people).
So 50 years of closes stay under 200 KB and nothing by county or accident month is kept twice. A full save's validation replays the whole book from the first close; a packet and a tick check the identities, the ledger and the last register.

## Month order
1. Lock (prior close only): order, findings, hiring, costs; B: `quoteOf`, the price and the room for policies, with what of it is left for the group's agency; C: an ended cover goes, a signed one begins, terms of investment.
2. Clearing: the agencies' own contest first, the group's agency placing with the company inside its room; then B `clearInsurers`: renewals, outside agents' offers, claims with their luck and first estimates C: a relied-on reinsurer may fail; storms (D) enter as claims of their own under the cover in force, or their average where none is drawn; what reinsurers bear, pay and cost. Nothing is booked.
3. 9–11: B `bookInsurers` in `feesAndCustomers`, after the agency has booked: last month's premium collected, commission, tax, refunds, earning, claims, then claims paid out of the cash there is; C coupons, bonds due, cover and recoveries before claims, and bonds sold if cash would not reach claims, people and arrears; A people, platform (`opex`), after claims.
4. 11a: C buys, or sells what an instruction put out of bonds, and marks what is held; the insurer closes, after the group's dealers and before the month's entity orders. Then tax, close, capital, failure. Reports: standing rechecked, a level crossed is told.
Reports: a close under 70% of the authorized level is the state's (`seized`); the next lock signs the runoff in its place; the lock after a close that could not pay, or that had nothing left to do, plans the hand-over, booked with the month's premium.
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

## Policies and the premium pool (B, as built)
- The shipped pool (`poolInsurance`) is a county's P&C premium. Agencies are cleared in it (`clearPool`), and that is its selling side. The insurer is a carrier behind the same premium: it never bids there and adds nothing to the total. In every home-state county: agencies of the group (whoever they place with) + the company's policies with outside agents + the rest = the pool.
  `pool` follows `services.markets` where the agencies are cleared and the county's income elsewhere; an agency that opens later starts from the figure the company already has (`asKnown`), so a county never has two sizes.
- Customers: those of others who change companies (the pool's own rate) × the 60% independent agents place × the part of the state's agencies the company's teams reach (40 a team over the ramp, a partner's 100) ÷ 8 companies an agency shows × the price's pull. A hired team's customers come on top over 12 months, out of others' anniversaries.
- One policy is a package, 45% property and 55% casualty; the two lines share cohorts and part ways in claims. Cover is 12 months; a month earns `round(unearned / months left)`, so nothing is left at the end. `base` is the same cover at standard rates, on which claims are reckoned: a cheaper policy costs the same claims.
- Outside customers cancel at the agencies' rate (0.2% a month, unearned part given back, commission on it recovered) and renew at 89%, more or less by price. Where the group's agency sells more of a county than others leave, those policies are lost (`moved`).
- The group's agency: the player appoints it by an order of the insurer's (`appointment {agency, share}`), not by a carrier's name in the agency's contract as first planned: contracts cannot be changed after launch, so only an agency opened later could have been used, and one carrier could not refuse a part. The agency places that share of its new property and casualty premium, renewals first, no more than
  the room it is told at lock; the rest goes to its outside carriers, so its sales are the same with the company as without while the company takes customers on. Once it stops, those who move to another carrier count as replaced (the agency's inherited rule), its score falls and it loses some of them: up to 4.5% of its customers in the review's trial. Its rows are the register the company's `agency` cohorts are read from. The commission is computed once, in `insuranceClose` (`company`), and stands on both books: 8398 and the agency's income, the unpaid fifth a claim on one side and less 1660 on the other. `eliminate`,
  HI 5.d.(5) and the management accounts' eliminations take it out (`commissions` in `books.ts`). Suspended, unfunded or winding down, the company takes nothing more and the agency's customers go to its other carriers at their anniversary. When the agency ends or hands over its book, outside agents look after the rest. A name stands for one company (`nameTaken`).
- Room: the least of the player's bound, three times surplus (not by hand: 9.29.51), teams × 5,000 policies × utilization, and what the formula still carries after commission and tax on new business. Renewals, then the agency, then those who waited, then new customers; over that they wait one month, then are refused.
- Claims: each accident month × line has an ultimate (expected × one lognormal factor whose width depends on the number of claims) and a first estimate (× a second factor). `estimate(age) = booked + (ultimate − booked) × known(age)`: the error reaches income once. Paid by a pattern, oldest first, as far as cash goes; what is due and unpaid is `late` and suspends the company. Views never show the ultimate, the luck or the error.
- Agents remit the month after, net of commission (1660). Premium tax 2% on written premium less refunds, paid at once.
- Manual: the player's price and bounds. Policy: a step dearer after 12 months in which claims, commissions and tax took over 90% of premium. Delegated: also the dearest over 100%, and stays over twice the authorized level. Never under the player's price or over a bound. `writing` is absent until the player sets it: nothing is written.
- Projections take expected claims, and open claims at their reserve: the forecast knows no more than the company. A given economy draws nothing either, but open claims end at what they come to.

## Cover and float (C, as built)
- Cover is catastrophe excess of loss for twelve months from the month it is signed in, for each storm: over the retention, up to the limit. `engine.insurerCover(state, id, {retention, limit})` gives what each reinsurer asks; the order carries the same five figures (`cover {reinsurer, retention, limit, premium, basis}`) and is refused if any differs, if cover is in force,
  or if the first quarter is not in cash. It may be signed suspended, and winding down while anybody is covered. No mode signs or renews it: when it ends the change is told, and storms are the company's own.
- Price = the greater of the reinsurer's least rate × limit and its load × the loss expected in the layer, from the shipped law of `regional/model.ts` (damaging events a year, Pareto tail) on the buildings behind the premium: property premium × `catastrophe.values` × `catastrophe.insured`. `perilsOf` and `layerOf` are the same storms D must draw from. No footprint over neighbors is in it.
- It is priced for a basis: property premium half way from what is in force to the ceiling of the last lock, at least $1,000,000. Over the basis the month's price rises in proportion, owed the month after (2384). A quarter is paid ahead (1664). Cost at 7193, a twelfth a month.
- Three reinsurers, numbered; the next number of a kind takes the place of one that failed. `events` 5: one draw a month for each reinsurer relied on, in order of number. A failure takes what is owed (1662 against 8397) and what was paid ahead (7193), once, and ends the cover before the month's storms.
- A storm is an `Accident` of property with `storm`, and with `cover` where one was in force. What is borne follows the estimate of the gross claim; it is collected from the third month, as claims paid by the last close pass the retention. The claim itself is never less.
- Float = unearned + reserves − premiums due − owed by reinsurers. `policy.invest {share, other, months}` puts a share of it in bonds of `ust_note` and `corp_ig`, bought at par at the month's yield in $10,000 lots, one term for all of a month's purchases; none until the player sets it. Three months of claims and costs stay in cash first.
- Bonds run off when the float shrinks. They are sold early only for cash that claims, people or arrears need (soonest due first), when an instruction puts less in bonds, or when a company wound down has nothing left to do. Marks wait in OCI (1325, 9510) with their tax; a sale's gain or loss is 7510, once.
- Manual: the player's terms. Policy: no companies' bonds while capital is under a level that asks for a plan. Delegated: no purchase at all then.
- State's formula: bonds at cost, nothing and 1%; 10% of 1662 and 1664; reserves less reinsurers' part of claims not yet paid; premium less a year of cover; three times surplus likewise on premium net of cover. `catastrophe` stays 0 for D: `keeps(cover, loss)` is what the company bears of one storm. Surplus leaves the marks out: a state carries such bonds at cost.
- Cash held for policyholders = 2380 + 2382 + 2384 less the bonds at market. What a reinsurer owes frees none.
- Group: `insurerBonds`; HC-R items `insurer:<id>:<class>` at the class's weight; at cost, with the marks out of common equity, where the bank's marks are out, else at market (`subsidiaryOci` is what was left out). HC-B, margin, earning assets, investing cash flow, valuation's all-in capital and the management row read them. The bank's liquidity, rate risk and capital do not: no bond is the bank's.
- A close is worked again from the first: cover's chain, cost, recoveries, each bond, the month's cash, purchases and marks; its yields against the economy's history while the save keeps it, and always for the last close.

## Storms, takeover and study (D, as built)
- **What happens.** `strikesOf(config, regional, counties, near, month?)`: every way the counties are struck. A county keeps its shipped damaging events a year and their Pareto tail. A share of them (`catastrophe.reach`, by hazard) come from around a county, its own or a neighbor's; a county with n such centers takes a part 1/n of its share from each, and round one center the more exposed are struck
  every time and the others some of the time, all at one place in their own tails. So no county's odds or average change, and the same storms make fewer and worse years. The draft had neighbors hit at half the damage, which would have made every county worse than its data.
- `eventsOf(strikes, rng) → Event[]`, `Event {hazard, damage: [county, share of the value of buildings][]}`. `lossOf(config, event, property by county) → cents`: share × premium × 140 × 60%. Events are drawn for the state, the same whatever the company covers.
- **What it costs.** On what is in force after the month's clearing, at standard rates (a cheap policy stands for as many buildings; the price of cover reads this too). An accident of property with `storm`; its first estimate misses by a quarter.
- **Not drawn** in a projection or a given economy: `expected`, the season's average less what the cover is expected to bear, joins the month's property claims. Gross and ceded are then not apart, their difference is.
- **Storm of a hundred years** (`worstOf`): the one storm a worse than which comes once in a hundred years, closed in on without a draw; kept as a share of property premium, so that it grows with the premium in `quoteOf`; net of the cover in force in the formula. A projection keeps the last close's share. The last close's share, and what it expected, are proved on load (`stormProblem`); a storm of a past close is bounded by all there is to lose.
- **Takeover.** Under 70% of the authorized control level alone (never of the $5M) at a close: `seized`. No order, no money in or out, no restart; runoff by its state from the next lock. It ends the month after a close that could not pay a claim or a bill, or that left nothing to do and nobody to pay: all it owes and all it has but tax and the cash for it leave its books at once (`estateOf`), the difference to 8396 as `estate`,
  outside its tax base. The parent and the group bear it through the pickup; the bank nothing. Another company may be applied for afterwards. Without cover, one that cannot pay a bill owes more than it has and is its state's at that close. With cover it may be short of cash for months with surplus to spare, since a reinsurer pays from the third month on and only on claims already paid: such a company goes on, and in a runoff its parent may pay in what is due and unpaid (`shortfall`). Nobody waits for ever: the reinsurer pays, or the costs of waiting bring it under the floor.
- **Standing lost.** `supports`: capital up to `cureOf` the last close (what brought it to its minimum, the money's own asset charge counted), by a voted order from settled cash, suspended or in runoff. `standingBars` names the bars it passes: the loss, a formal agreement, and the bar the rules put on a bank short of capital. With `relief` the board, `safe` and a pending request to support the bank let it through too, since a bank no longer well capitalized is the commonest cause. A consent order on the bank and a restriction on the parent itself still refuse it (both for the owner), and the group's own tests stand.
- **Own surplus.** `policy.invest.own`: a share of what stood over the required minimum at the last close goes in the same ladder. Absent is none.
- **Waiting.** `stillWaiting`: as many customers at the new price.
- **Study.** `studyInsurer`: a policy followed through the engine's own month to its last claim, then the year at every fifty policies and the path from the setup. 3 groups × 3 prices × 3 volumes × 3 storms × 3 teams × 2 = 486 cases, on own costs, and with the bank's common costs as each method would share them. The accounts charge an insurer none (`allocate`: only rows of entity 1 take a share, and catalog 27's dealer; 9.28.39).
- **Valuation.** The other lines' indication on the year's accounts; quality is the share of closes that left no plan to be asked for; the surplus stands beside it. Conversion: the part of its policies at which a partner's account leaves as much.

## Draws
`disasters` 0: the month's events. `events` 3 claims' luck (property, casualty), 4 error of the first estimate, 5 reinsurer default, 6 lift-out dispute (once, in the team's first month), 7 how far a storm's first estimate misses. A forecast and a given economy draw none and take the expected claims and catastrophe; open claims go on.

## Tax, profit, exit, forecast, size
- Tax on book income, 21% and 6%, separate return, allowance in full until its own record supports release; no pooling. Disclosed: real insurers discount reserves and take part of unearned premium.
- Management accounts: the row's capital is the required minimum (20 §5.3), no RWA and no operational add-on beside it; none of the bank's common costs (9.28.39).
- Exit: intake stops; no renewals; the underwriters leave with their severance; claims to the last; severance of the others and one month of the vendor once; then all left goes home by a voted order (`homeward`, 9.28.28). Sale and partner conversion are valued, no buyer, no early proceeds.
- Forecast: the same engine on the bounded packet; nothing in A is drawn.
Save 112 and rule 55, once for the stage. `beforeInsurance` removes the eleven accounts and returns every golden hash of Stage 28.

## Checklist map
| ID | File | Test | Unit |
|---|---|---|---|
| A1, A2, A3, E3 | authority.json, powers, agency-license, lifecycle, insurer | insurer-authority | A |
| A4, O1–O4 | insurer-capital, corporate/capital, payout | insurer-capital | A |
| A5, E2, E8 | settle, entity-validation, insurer | insurer-guards | A |
| E1 | catalog, selectors, health, run.ts | insurer-guards, config insurer | A–D |
| B1, B2 | insurer-book, insurer-policies | insurer-book, insurer-policies | B |
| B3, B5, E6 | insurer-policies | insurer-policies | B |
| B4, M2 | insurer-policies, agency, clearing, books | insurer-pool | B |
| E3, E7, E8 [B] | insurer-validation, insurer-policies | insurer-writing | B |
| C1, C2, C4, E6 | insurer-cover, insurer-policies | insurer-cover | C |
| C3, E6 | insurer-float, corporate/capital | insurer-float | C |
| D1, D4, E7 | insurer-storms, insurer-catastrophe, insurer-policies | insurer-storms, insurer-catastrophe | D |
| D2, E4, standing | insurer, insurer-capital, lifecycle, settle, powers | insurer-stress, insurer-authority | D |
| D3 | books, tax, entity-validation, profit | insurer-catastrophe, insurer-stress | D |
| E4, E5 | insurer-economics, bin/insurer-study, bin/insurer-disaster | insurer-study | D |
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
10. 9.29.10 Capital may be added at any time while suspended, and in runoff up to what is due and unpaid, bills and claims, or what its capital lacks (only what it owes).
11. 9.29.11 Officers are paid from the month of setup, underwriting teams from hiring (all from hiring).
12. 9.29.12 The bank's supervisory hold on growth and a run on it do not stop the insurer; a bar on activities, compliance and an unresolved outage do (as every desk).
13. 9.29.13 While the holding company's standing is lost, no capital can go in either, as for every subsidiary. *Replaced for the insurer by 9.29.41.*
14. 9.29.14 Capital in the management accounts is the required minimum alone (the larger of it and 12% of RWA; or an operational add-on).
15. 9.29.15 W8 figures of unit A in `insurer.json`, frozen before any result.
16. 9.29.16 The group's agency is appointed by an order of the insurer's, with a share (a carrier's name in the agency's contract).
17. 9.29.17 A policy is a package of both lines in one proportion (separate policies by line, each with a price of its own).
18. 9.29.18 Premium tax of 2% on top of the 6% state income tax, disclosed (one or the other: many states take the first in place of the second).
19. 9.29.19 The price rule reads claims, commissions and premium tax, not the full combined ratio: a small company would else price itself out for being small (the combined ratio).
20. 9.29.20 The player's price is a floor in every mode, and the bound on premium a ceiling (let a department head go under it).
21. 9.29.21 Renewals stop with new policies while the company is suspended; cover in force runs to its end (renew while suspended).
22. 9.29.22 Outside agents remit a month later, and their commission is kept from it; premium tax is paid at once, not by the quarter.
23. 9.29.23 Claims are paid before the company's people and vendors; claims it cannot pay stay reserved, are told, and stop new policies.
24. 9.29.24 A projection takes open claims at their reserve (at what they will come to, which would tell the player the future).
25. 9.29.25 The agency's own price stays the agency's on what it places with the company; the company's price is for outside agents.
26. 9.29.26 W8 figures of unit B in `insurer.json`, frozen before any policy was written.
27. 9.29.10, changed on 24 December: a payment too small to cure settles and the close suspends the company, as 9.28.19 has it (refuse it).
28. 9.29.27 The player signs the premium with the property premium it is priced for, over which it rises in proportion (one fixed premium, which a growing company would buy cheap; or a price reckoned anew each month, which no signature could name).
29. 9.29.28 Cover is per storm with no yearly limit and no charge to reinstate it (one reinstatement, as most treaties have).
30. 9.29.29 What a failed reinsurer owes is lost whole, at once (a recovery rate years later).
31. 9.29.30 A recovery comes from the third month on, on claims already paid (on the estimate, which would pay the company before its customers).
32. 9.29.31 Cover may be bought in runoff while anybody is covered, and a cover signed with the runoff stands (none after an end is signed).
33. 9.29.32 Only the float is invested and cash earns nothing, as in every subsidiary; the company's own surplus stays in cash (invest surplus too). *Its own surplus: replaced by 9.29.37.*
34. 9.29.33 Bonds are available for sale: marks in OCI for the group, cost for the state (held to maturity; or fair value in statutory surplus).
35. 9.29.34 The insurer's marks follow the bank's opt-out in the group's capital (an election of the group's own).
36. 9.29.35 Bonds are sold before claims go unpaid, soonest due first (leave claims late; or sell pro rata).
37. 9.29.36 W8 figures of unit C in `insurer.json`, `catastrophe` among them, frozen before any cover was signed or bond bought.
38. 9.29.37 The player may put a share of the company's own surplus over its required minimum in the same bonds; the minimum stays in cash, and nothing is bought until the player says how much. In place of 9.29.32 for that part (leave it all in cash; or invest the minimum too, as real insurers do, and sell at a loss to keep it).
39. 9.29.38 *Owner, 24 December* (the takeover). The 70% is of the authorized control level alone, not of the $5M minimum surplus: a new company is not taken over for how its license is written; one that owes more than it has always is (70% of the required minimum: a new company would fall after losing $1.5M). The 70% is from memory: the owner's source check.
40. 9.29.39 After it the player gives the company no order at all, cover and policy included. It ends when it cannot pay or has nothing left to do; the state's guaranty fund takes all it owes and all it has, and what is left over is written off (let claims run on unpaid; or keep the rest on the group's books, where it would count as capital nobody can use).
41. 9.29.40 What the hand-over comes to is booked at 8396 and is neither taxed nor deducted (income from a debt discharged, a fifth of it taxed for the 80% limit on losses, and owed by a company with nothing).
42. 9.29.41 *Owner, 24 December* (support without the standing), in place of 9.29.13 for the insurer alone. The limit is what the last close lacked, so that the order can be signed for a known sum; whatever cost the standing, the bank's own capital included, does not stop it, but for a consent order on the bank and a supervisor's restriction on the parent itself (stop it wherever the bank is short of capital; or measure it on the open books at settlement, which no signature could name).
43. 9.29.42 Each county keeps its shipped odds and size of storm, and a share of them strike the neighbors together (neighbors hit at half beside their own storms, as drafted, which makes every county worse than its data).
44. 9.29.43 The formula's catastrophe is the one worst storm of a year in a hundred, net of the cover in force (all the storms of such a year together, which needs a simulation).
45. 9.29.44 A projection and a given economy take the season's average net of what cover is expected to bear (gross and ceded apart; or nothing).
46. 9.29.45 Storms strike buildings, so they are reckoned at standard rates whatever the policies cost, in the price of cover too (on the premium charged).
47. 9.29.46 Customers who wait stay as many when the price moves, and pay the new one (their premium stays, and with it the wrong number of customers).
48. 9.29.47 The study's own costs are what the accounts charge; the other two bases stand beside them. Its misses are kept.
49. 9.29.48 Quality in the valuation is the share of closes at which the state asked for no plan (retention; or the claims ratio, which luck moves).
50. 9.29.49 W8 figures of unit D in `insurer.json` (`takeover`, `reach`, `error`, `odds`, `study`, `bands`), frozen after the states' shipped hazard figures, an input, were read and before any storm, exit or study was run.
51. 9.29.50 An agency of the bank itself (small place) may not place policies with the group's insurer: the fifth of its commission that waits a month would be the bank's credit to an affiliate, which 06 §4.4 counts gross and wants pledged for, and 9.3.3 has no exemptions (count the claim in the affiliate register and pledge the insurer's cash against it each month).
52. 9.29.51 Premium over three times surplus is a house mark, not a lock (the coordinator's order). A rule and a department head stay within it; by hand the player may pass it and is told once. Hard stay the state's formula with its floor, and what the teams can do (a bound in every mode, a second hard limit that would be the owner's to allow: CLAUDE §2.9, O3).
53. 9.29.52 In a runoff the underwriters leave when it is signed, with their severance; officers and adjusters stay to the last claim (the whole team stays).
54. 9.29.53 A save proves the size of the state's market from the last open close, and each county from the market's file where no regional economy moves it (keep each county's pool month by month in the save, only for this check).
