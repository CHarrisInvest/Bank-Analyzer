# w3: recheck of round 1 and final verdict on Stage 29 (candidate side/w29b, tree s29/tree-e)

**VERDICT: FAIL.** Two BLOCKING findings, each a line or less to mend. Finding 1 was there before the round and both full reviews missed it; finding 2 is the round's own.
My scripts and logs: `s29/w3/`. They run on `w3/copy`, a copy of the candidate (`run.sh SECONDS SCRIPT ARGS`). The candidate and the main tree were not touched. `s29/suite-e.log` was still empty when I ended: no row below rests on GitHub's run of this tree.
Paths are under `denovo/packages/sim`.

## BLOCKING
**1. The game stops, and its save is lost, when a state takes over a company its owner was already winding down and which had a bill unpaid the month before.** `src/businesses/insurer.ts:337` (D2, E4, E8, F1).
The check of the books says a company under its state ends in any month after `exit` whose previous close was `broke`. With an exit signed before the takeover, that is already true of the month of the takeover itself. The engine rightly ends it a month later (`:161`, at the next lock). So the check calls a right close wrong: "Invalid insurer close".
Reproduce: `run.sh 290 crash.mts 1 12` and `crash.mts 13 24`: invented shore, cover signed, runoff in month 36, then only months played. **30 of 48 games stop**, for example k 5: a bill of $21,985.01 unpaid at month 42, taken over at 43. The owner's payments (finding 1 of w1, now mended) make no difference.
With the monthly checks off, as in a shipped build, the game plays on, but every save from then on is refused, after the end too (`shipped.mts 5 7`).
The tree before the round does the same (`run2.sh 280 short0.mts`, `short.old`). It takes hard storms, but it is the plain course of a company in trouble: wind it down, run short, be taken over.
Repair tried in my copy: `m>d.seized&&` before `m>=Number(d.exit)`. Then 0 of 48 games stop, every month of each saves and loads, all end the month after or later, and `insurer-stress` and `insurer-support` pass (25 of 25). It needs a test: runoff, unpaid bill, takeover, hand-over, a save of each month.

**2. Support goes in under a consent order as soon as the bank is also undercapitalized.** `src/businesses/powers.ts:68`, from this round (A3, D2; fix order 4; 9.29.41; the guidance in `selectors.ts:202`).
`standingBars` leaves out the bar named `consent`. But `restrictionsOf` names one bar only, and `pca` hides `consent` (`game/enforcement.ts`, `activitiesBarredBy`). The worse bank is let through where the better one is refused.
Reproduce: `run.sh 100 hold.mts`, same game, consent order in each, month 34:
| Bank | Order for exactly what is lacking, $514,390 |
|---|---|
| Consent order alone; with a loss of $15M (adequately capitalized) | refused; refused |
| Consent order with a loss of $23M (undercapitalized) | **accepted, and settles in month 34; the player is still in charge and the order still stands** |
`pca.mts` gives the same for significantly and critically undercapitalized banks. Before the round the board refused all of them. The owner has not approved it, and the guidance and the row say the opposite.
Repair tried in my copy: take `action` from `restrictionsOf` as well, and list the bar only when `action !== 'consent'`. All three are then refused and `insurer-support` passes (11 of 11). It needs a test with both at once.

## NON-BLOCKING
3. **For the owner, with the two exceptions already going to them.** Without a consent order, support also goes in while the bank is under-, significantly or critically undercapitalized and is itself asking its parent for money (`pca.mts`). The owner's words cover it ("if the group loses its FHC standing"), and the handoff says it of the request, but neither the handoff nor a test names a bank under the regulators' minimum. `insurer-support` stops at "adequately capitalized".
4. `insurer-support.test.ts:127` holds the words "Authority unavailable". A repair of finding 2 that returns no bars at all refuses with other words and fails that line; the one above does not.

