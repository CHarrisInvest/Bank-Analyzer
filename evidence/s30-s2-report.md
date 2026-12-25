# Stage 30, recheck of round 3, reviewer r2: the guards' tests, the 15% in the same month, altered tax records
**PASS on my points and what they touch.** No blocking finding. The word on the whole stage waits for point 5, which I leave out as told.
Candidate `side/w30e`, tree 9254b0fd, unchanged by me. My work is in `s30/s2/`; `run.sh SCRIPT args` runs a script on the candidate. GitHub's result (`suite-e.log`) was still empty when I finished: I lean on none of it.

## 1. The four guards: held
Each of the four taken out alone, `community-guards.test.ts` fails (`muts.log`): capital before the order, capital once funded, a run, a supervisory hold. Each is played with an order at the bank's desk and at its corporation, and asserts the reason and that nothing is lent. The run is made by its score and lives to the lock, which my own script did not manage.

## 2. The 15% in the same month: held, to the cent
My own scripts and reckoning, from the ledgers and registers: the bank's holdings and promises, and for its corporation the larger of its worth and what it holds and has promised.

| `same.mts` 1 and 20 teams (first bill unpaid), `draw.mts` (a draw waiting) | Result, the same in all three |
|---|---|
| By hand, money first or holding first, together at the limit | both taken; a month on never over |
| The same, a cent over | whichever comes second is refused |
| A cent, a cent less and a cent more than what is lacking, the limit then filled | to the cent taken, a cent more refused |
| A policy, a department head, with offers for more than the room | bills settle in full every time; the desk takes only what is left |
| Limit already full, nothing new (desk by hand, by policy, by a department head) | bills taken and settled; restarted after two months |
| The corporation signs a take of its own beside its bills' money | the take is refused at the lock as suspended, the money settles |

- Nothing is counted twice: with a draw waiting, money that only covers the promise uses no room.
- Random play, `limit.mts`: 6 games of 60 months, a limit of 5% filled to the cent by hand, policy and department head, with bills' money, capital, advances, dividends, conversions, failures. The bank's money, that month's included, was never over in a month with something new; the last round's version of this script found up to $44,016.56. A cent over: refused all 102 times. Bills' money alone: accepted all 53 times. No capital was accepted and then refused.
- Two games with twenty teams, the same script: never over. There the board refused very large sums for long unpaid bills ("Risk exceeds mandate"; $2.39 million at a bank with $17.3 million of equity). That is the shared rule on size, not the 15% (`why.mts`). Smaller sums were accepted and settled, and brought what was lacking from $2.39 million to $0.63 million in a year; then the board gave less than the team cost, and it was not cured in 16 months. Not of this round, and a runoff stays open.
- Five advances were accepted and refused at 11a for want of security, a fee or cash for bills: the "Not now" item.
- Deliberate errors in the new code, 6 of 6 caught: takes at signing, deals after the lock, a settled holding, the policy's room, the holding company's takes, bills always counted.

## 3. Altered tax records: refused; good saves taken
- `unpaid2.mts`: all seven alterations refused, the untouched save loads. `unpaid.mts`: every change to the last return or to the tax book refused, in three months running.
- Good saves (`good.mts`): the bank's corporation and the holding company's, 66 months each, with 11 year's ends, 71 months of loss, claims, refunds due, a runoff, a close, all sent home. Every month saved, loaded and packeted: none refused.
- Insurers accept what they did: the comparison is the same, moved to `books.ts` `taxMoved`.
- Deliberate errors, 3 of 3 caught: the check left out, December forgotten, the refund not asked.

## Non-blocking
**N1. At a year's end with a refund due, one figure of the December return can still be altered.** `books.ts` `taxMoved`: a claim below nothing is read as nothing, and the refund is set only against the return's total. `twin.mts`: the December close's federal claim changed by a cent loads; no money moves, and the game stops in April, when the refund is recorded ("Invalid subsidiary books"). Only a save altered by hand; the insurer's comparison, which the order asked for, has the same gap. For the later stage: at a year's end also set the two claims against the return's receivable.
**N2.** An older close's unpaid tax altered by a cent still loads in some months. It is archive only: tax owed comes out the same.

**Not done:** r1's points (screens and totals), point 5, W13, the whole suite. Two twenty-team games of mine did not open at first, their capital being over the small limit I had set; they were run again with less. Time: 15 minutes.
