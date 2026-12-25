# Stage 30, recheck, second part: point 5 (the save that did not load), reviewer r2, the state and the check
**Point 5: PASS. The whole stage: PASS**, on what I reviewed in three parts. No blocking finding is open. `suite-f.log` was still empty when I finished, so this rests on my own runs and on the full pass of the tree before (`suite-e.log`, 4,384 tests). The coordinator still has to see `suite-f` pass.
Candidate `side/w30f`, tree 0518cc72, unchanged by me. My work is in `s30/p5/`; `run.sh SCRIPT args`.

## First: a good save it would refuse
None found. `p5.mts` (and `hold.mts`, the same with one large order to lend) plays companies the bank owns badly: bills left for months, money brought in parts or whole, advances, dividends, loans and deposits, failures, exits, money sent home, past year's ends. 14 games, 613 months. `held.mts` adds the state those did not reach: 10 teams, $1.5M of loans on the company's books and bills beyond the bank's own assets, 26 months.
| Company | Teams | Treasury's row at its lowest | My bound at its lowest |
|---|---|---|---|
| cdc (7 games, 2 under a holding company) | 1 to 20 | -$14.2M | -$15.2M |
| swapOffice | 20 | -$5.6M | -$6.5M |
| securitizationOffice | 20 | -$8.2M | -$9.2M |
| leasing, merchantSub | 20 | 0 | 0 |
| advisory (a financial subsidiary) | 5 | -$0.4M | -$1.4M |
| cdc with $1.2M to $1.5M of loans and large bills (`held.mts`) | 10 | -$1.0M | -$2.0M |
| cdc and swapOffice; cdc, securitizationOffice and leasing | 12, 10 | -$6.8M | -$7.7M |

- My bound is my own sum from each company's ledger and its order. The row was never under it.
- The bound has no slack of its own, but the row stood at least $0.86 million over it every month: that is what the bank itself owns, its office above all. A good save near the line would need a bank with next to nothing of its own. None of my games came near; r1 has that case.
- Every month: saved, loaded, the same hash. In the months below nothing, and every fourth besides (in `held.mts` every month): played again from the save of the month's start, alike to the hash, and the packet loads and forecasts the same.
- Books of round 3 that its check refused now load, in 69 of the months of the games listed.

## Altered figures
- At the bound taken, a cent below refused, in every month with a bound tried. In an ordinary month the first weight whose capital comes to a cent is refused, as before. Another row below nothing is refused each time.
- Each month is judged by its own books: closes three months old gave the same answers.
- **A bank that owns no such company** (`same.mts`): plain; with a desk of its own; with the holding company's corporation of 20 teams, bills unpaid and then paid. 1,666 altered rows, the check before and the check now: the same verdict each time, 733 refused.
- Packets carry no such history, so the check does not reach them. That is as before.

## Deliberate errors, 7 of my own, against `owned-company-bills.test.ts`
Caught 3: the company's cash not set apart; every month judged by the last close; any row of the bank let below nothing.
Lived 4, the code right in play: holdings not set apart; an advance forgotten; a financial subsidiary treated like the rest; the holding company's companies counted.

## Non-blocking
**N1. The parts of the bound for holdings, an advance, a financial subsidiary and the holding company's companies have no test** (`profit.ts`, `leastOther`). The first matters most: without it a cdc with loans on its books and large bills would again write a save the game refuses. `held.mts` plays that state: in 10 of its 26 months the row is below what the bound would be without the loans, twice in the month the money came, and every one of them loads. One case with loans would hold it. Stage 34 takes the whole bound out, so I do not ask for another round.

## The whole stage
My earlier blocking finding (the four guards untested) is closed: each guard taken out fails a test. The 15% held to the cent in every game of all three parts, in the same month too. Good saves load; altered ones that move money are refused, but for the one figure at a year's end already on record (N1 of `s2-report.md`). The points on the "Not now" list stay open for Stage 34 and are no reason to stop the stage. Money, tax, the screens and the figure behind the bound are r1's.
**Not done:** the whole suite, W13, the bank with nearly no assets of its own. Time: 14 minutes.