## The round, point by point
| Point | Verdict | My evidence |
|---|---|---|
| `shortfall` | Pass | `short.mts` (4 companies), `solvent.mts` (3, surplus $11.9M to $13.4M over a $5M minimum, nothing lacking): what is due is taken to the cent, a cent more refused, in 34 of 35 months tried (in the other, $4.57M was due and the parent's board, which weighs any outlay against its equity, takes $3.86M and no more). What settles is what was signed. Claims paid the next months rise by it, and the company's ledger sums to 0. Without the standing a solvent company gets not one cent |
| Support by each cause | **Fail**, finding 2 | `support.mts`, `pca.mts`: CRA, rating, formal agreement, capital, capital with a formal agreement: exact sum settles, a cent more and a second order in the patch refused. Consent order alone, or on an adequately capitalized bank: refused |
| Opens nothing else | Pass | `opens.mts` on both trees: 18 other orders (agency capital, dividend and advance; the insurer's own dividend, advance, restart, launch; parent and bank dividends; buyback; tender; parent note; help for the bank), each alone, in one patch, before and after, under four causes. Alone, every answer is as before the round. In one batch with the support every other company's order is refused. `votes.every` drops the relief if one order of a batch is not support |
| A pending request to support the bank | Pass | It stays "requested", its amount 0, its need as before; answered beside the support it goes on as it did alone |
| The two shared-cost bases | Pass | `cost.mts`: my own search for the first twelve full closes finds months 48 to 59, as the code does. One month by hand: space 980 of 1,996.96 of $27,041.17, people 7 of 14.264 of $247,087.36, and by revenue $1,663,720.20 of $2,151,931.60 of $53,773.62: $176,101.39 and $134,527.46. The twelve average $172,130.27 and $130,596.44, the code's to the cent |
| The study on them | Pass | `study.py`, my own sums from the config: base case, all counts, bands, crossings and misses on the three bases equal the handoff's table. By revenue 66 cases are earned back and 65 funded |
| A company under its state that can pay all | Pass | Both halves broken by me: the test fails on the close of the month it should end. It does not reach finding 1, since that company was not winding down |
| The seven assertions | Pass | `mut.py`: each line broken alone fails at the assertion written for it, with the figure or refusal it names |
| `moved` | Pass | It cannot refuse a good save: what is lost to the agency is cut from exactly that sum. `moved*.mts`: seven long games with an agency that comes and goes, storms, a takeover and exits: every month loads; in the two games with a count, 220 changed values, none loads |
| `hire`, a storm's first estimate | Pass | The reasons are true: no save keeps past hiring freezes, and the estimate is a draw. In the states I tried (`est.mts`) neither loads changed at all |

## The whole stage
w1, w2: the full reviews; fw1: the round; w3: this one. "Tests" means the stage's own, whose last full run on GitHub was of the first candidate.
| Row | Verdict | Who proved it |
|---|---|---|
| A1, A2 | PASS | w2 |
| A3 | **FAIL**, finding 2 | w2 for the rest; w3 |
| A4, A5 | PASS | w1 |
| B1, B2, B3 | PASS | w1 |
| B4, B5 | PASS | w2 |
| C1, C2, C3 | PASS | w1 |
| C4 | PASS | w2 |
| D1 | PASS | w1 |
| D2 | **FAIL**, findings 1 and 2 | w1's finding 1 is mended (w3) |
| D3, D4 | PASS | w1 |
| E1, E2, E3 | PASS | w2 |
| E4 | **FAIL**, finding 1 | w2's finding 1 is mended (w3) |
| E5 | PASS | w1 on own costs; w3 on all three bases |
| E6 | PASS | w2 |
| E7 | PASS | w1 |
| E8 | **FAIL**, finding 1: a good save is refused | w2 for the rest; w3 |
| F1 | **FAIL**, finding 1: an invariant fails in ordinary play | w2 for the rest |
| F2, F3 | PASS | w2; pins again after the round by the integrator (`i1-handoff.md`) |
| F4 | PASS but for finding 2; the owner's open questions stand | w2, w3 |
| F5 | Not due: after a PASS | – |

**Not done:** no whole suite, long pairs or broad deliberate errors (GitHub's); no records; no timing.
