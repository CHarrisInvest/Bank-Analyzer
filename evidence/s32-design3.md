# Stage 32 design — data processing for other banks (catalog 40)

Written before any code or result. Side copy `side/s32`, base cff85516. Brought up to date with correction round 1 (its changes and proofs: `f1-handoff.md`).

## Shape
- Line `processing`, a BHC subsidiary. Optional signed mandate `terms.dataServices`. With none, the line stays what it is today: an entity that can be funded and committed and does nothing.
- Own register `entityBooks.dataServices: Desk[]`, as Stage 28's `underwriters`, not `services.desks`. Reason: the shared desk is chosen by line id (`serviceRoutes`), so a `processing` case with no
  mandate would get a desk and change today's books (M3); its validation holds income equal to `h.revenue`, one county pool or program and one shared-platform cost, none of which fit client contracts,
  bills and charges between two books. The state is read by the same readers (offers, eliminations, profit, health, selectors).
- Files: `config/data/businesses/data-services.json`, `config/src/data-services.ts`, `sim/src/businesses/data-services-book.ts` (the month as a pure function), `data-services.ts` (desk, orders, steps,
  postings, checks), `data-services-economics.ts` (study, valuation, view), `sim/bin/data-services.ts`, `data-services-study.ts`, tests `data-services*.test.ts`.

