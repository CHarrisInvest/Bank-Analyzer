# Stage 32 Processing (catalog 40) — independent review 1

Candidate: `side/s32`, frozen, not edited. Work and evidence: `s32/r1/` (copies `copy`, `mut`, `mut2`, each with its own install; probes in `mut/denovo/packages/sim/r1/`).

## Verdict: FAIL — 5 blocking, 16 non-blocking

The books, the tax, the study, saves, order pairs, random play and the unchanged old line all held. What fails is at the edges of the signed terms, in one gate, and in two checks nothing tests.

## Blocking

**B1. The bank can bill its processor for people it does not have, without end, and count unpaid bills as regulatory capital.**
`config/src/data-services.ts` `servicesMandate` (people up to 200, no tie to the bank's staff); `sim/src/businesses/data-services.ts` `chargeOf`, `costDataServices` (accrues whatever is owed already), `servicesCredit`.
- Only the unit price is checked. A bank with 10.9 people on staff was allowed to share 200 at $18,000 each: $3.61M a month of income at no cost.
- When the processor runs dry the charge goes on being booked. In six months: owed $18.51M; the bank's total capital rose from $28.77M to $44.79M, while the company lost money every month.
- The code calls the unpaid charge affiliate credit (`servicesCredit`), yet never holds that credit to a limit. By the third month it passed 10% of capital, and at the end it was twice the 20% limit, with no collateral.
- So a bank can lift its own capital category with bills its own affiliate cannot pay. Against A3 (Reg W 10% / 20%, collateral, market terms before elimination) and 06 §4.4.
- Reproduce: `r1/share.mts`, `r1/share2.mts`. Lands: this correction. Bound the shared people by the bank's own staff, and stop accruing (or keep out of income and capital) once the claim would pass the Reg W limit.

**B2. A client that leaves shortly after its term has ended is billed for a term it never agreed to.**
`sim/src/businesses/data-services-book.ts`, `work`: `over=(month-x.live)%x.term, months=Math.min(q.leave.months,over?x.term-over:0)`.
- Term of 36 months, notice in a downturn. Notice with 5 months left: fee $0. Notice with 4, 3, 2 or 1 months left: $295,036, twelve months of a second term. Notice in the last month: $0.
- A client under notice is skipped at the term's end, so it never renews; the months left are none. The config says "for the months left". Against C5 (fees recognized only when due).
- The test covers leaving on the exact last day and a month before it, not after it. Reproduce: `r1/probe1.mts`. Lands: this correction, with a test on both sides of the term's end.

**B3. A lift-out brings any number of clients for one cent, and their numbers clash.**
`data-services.ts` `launchOf` (`portableClients` taken as typed), `data-services-book.ts` `solicit` (`client:(month+1)*100+out.length+1`).
- Each portable client asks "for certain" and no pool or bound applies (other lines meet a capped pool). Signing at one cent with 130 clients put 130 requests and 2.1M accounts before the desk in one month. 5,000 was also taken, more than all the banks the flow is drawn from.
- Past 99 requests in a month the numbers run into the next month's. Two clients with one number were signed; an order to stop client 2601 dropped both, and the save loads. Service failures and shares are matched by the same number.
- Against M4/D3 and A5 (volume by client). Reproduce: `r1/portable.mts 130` and `5000`. Lands: this correction: a bound in config with its reason, and a number that cannot repeat.

**B4. Decision 9.32.23 makes a control minimum a hard stop.**
`data-services.ts:116-119`: any one of the bank's compliance programs under 0.75 suspends the desk; no client can be signed and no step ordered until it recovers and the player restarts.
- The frozen checklist settles that "contract, control and client minimums are soft"; 12 §3 row 40 names no gate; lesson 7 and CLAUDE §2.9 leave a new hard gate to the owner. The player may set a program as low as 0.5.
- Other lines do the same, which is the case for keeping it, but this stage's checklist says otherwise, the handoff does not flag it for the owner, and the guidance never mentions it.
- Reproduce: `r1/probe1.mts` part 4 (one program at 0.74: paper refused, step refused). Lands: this correction, as a warning; or the owner's word.

**B5. Two checklist requirements work but have no test.**
- D9, nothing drawn on a given economy: drawing there anyway passes all of the stage's tests (mutation 12). `abl`, `baas` and `customer-derivatives` each test this with `playAlong`; this stage does not.
- D2, the capital check before action: removing it passes too (mutation 10).
- I ran both, and they behave (`r1/gates.mts`). Lands: this correction, tests only.

## Non-blocking

1. **Conversion money is checked at opening prices.** `fits` and `servicesView` use `conversionCost` without the price level; `work` charges it with. At a price level of 1.34 a paper signed on exactly $185,000 costs $247,900. No test sees the price level on conversions (mutation 2 survived). This correction.
2. **An outage can strike before there is a platform**: $150,000 of repair with no step built, and it doubles the odds of leaving for a year. `work`, `hours`. This correction or a logged choice.
3. **The $10,000 floor does not follow the price level**, though the price does. `minimumOf`. Log or fix.
4. **Lift-out is open to a processor with no agreement.** Refused before; now $500,000 buys an empty entity. A small departure from M3. `servicesTerms` could ask for the agreement.
5. **How the management accounts charge this line is not a decision.** The bank's row `affiliate.<id>` carries two people's share of common costs: $47,619 allocated a month, plus $3,393 of overhead by revenue and none by RWA, against a $28,000 charge. 9.28.39 says no holding company subsidiary but catalog 27 is charged. Needs a 9.32 row at landing.
6. **Figures without a reason in `source`** (checklist, lesson 8): slip 1 in 10; two people a conversion; repair $150,000 and 50 cents; 5% for cause and twice again; 15% at term; 25% in a recession; half the minimum and twelve months; 1% and 5 points late, lost at four months; three months' release; 100,000 a step, its $500,000, $40,000 and four months; 45 cents and 2 cents; 30% and 15% spreads.
7. **The hand estimate names $2.5M of opening costs and early losses; the study's deepest hole is $10.2M to $11.1M.** The band stays frozen, but the record should say the estimate was wrong.
8. **Numbers in code**: `servicesQuote` assumes two shared people and a team of two; `GUIDANCE` spells out 100,000 accounts, four months and six months.
9. **Guidance leaves out** the supervisory hold and the pre-action capital check, which also stop signing.
10. **"Outstanding operating arrears"** is what a processor that owes nothing is told when it holds a client's deposit and asks for a loan (9.32.14). An inherited rule reaching further than before; the owner should see it.
11. **A cured processor may not be able to restart**: the board asks that the parent could pay the $2M launch again. Inherited, stated in the handoff; it bites harder here.
12. **Unknown extra keys** on a desk or a close load. Harmless, but not strict.
13. **A swallowed error in a test**: `data-services-game.test.ts`, "takes the charge out of the group once", `catch{continue;}` skips a span that throws. The group test covers the spans.
14. **The causes given for 19 of 21 misses** ("too late to recover") restate the miss. The true ones are a low price, few requests or stress; the rows do carry these.
15. **Other lines no test holds** (mutations that survived): the supervisory hold (9); a wind-down treated as finished before its duties are, which would let its money go home early (13); capital for a suspended processor that owes nothing (14); cash shown as available that belongs to clients (17); live clients served before conversions (24); growth rounded down to whole accounts (0). The code is right in each.
16. **The builder's full suite is older than its last edit** (3,853 tests against 3,857 now). Mine covers the frozen tree.

## Decisions asked about
| Decision | Finding |
|---|---|
| 9.32.13 Suppliers before the bank | No gate. It puts the bank behind other creditors of its own affiliate, which sits badly with market terms and feeds B1. For the owner, as the handoff says |
| 9.32.14 Unpaid charges and Reg W | Counts against new loans only, not against itself: B1. The refusal while deposits are held is item 10 |
| 9.32.18 No payment when the processor closes | No gate, notice is honoured. A soft choice, flagged |
| 9.32.23 Compliance | A hard gate: B4 |
| 9.32.26 Debts suspend | As other desks. No new rule |
| 9.17.9, 9.28.39, 7.6.1, 7.6.5, 7.2.4, 5.9.14, 9.28.28 | Opened. They say what is claimed, but for item 5 |
| 12 §4.1, 13 §3, B §§9.3, 13, 06 §4.4, the $8 core conversion | Opened. They agree with the figures cited |
| Client sizes | Worked again from the shipped banks: 4,077 under $10B, shares 13.2 / 29.6 / 35.3 / 15.5 / 6.5%, medians 2,007 / 5,300 / 12,757 / 33,264 / 84,243. Agrees |

## Checklist
| Row | Verdict | Evidence |
|---|---|---|
| A1, A2 | Pass | Tests read; both reviews and the last blocked month seen in play |
| A3 | **Fail** | B1. Loans themselves are held to the limit to the cent |
| A4 | Pass | Altered, stale, twice-signed refused |
| A5 | **Fail** | B3. Otherwise conserved in every month played |
| A6 | Pass | 475 months worked again |
| B1, B2 | Pass | Last account, step cost, lag, queue, hiring lag |
| B3 | Pass, item 1 | Hand schedule, slips, half-done cancel |
| B4 | Pass | First month identical but for the charge. Over 26 months the technology state is identical and costs drift by under $400 a month through the bank's slightly larger size |
| C1 | Pass, item 2 | Cap and one cent under, by hand and in play |
| C2 | Pass | |
| C3 | Pass on mechanics; see B1 | Both books, claim, settlement and elimination tie |
| C4 | Pass | |
| C5 | **Fail** | B2 |
| C6 | Pass | |
| D1 | Pass | |
| D2 | **Fail** | B5, test only |
| D3 | **Fail** | B3 |
| D4, D5, D6 | Pass | Tax on the separate return worked again |
| D7 | Pass, items 7, 14 | 68 cases, none differ |
| D8 | Pass | No policy or department head signed a client; step and team bounds held |
| D9 | **Fail** | B5, test only. Forecast changed nothing in 268 tries; packet the same each time |
| D10 | Pass, item 12 | Version numbers wait for landing |
| E1 | Pass, item 8 | No bank's name |
| E2 | Pass | All 39 examples byte for byte; pinned tests pass; no agreement, no change, but for item 4 |
| E3 | Pass | No existing test, fixture or pin in the diff |
| E4, E5 | Pass but for B4 | Handed on in writing |
| E6 | Coordinator | |

## What was run
- **Shadow books** (`r1/shadow.py`, written from the config's words, no production formula): 8 games, 475 months, from signature through conversion, billing, steps, outages, late and lost bills, stops, failures, runoff. Cash, bills, accrued debts, accounts, credits, fees, people, pretax income and separate-return tax agree each month to the cent (tax within one cent of rounding). So do the bank's entries, group income, and the elimination of the claim. It met 67 credits at the cap, 20 under it, 5 lost bills. It met no recession fee: that was worked by hand (B2).
- **Study** (`r1/corners.py`): the 54 cases and 14 corners. None differs. All 21 misses stand.
- **No agreement**: two games of about 33 months against `base29`, every state the same, also forecast and profit. Only the line's profile view differs.
- **Order pairs**: 294 orders and pairs in nine states (live, converting, broke, cured, suspended, runoff, runoff broke, last month, done), each saved, loaded, packed and played on. No difference.
- **Random play** (`r1/wander.mts`): 804 bank-months with a dealer or leasing beside it, a moving economy, every invariant on. No stop, no difference on reload.
- **Altered saves**: 825 single changes. What loads is what the handoff says cannot be proved (draws that changed nothing, the freeze) and item 12. Dropped, swapped, duplicated and unfinished desks are refused. No good save was refused.
- **A bank that fails** with a live processor: ends cleanly, takes no more orders, still reports. A parent out of cash: orders refused, claims stand. A parent's own default was not played.
- **Own register**: exits, group trial, runoff, saves, packets and money sent home all reach it. Found nothing missing.
- **Mutations**: 25 lines broken one at a time, others than the builder's: 16 caught, 9 survived (0, 2, 9, 10, 12, 13, 14, 17, 24; list in `r1/muts.py`). Every result that the machine's restart at 12:38 could have touched was run again on sources matched to the candidate; three early "caught" were false and are corrected here.
- **Suite, types, lint, examples**: 284 files, 3,857 tests. All pass, but two cases of `desk-orders.test.ts` timed out at 20 s while the machine stood at a load of 12 on 4 cores; the file passes alone (36 tests). Every typecheck exits 0, eslint is clean on 29 files, 39 examples are the same as `cli-base29`, and `--processing-example` gives the builder's output. The part cut off by the restart (8 of 8) was run again; parts 1 to 7 had ended by 11:52.
