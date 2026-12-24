# Independent review of unit A (Stage 29, ID 31), candidate side/r29a — FAIL

Two BLOCKING findings, both small to repair. Everything else ordered was checked and held.
Expectations came from checklist, 12, 10, 06, 20 and the code; the handoff and design were read after the first pass over the code.
Paths are under denovo/packages/sim/src. Probes: s29/rA/probes (run from packages/sim of a copy). Logs: s29/rA.

## BLOCKING
1. **A runoff or a conversion signed in the month after the setup is paid breaks the game (A3, E3, E8).** businesses/insurer.ts:205, with :111.
   With `exit` set at the company's first lock nobody is given a post (:111), so its first close says 0 officers. The check demands the full officers for every close up to `paid+2` and knows only `gone`, which needs an earlier close.
   Reproduction, shipped config: `b.open()`, then `runoff` (or `convert`), play one month: "Invalid insurer close". probe7.mts: Build and Lift-out by both orders, Partner by runoff; from the second month on all are fine.
   In the app invariants are off: the month plays, and the save it writes is refused as corrupt (probe8.mts). The bad row stays the first of the desk's history, so later full saves would be refused too.
   Found by random play (play-5.log, month 45). The pairs in the unit's own tests start at a company five months old.
   Repair tried in a copy: accept 0 officers in a first close at `exit`. All five routes and orders then pass, with the 61 insurer tests, 208 ordered pairs and 140 more months of play. A test for month `paid+1` is needed.
2. **Capital signed in time is refused because the month's own costs have already taken the company under its minimum (A3, E2; D2 depends on it).** businesses/settle.ts:95 (`insurerBars` for every action, on open books), reached because the case is still `effective`.
   Reproduction (probe5.mts, probe9.mts): last close $5,128,599.99, month's costs $128,600.00. $1,000,000 of the parent's settled cash is signed, voted and accepted at order. At 11a: "capitalize 100000000 cents Authority unavailable". The close is one cent short and new policies stop.
   With $5,128,600.00 at the last close the same order settles. So the money is refused exactly when it is needed: the company is suspended, funded the month after, and restarted after that.
   9.29.10 allows capital while suspended and says nothing of this refusal; guidance and handoff do not mention it. Units B and D make adverse months ordinary, so they would build on it.
   Repair tried in a copy: do not ask `insurerBars` of a `capitalize`. The order settles and the company stays open; 61 insurer tests pass. License and standing are still asked for elsewhere. A test at the cent is needed.

## NON-BLOCKING
3. **The line has a size lock nobody was told of.** insurer.ts:63 (one payment of $5M and the setup, 9.29.7) meets the board's 10% limit on one outlay (governance/consent.ts:97). No group with equity under $51.0M (setup $100,000) or $55.0M (setup $500,000) can form the company; at board confidence 60 it is $68M and $73M (probe2b.mts).
   12 §1 makes scale advice, not a lock. Not a legal gate and it follows from two settled rules, so not blocking. Say it in the guidance and log row, and put 9.29.7 to the owner. Coordinator, at landing.
4. **The hard floor is wider than what O3 says the owner was told.** O3: the authorized control level "is the only hard limit". Built: the greater of it and $5M (9.29.1). Row 31 names a state license and statutory capital, and the checklist lists a minimum surplus among the judgments, so it is supportable, but for a small book $5M is the whole floor and the whole group deduction. The owner must be told in those words. Coordinator.
5. **No capital can go in while the holding company's standing is lost** (settle.ts:141, 9.29.13), also in runoff with a shortfall. Inherited for every subsidiary, not added here. 10 §7.1 suspends new activities and acquisitions; it does not name this. Harmless in A, with nobody covered; from B on it leaves claims in force without support. Owner's word before D2.
6. **Order of the group's deductions** (corporate/capital.ts:96, 9.29.4). It is taken after the 25% thresholds for servicing rights and timing tax assets. By my recollection of 217.22 (b)(3) comes before (d), so the thresholds stand too high by 25% of the Tier 1 part, about $1.2M here. 10 §2 is silent. Add it to the owner's source check on O1.
7. **Three guards without a test** (mutations that lived): the hiring freeze (insurer.ts:112); the month's margin on a license about to lapse (settle.ts:97, `+1`); the insurer's bars at the lock in `step` (lifecycle.ts). By probe the last behaves: a license that ends before the opening expires the case and cannot be renewed (probeA.mts). Close with the repairs.
8. Two altered fields load: `finding` in a close of a runoff (false to true). It decides nothing there. Nit.
9. License and plan filings ($50,000) are charged to the bank, as for every inherited line. The bank is "identical with and without" only from the license on. Say so in the evidence for A5 and D2.

