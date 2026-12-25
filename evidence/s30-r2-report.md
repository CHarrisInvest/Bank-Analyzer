# Stage 30, reviewer r2: authority, the 15% limit, lifecycle, saves, who decides, config, tests
**FAIL on one finding, tests only.** The code did the right thing in every case behind it. No good save was refused, no month stopped the game, and holdings with promises never passed the 15% by a cent.
Candidate `side/w30d`, tree de008b69, unchanged by me. My work is in `s30/r2/`; `run.sh SCRIPT args` runs a script on the candidate.
GitHub for this tree (`suite-d.log`): 4,363 tests, lint, types, examples and deliberate errors pass. RESULT FAIL came from the 8 `owner.mts` play runs: they read the tree's path as the line's name. The corrected script now in `probes/` passes all 8 here (60 months each, `owner.log`). That job still has to be run again there.

## BLOCKING
**B1 (a). No test holds what stops a new holding because of the bank's own state: capital before the order, capital once it is funded, a run, a supervisory hold.** `sim/src/businesses/community.ts:267` and `:422`. Checklist D2 ("pre-action and funded pro formas"), D1, A1 ("refused at order and settlement").
- Proof: I took out the funded pro forma, the look before, and the run and hold together, one at a time, and ran all ten `community-*` files. All pass each time (`muts2.log`). No other test file uses a desk of this line. `community-book.test.ts:122` hands `settle` a flag and never asks how the flag is found.
- The code is right (`pro.mts`: bank's desk, bank's corporation, holding company's). With the well capitalized line just under the bank's ratio, a $1M loan is "Funded capital restriction" and nothing is lent. With the line just over it: "Pre-action capital or supervision". Hold: refused. I did not see the run refuse: the mark I set was cleared before the lock.
- How often: any bank close to the well capitalized line, in a run or under a hold. Same kind as round 1's "given economy" finding (D7 named, right, untested), which was blocking.
- Wanted: one test for each of the four. `pro.mts` is nearly that.

## NON-BLOCKING
**N1 (a). A new holding and money for bills in the same month leave the bank over 15% by the engine's own count a month later.** `community.ts:141` (`mends`), `:267`, `overWelfareLimit`. The course of round 2 says such money does not count, so I do not fail it; whoever owns that course should see the figure.
| Same two orders (`samemonth.mts`) | One team | Twenty teams |
|---|---|---|
| Limit as signed | $3,429,782.16 | $3,436,963.11 |
| Both in one month, either way round: accepted; counted a month on | $3,452,050.00, over by $22,267.84 | $3,835,450.00, over by $398,486.89 |
| Money first, the holding a month later | refused | refused |

- Bound: two months' full costs for each corporation short of cash (up to $44,600 for one team). It does not build up: it counts from the next close, and nothing new is signed until it is spent. The corporation never lent it on in any run. The same end is allowed the other way: fill the limit, then pay the bills.
- Row 9.30.7 lets through only money for promises. The row that replaces 9.30.14 should state this case. If it is not wanted: count such money whenever something new is signed in the month.

**N2 (a). A dividend or an advance is accepted, then refused at 11a, when who decides changes in the same month.** `game/loop.ts:818`, `community.ts:199` (`acceptable` guards the desk's own policy order only). Reproduce `modes.mts`: a delegated desk with its review set off; sign a dividend or an advance; then set staffing to manual or policy, or the hands-on style. "Authority unavailable", nothing moves, the desk is suspended. Setting first: refused at once, as it should be. Bank's and holding company's corporation alike. Rare: it needs the review off under a department head. Table B of `fw2a-handoff.md` says no such cell exists.

**N3 (a). A corporation's tax record can be altered and still loads, and then moves money.** `entity-validation.ts:226` on; insurers have the check (`insurer.ts:305`, `invalidTax`), this line pays by the same `taxDue` and has none. `unpaid2.mts`: last close's federal tax unpaid set to 0: loads, $1,910.98 is not paid until the next quarter, checks on. A cent on `stateUnpaid` or `refundDue`: loads, the next month stops ("entry does not balance"). Only a save altered by hand, so not a state the game reaches. Repair: the insurer's comparison.

**N4 (a). A take is accepted in a month whose lock is already bound to suspend the desk** (first bill unpaid; agreement ending this month; `take.mts`). It is refused at the lock with the reason "suspended", and the offer is gone. `acceptable` could ask `finding` and `expired`.

**N5 (a). After an advance the view's room under the limit is short by the advance for a month.** `community-view.ts:16` (`standing`). Room shown $847,792.87; the engine rightly takes $947,792.87 and not a cent more (`spare.mts`). No test holds that term.

**N6 (a). Other code no test holds**, right by play or reading: an incident or weak compliance as a finding (`:165`); promises and signed orders in the dividend's ceiling (`spareCash`); set-up beyond its cash refused at signing (`ownerBar`); tax owed in what is lacking (`lastClose`).

## Asked: the save with tax late and cash in hand
- The builder's forged save is refused by `businesses/profit.ts:1249` ("Invalid entity cash"): the accounts by business line keep each entity's change in cash. Behind it stand the ledger check (the five cents have no other side), the cash flow statement and `entity-validation`.
- A forgery that ties in the ledger, the journal, the flows and the schedule (`forge.mts`) is still refused, by that first check and by `entity-validation`. So the guard is a second lock and needs no test of its own.
- Late tax is hardly reachable by play: every payment leaves the tax owed aside. 12 games of lending the last cent found none.

## The limit
| Tried (`limit.mts`, lots down to a cent) | Result |
|---|---|
| 6 games, 30 to 90 months: the bank's desk and one or two corporations; each month the room filled to the cent and a cent more asked; capital, bills' money, advances, dividends in any order; restarts, conversions, failures | Holdings and promises over the limit: 0 cents. A cent over: refused all 187 times. Bank's money over: N1 only, at most $44,016.56 |
| Bills' money, restart, then a new holding | It counts from the next close: refused while over |
| Advance, then capital, then a holding | An advance never funds a holding and is repaid before the next one |
| Signed in one state, settled in another; two corporations at once | Same count both times |

## States and orders
My cells beyond Table B, each order alone and beside every other, both ways round, then two months on (`cells.mts`): authority with no company; formed; formed with its agreement over; that wound down (all goes home); hiring freeze with no team yet; agreement ending now; no review; no review and agreement over (cured in two months, one order each); first month after that restart. Both groups' corporations at once: `two.mts`, 7 games, 310 months.
- No sum accepted and then refused but Regulation W (inherited) and N2. Nobody waits for ever: each state had an order that worked, or an exit.
- Not played: the holding company's corporation only as far as its first four states in `cells.mts` (in `two.mts` for the rest); the table for an ended agreement was cut off at the time limit.

## Rows
| Row | Verdict |
|---|---|
| A1, A2 | Met, but B1 for the tests of the bank's bars. Lapsed consent renewed, agreement ended, suspended, restarted: played |
| A3 | Met: see the limit; N1 for the course of round 2 |
| A4 | Met. Own cash only; a dividend at the ceiling settles, a cent more is refused, promised draws are then all paid |
| A6, A8 lifecycle | Met |
| B1, B2, B6, B8 as to dates and saves | Met. 217 months: two desks after a conversion, a fund each, past the last credit and two years on; every month saved and loaded, packet and continuation every sixth |
| C2, C3, C5 | Not replayed; unchanged since the last review, tests pass |
| D1 | Not met: B1 |
| D2 | Right, untested: B1 |
| D3, D4 | Met. Exit, conversion, going home played |
| D5 | r1's |
| D6 | Met but for N2. In no game was a fund signed without an order |
| D7 | Met. Packets and forecasts agree in every run |
| D8 | Met for what the game writes. Altered: pending orders 0 of 13, case 0 of 26, policy 0 of 7 load; closes 9 of 378 (recorded cash and room only); the corporation's tax rows: N3 |
| E1 | Met by reading and lint |
| E2 | Met by GitHub: with the seven empty accounts taken out every pin of Stage 29 returns |
| E3 | Met. The two version lines, and `beforeCommunity` put inside the older chains; nothing weakened |
| E4, E5 | Records and coordinator |

## Deliberate errors of my own: 19, none in `errors.json`
Caught 5: another desk's waiting orders left out of the count; two months of bills after an exit; restart on an ended agreement; advance as the agreement ends; dearer offers than there are.
Lived 14. B1: three (the first run twice, on four files and on ten). N5: one. N6: five, the incident twice. Harmless, another guard does the same work: capital settled this month in the bank desk's count (the lock already counted it); bills in a close, and a corporation's cash at the lock, on load (altered fields are still refused).
**Not done:** money and tax arithmetic, the study (r1's); whole suite, W13. Time: 48 minutes. The two errors of my scripts (offers given to a desk with no team; numbers used twice) were mine and are not findings.
