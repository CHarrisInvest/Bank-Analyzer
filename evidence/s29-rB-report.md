# Independent review — recheck of unit A's round 1, and unit B in full (Stage 29, ID 31), candidate side/r29b

**Recheck of unit A: PASS. Unit B: FAIL, two BLOCKING findings, both small.**
My expectations came from the checklist, 12, 17, 06, 26 and the code. Handoffs and design were read after the arithmetic and the first pass. Paths are under denovo/packages/sim/src.
Probes: s29/rB/copy/denovo/packages/sim/pr. Trial repairs, never handed over: s29/rB/fx. The candidate was not edited.

## BLOCKING
1. **An insurer opened by lift-out can never be closed or converted once its team has brought a customer (E3, E8; unit D's exit depends on it).** businesses/insurer-validation.ts:51, with lifecycle.ts:237.
   A runoff or conversion deletes `desk.hire`. The check of past months works out `followers()` from `desk.hire`, gets nothing, and finds every month that recorded `portable` customers too high.
   Reproduction, shipped config: open with `liftout`, set bounds, play four months (team hired in month 4), sign `runoff` or `convert`, play one: "Invalid insurer close" (pr/lift.mts, both orders). Signed in month 5, 6, 8 or 14 the month's own check stops the game. Signed in month 17, 18 or 24 the month plays and the save is refused (pr/lift2.mts).
   In the app the checks are off: the month plays and the save it writes is refused as corrupt. This is a refusal of what the engine itself wrote.
   16 of 64 accepted order pairs in the lift-out state fail for this one reason. The unit's tests end Build and Partner companies at work, and Lift-out only in its first three months, before the team comes.
   Trial repair: take the hiring month from the first close with seats when `hire` is gone. All those months, 64 pairs, the writing, pool and first-months tests (55), and 280 months of random play that opens by lift-out or partner then pass. Needs a test of a lift-out company ended in its first year and after it.
2. **The size of the market can be changed in a save, though the save disproves it (E8, B4).** businesses/insurer-validation.ts:53-54 and 95; handoff, Limits.
   Where no agency of the group was cleared, `book.pool[k]` is held only from below (no less than the company's own policies). One field made 100 times its size loads.
   In a market of $12M, six months later: offers $4,908 to $127,169 a month, premium in force $106,729 to $837,385 (pr/forge.mts); the same with a regional economy.
   In a county the agencies are cleared in, the same change is refused. The inherited single market fields that load changed nothing in six months (pr/forge2.mts).
   The handoff says nothing else in the save proves it. The last close does: offers = (pool less the group's own) x rate x 60% x agencies reached / 8 x price. My sum met it within half a cent in 36 open months, with and without a regional economy. The code uses that sum only as an upper bound, without the company's own policies.
   Trial repair: ask for equality at the last close that was open. All three forgeries are then refused, and the pairs, tests and play above still pass. Limits to state: a closed company offers nothing, so nothing is proved then, and the sum proves the state's total, not each county. With no regional economy the market's file proves each county.

## NON-BLOCKING
3. **The bank's own small-place agency may be appointed** (insurer-policies.ts:168 `appointable`; authority.json `localAgency`, entity bank). It works and all four scopes tie (pr/local.mts), but the bank then holds an unsecured claim on an affiliate ($1,290 on $45,000 placed) that 06 §4.4's "gross outstanding credits" does not count. No test or decision covers it. Refuse that agency, or count the claim and log it. With the repairs, or unit C.
4. **A second lock on volume was not named to the owner.** quoteOf (insurer-policies.ts:109): premium in force is held to three times surplus in every mode, Manual too. Checklist B5 allows a bound by surplus, so it is not a fault. O3 told the owner one legal floor is the only hard limit, and rows 9.29.16 to 26 have no row for this. Coordinator: a row, and the owner told.
5. **Those who wait change in number when the price changes.** `waiting` is kept in cents and sold at the new price: 260.3 policies waiting at standard became 289.3 at a discount (pr/price.mts, `take`). Premium is conserved, customers are not. Unit C, or a stated simplification.
6. **Guards without a test** (mutations that lived, code right): luck and error hidden in `profitability` (health.ts:284) and in projections (selectors.ts:183), which E7 and 9.29.24 rest on; a county covered twice with the total kept (insurer-validation.ts:95); followers held to others' anniversaries (insurer-policies.ts:229). With the repairs.
7. In run-off every underwriting team stays on full pay to the last claim, three years after the last policy. A company that wrote $21M with five teams ran out of cash in month 32 of its run-off with claims unpaid. It then waits for ever with bills growing. Unit D (E4, D2) must settle both.
8. `work.moved` loads as 1 for 0 in months with no policy. It decides nothing. Nit.
Records only, for the coordinator (they fail nothing): config/src/insurer.ts:60 still says an agency's contract may name the company as its carrier, which `nameTaken` now refuses; design says the agency's sales are the same with the company as without, but when the company stops, moved customers cost the agency up to 4.5% of its customers by the inherited rule on replaced carriers; guidance does not say that the agency's own price stands on what it places.

## Judgments asked for
- **9.29.16**, appointment by the insurer's order: sound. It is a signed appointment, no mode signs it, one name stands for one company, and an agency already open can be used. Accept it. **The bound on an uncleared county**: not sufficient, finding 2.
- **9.29.18**, premium tax beside income tax: compatible. 17 §1's 6% is a net national convention that claims nothing about any state, and 17 names no premium tax. It is an operating cost, deducted once, in HI 7.d. The other course (one in place of the other) is what the owner should see.
- **The edited unit A test** is not weaker. Hand-posted premium without a policy is now rightly refused; HI 5.d.(4), fees, tax and the dividend at the cent are still tested, the first two on real premium in insurer-pool.
- **Decisions cited**: 9.15.14, 9.17.4, 9.28.28, 9.28.39 opened. Each says what is claimed.

## Per row
| Row | Verdict | Evidence |
|---|---|---|
| A3, E2 (recheck) | Pass | Capital against the month's own bills at one cent short, at and over; $1,000,000 and 1 cent both settle and the company stays open; a payment short of the cure is refused in its own words (known, changes with unit C) |
| E3, E8 of unit A (recheck) | Pass | Build and Lift-out by both orders, Partner by runoff, months 1 to 5: play, save, packet. Both repairs undone: tests fail. The app's save loads. Findings 7 and 8 of unit A closed as ordered |
| B1, B2, B3 | Pass | Below |
| B4 | **Fail** | Finding 2. Conservation itself holds: below |
| B5 | Pass | Player's bound at -1 policy, -1 cent, 0, +1 cent, +1 policy; teams at three prices and hours in three modes; the surplus and state formula bounds in the unit's hand sums and in play. Waits one month, then refused |
| E1, E2, E6, E7 | Pass | Player's price a floor and bounds a ceiling in every mode; price rule at the cent. No mode signs launch, capital, dividend, appointment or exit. Forecasts change no hash; open claims at their reserve; a given economy draws nothing |
| E3 [B] | **Fail** | Finding 1. Partner and Build hold |
| E8 [B] | **Fail** | Findings 1 and 2 |
| F1, F2, F3 | Pass | Four Stage 28 hashes return without the eleven accounts. Figures are in config with reasons. No inherited expectation changed |

## My own arithmetic (own.py: Python, config figures and the month's draws only, no engine formula)
- Outside agents only, five teams, two years written, to the last claim: 75 months, 2,200 checks, **largest difference 0 cents**. Written 21,673,129.94 = earned 21,436,307.79 + given back 236,822.15. Claims incurred = paid = 13,240,624.66.
- With the group's agency placing half: 73 months to the cent, until the cash ran out in month 101 (my sum lets cash go negative). A third with a discount is exact until its cash ran out in month 93.
- Covered: written, earned, unearned; claims by accident month and line, errors both ways, each once; commission at 14%, 13.5% and 16%, disputes and clawbacks; premium tax; agents' balances; people and platform; cash; equity; tax on the separate return with its 80% limit, quarterly payment and April refund; authorized level, required minimum and surplus every month; HI 5.d.(4), 5.d.(5), 7.d; account 1660 after elimination; group assets = liabilities + equity.
- One pool, two sizes, 40 months of churn, refusal, suspension, restart and exit: agency alone, insurer alone, both. No county over its pool, no leak. The bank's ledger is identical with the insurer alone and without it.

## Runs
| Check | Result |
|---|---|
| Random play beside IDs 27, 30, 32, 33: invariants, monthly reload, my own surplus and pool sums | 540 bank-months, six seeds, on the candidate: no fault (none opened its first insurer by lift-out). 280 more on the trial repair, opened by lift-out or partner: no fault |
| Orders in pairs with save, load, packet, continuation | Candidate: 552 pairs in seven states, 16 bad, all finding 1. That run met its time limit; the last three states (348 pairs) ran on the trial repair: no fault |
| Altered saves | 2,161 single changes. Accepted: `pool` (finding 2), `moved`, `finding` in runoff (settled in round 1) |
| Mutations | 33: 26 killed, 7 lived. Four are finding 6; three change nothing the engine can reach |
| Twenty years of saves | 1,885,472 bytes, 56 KB of it the insurer's; reload 2.9 s under load; packet 341 KB |
| Idle month against the base, turn about, three runs each, CPU | 36.5 ms against 37.5 ms; forecast 172 against 179 ms: no slower. Not W13 |
| Full suite, typechecks, lint, 39 examples | GitHub's result for this tree, as the coordinator told me; not rerun. I stopped my own suite after four of six parts: 2,676 of 2,679 passed there; the two golden hashes failed, and one loan-resale test met the 20-second limit at a load above 12 |