## Verdict per row
| Row | Verdict | Evidence |
|---|---|---|
| A1 | Pass | Bank, plain holding company and other profiles refused by every route. CRA, management and composite lost between order and settlement: formation, setup, capital and advance all refused at settlement. Agency and insurer terms do not cross; `insurance` is one profile's power |
| A2 | Pass | Filed 0; plan 2, notice 2, license 6. Last blocked 11 and first effective 12 for Build and Lift-out, 8 and 9 for Partner; first funding the month after. Veto, stale consent, refusal, decline, cancel tested |
| A3 | **Fail** | Loss and explicit restart of standing, license and capital hold. Findings 1 and 2 |
| A4 | Pass | My sums from raw balances and literal factors equal the engine's. Risk-based floor: surplus $6,672,300.00 against the same requirement stays open, a requirement one cent higher suspends |
| A5 | Pass | Below |
| E1 | Pass | Strict config, views, preview, example. Capacity and intake are fixed at nothing: unit B |
| E2 | **Fail** | Finding 2 |
| E3 | **Fail** | Finding 1 (conversion). Routes, lead times, Buy as a proposal hold |
| E8 | **Fail** | Finding 1. Otherwise 208 ordered pairs in ten states, save, load, packet and continuation alike |
| F1–F3 | Pass | Below |
Not A's, unbuilt: premium, reserves, pool, agency as agent (B); cover, bonds (C); hundred-year loss, failure of an insurer, study (D). Policy and claim risks enter `risksOf` as zero until then.

## Arithmetic of my own
- Group: consolidated equity equal with and without in the month of formation. Required $5,000,000; Tier 2 had $254,469.44, all taken; Tier 1 gave $4,745,530.56. CET1 and leverage assets fall by that, total capital by $5,000,000. CET1 ratio 4.0517 to 3.8186, total 4.0642 to 3.8186, leverage 0.7089 to 0.6965. Four months tied; the odd cent goes to Tier 1.
- Bank: capital record (ratios, weights, category) and ledger identical over four months.
- Regulation W by real advances of three affiliates: 20% of the bank's capital passes the limit and is then stopped by the funded recheck; a cent more is refused at the limit, in either turn. The 10% cent boundary rests on the unit's own test, since the board's limit binds first in play.
- Late capital does not pay an earlier bill. A 12-month forecast surplus equals the game's, and forecasts change nothing.
- Bank run to failure slowly and fast with the insurer open: suspended, final save loads. Parent drained to its last free cash: no fault.

## Runs
| Check | Result |
|---|---|
| Random play, IDs 27, 30, 32, 33 open beside it, invariants, save and reload monthly, own sums each month | 350 months pass on the candidate; a sixth seed stopped at finding 1. 140 months pass with the repair. One more seed never opened (the bench's share sale was refused) |
| Altered saves | 776 single changes; 2 accepted (finding 8) |
| Stage 28 golden hashes without the eleven accounts | all four return |
| 39 examples | 39 exit 0; 34 byte for byte; five gain only empty rows of the new accounts and RI 5.d.(4) |
| Full Vitest, four parts, once | 3,821 passed, 23 failed of 3,844: the two golden files, and 21 at the unchanged 20-second limit with load above 10. Those files rerun with a longer limit from the command line: only the two golden hashes fail. They were not all shown inside 20 seconds here |
| Typecheck of every package; eslint on changed files | 0; 0 |
| Mutations | 26 lines: 20 killed, 6 lived. Three are finding 7; the insurer's bars at settlement (redundant but for finding 2), tax assets (always fully reserved now) and the discharge month change nothing |
| Config | Each figure has its reason; salaries and the five-times filing agree with appendix B §9.1 and dealer.json. No figure in code beyond schema bounds of the inherited kind |

The restart of 12:38 cut one mutation run. Copies were compared with the candidate afterwards, and copy results made after 11:55 were repeated.