## State
Desk: `id, paid, policy, pending?, plan?, exit?, completed?, history[]`. Everything else is in each close's `book`: clients, seats, hires, steps, steps being built, outage months, unpaid bills,
unpaid charges, how many clients have asked so far, and whether it is short (it could neither pay nor cover the bank's charge). Client: the signed paper (accounts, transactions, price, minimum, term, notice, target, deposit), signed month, conversion months left, live month, notice given and why, deposit held,
bills not yet paid, fee asked for and not yet collected. A close keeps its inputs (order, evidence, draws, prices) so that a load works it again.

## Month
1. lockDecisions: take the order; decide people and capacity steps inside the bounds; sign the player's papers that fit platform and cash; suspend intake on unpaid bills; warn of a weak compliance program; reckon the bank's charge from what the bank last paid its people and platforms.
2. clearing: draws, then the whole month: conversions, arrivals, departures, volumes, service, bills, outage, credits, collections, losses, notices, next month's requests for proposals.
3. feesAndCustomers: bills, credits, collections, deposits, termination fees, lost bills posted. 4. opex: payroll, platform and conversion costs, the affiliate charge on both books; outside bills paid from actual cash.
5. corporate (11a): the charge is paid from what cash is left, before any entity order, so that new capital never pays the month that ran short. What is left of the charge stands only as covered credit; the rest comes off both books. Then tax and close as for every subsidiary.
Random entities of `events`: 8 requests for proposals, 9 conversion slips, 10 outages, 11 what clients do (failure, notice), 12 who pays late. All null in a forecast and on a given economy.

## Rules
- Clients: invented banks numbered in the order they ask, no number twice, sized from the shipped banks under $10B (five bands of deposit accounts with their share of banks). Never a bank of the game.
- Contract: price per account a month, monthly minimum, term, notice, hours of outage a month without credit, deposit of two minimums. A policy never signs. A paper is refused if any term differs from the request, if it was answered already or is a month old.
- Volume: accounts at signing, grown 2% a year in whole accounts; transactions = accounts × signed rate. Opening + arrived + grown − departed = closing.
- Capacity: rented platform steps of 100,000 accounts, each with a one-time setup, a monthly cost and a lag of 4 months; people serve 20,000 accounts each. Papers are refused at the first account over the platform (built and ordered). Growth or missing people overload: what does not fit waits (queue), is not billed, and its client may leave for cause.
- Conversion: 6 months and one more for each 25,000 accounts; cost each month at the month's prices, no bill before live; signed only with its whole cost in cash at those prices beside what the conversions under way still cost; two people each, more wait; a slip repeats the month and its cost. Cancelled before live: deposit refunded, costs stay spent.
- Bill: the larger of the minimum and accounts × price, less the part that waited (none served, nothing billed). The minimum follows the price level. Due next month. Late payers are asked again each month; a bill four months old is lost once.
- Outage: 4% a year (B §13), 24–72 hours. Credit 1% of the month's bill an hour past the target, at most 35%. Repair fixed and per account. None before the first step stands or after the contracts end. The bank's own incidents give clients nothing and stay on the bank's books.
- Leaving: for cause after an outage or unserved month (no fee); at the end of a term; in a recession (fee: half the minimum for the months left, when it goes, of the term it was in when it told us, 12 at most, income only when collected; none once the business is closing); own failure (gone at once, bills lost, no fee).
- Affiliate charges: a recovery of two named costs of the bank, what it pays its operations and technology people and the fees of its core and digital platforms. Time is billed at the market's $9,000, or at what a person costs the bank if more, never over the signed price; for no more people than agreed or than those functions have; no more in all than they were paid the month before. Platform at the signed price, no more than its fees. Accrued on both books, eliminated, paid last from actual cash.
- What is left unpaid may stand as a claim inside 10% of the bank's capital (20% with every other affiliate) and covered at 130% by the month's own client bills. The rest is taken back off both books that month. While the processor owes anybody, or after a charge taken back until it has the cash for the next, the bank lends nobody and bills nothing.
- Lift-out: with the agreement alone; one portable client a person hired, $100,000 of signing pay and guarantees for each, twelve at most.
- Compliance: a program under 0.75 is told once with what it may cost, shown in the view, and stops nothing.
- Exit: intake stops, conversions cancelled and refunded, live clients get their contract's notice, people and platform stay to the last client, severance and termination once (none for a platform a hired team never opened), bills collected or lost, then the remaining cash can go home on a new order.
- Forecast: same engine; signed conversions and contracts go on, no new client, nobody leaves but those with notice, expected (not drawn) credits and repair.

## Checklist map
A1–A3 powers/settle (unchanged) + tests; A4 `acceptable`, lock; A5 `volumes` in the close; A6 bills. B1 `fits`; B2 `serve`; B3 conversions; B4 comparison test. C1 `outage`; C2 test beside 7.6.5; C3 `charge`; C4 `margin`; C5–C6 leaving, view.
D1–D10: config, register, order, events, selector, preview, CLI; lock evidence; build and lift-out; five cases; statements; proxy (`feeBusiness`); study; three modes; expectation mode; checks on load.

## Defaults (9.32.x) — other course after the dash
1. Own register, not `services.desks` — the shared desk with a new pool.
2. The mandate is optional; none keeps today's line — require it for every new `processing` launch.
3. No agreement expiry: the affiliate agreement runs with the subsidiary — a dated licence renewed like Stage 28's.
4. Clients under $10B only, five bands — any shipped size; bigger banks run their own systems.
5. No bank of the game is billed; clients do not appear among the 4,249 — Stage 34 joins them.
6. Capacity is rented, setup expensed — capitalize and depreciate the platform.
7. Conversion costs expensed as spent — defer and amortize over the contract (ASC 340-40).
8. A deposit at signing, refunded if the processor stops — no deposit, no refund.
9. Unserved accounts are not billed, and give cause to leave — bill in full and pay a penalty.
10. Outage credit capped at 35% of the month's bill — uncapped damages.
11. Outages are the processor's own; the bank's give clients nothing (M5) — linked now; Stage 33 does it.
12. Termination fee is income only when collected — bill it at notice with an allowance.
13. Outside bills are paid before the bank's charge; client deposits are kept apart — pay in proportion. (For the owner: f1-handoff.)
14. An unpaid charge is held to Regulation W itself, limits and collateral, and uses up what the bank may lend its affiliates; no loan to a processor that owes or holds deposits — treat the claim as ordinary trade credit. (The refusal is for the owner: f1-handoff.)
15. The charge recovers the bank's own cost of the people and platforms it shares and no more; they stay on its payroll and its own work costs the same — hire more people at the bank, or bill at cost even when that is under the market.
16. Every client signed by the player in every mode; policy and department head hire and order steps inside bounds — let a policy sign inside bounds.
17. Buy is a proposal; Partner is explained as unavailable (M4) — open a referral route.
18. No payment to clients when the processor closes during a term; they get their full notice — a penalty by month left.
19. What is left after a wind-down can go home (as 9.28) — trapped until liquidated by other means.
20. 6 of the study's steps and 120 months bound the break-even search — no bound.
23. (changed in round 1) A weak compliance program warns — stop intake, as Stage 28 does.
27. In the management accounts the bank's row of the line (`affiliate.<id>`) bears common costs by the people lent, and overhead by the charge or the claim. The subsidiary's own people and accounts weigh nothing: 9.28.39's course for the investment bank, not 9.17.9's for catalog 27, whose own activity is the weight — weigh the subsidiary's people and accounts too, or charge the row nothing.
28. A charge neither paid nor covered is taken back and not owed later — keep it as a debt off the books, collected when there is cash.
29. A client under notice owes no fee once the business is closing — ask it all the same.
30. A lift-out's promise is refused at the launch when the team or its price cannot answer for it — take it and bring fewer.
