# Stage 30, reviewer q2: authority, the 15% limit, lifecycle, saves, who decides, config, tests
**FAIL**: three blocking findings, all in unit a's code, all about money an owner brings to a corporation that is short. Saves, the limit itself, the credits by desk and the default game hold in all I played; no month stopped the game and no good save was refused.
Candidate `side/w30c`, tree f2005aad, unchanged by me. My work is in `s30/q2/`; `run.sh SCRIPT args` runs a script against the candidate. GitHub's result for this tree: `s30/suite-c.log`, PASS (4,328 tests).

## BLOCKING
**B1 (a). Capital ordered the first month the owner can see that a corporation could not pay is accepted and voted, then refused at 11a.** `sim/src/businesses/settle.ts:63`, with `community.ts:188-189`.
At the order the corporation is still "effective", so any sum is accepted. At the lock the unpaid bill suspends it, and at 11a only `wanting` is allowed: "Authority unavailable", nothing paid.
Reproduce: `run.sh cure2.mts` (corporation of $1.5M with a $1M loan, left to run; no hand on the books).
| Holder, month | It lacks | Ordered | Accepted | At 11a |
|---|---|---|---|---|
| Bank's, 51 | $1,713.44 | $1,713.44 | yes | settled |
| Bank's, 51 | $1,713.44 | a cent more | yes | "Authority unavailable" |
| Bank's, 51 | $1,713.44 | $500,000 | yes | "Authority unavailable" |
| Holding company's, 58 | the same | the same three | yes | the same |
`cure.mts` shows the same for a partner's corporation. How often: the first month after any corporation's first unpaid bill, unless the owner brings no more than it lacks. Same fault as round 1's B2, by a commoner road. Checklist A4; it is told in the log and leaves no trace.

**B2 (a). A corporation suspended for an unpaid bill can never start again unless its income covers its costs.** `settle.ts:63`, `lifecycle.ts:176`, `community.ts:340`.
The owner may bring only what was lacking at the last close, but the month's own costs fall due before that money arrives at 11a. A bill is therefore always unpaid at the next close, and restart is refused while one is.
Reproduce: `cure2.mts`: all it lacks is brought every month for 14 months; unpaid stays near $22,000 and no restart is ever allowed. `cure.mts`: the same over 8 to 10 months, partner's corporation too.
How often: a desk costs about $22,300 a month, so any corporation with less than about $5.5M lent. The event tells the player to "Resolve monitoring, cash and term findings before explicit restart"; for this cause no order can. The way out is a runoff to the last loan (up to ten years), and no second corporation of that kind before it ends.
It follows from decision 9.30.14, taken by default; its row does not say so. A suspended insurer or dealer may be given any sum (`settle.ts:59-61`). Checklist A2 (restart), A4.
Repair for both: while suspended, let the owner bring any sum, as those two may; keep `wanting` for a runoff. Test: the first month, then a restart.

**B3 (a). While the bank stands at or over its 15%, money that only pays what its corporation has promised or owes is refused.** `community.ts:126-130` and `:112`, asked at `settle.ts:216` and `:601`.
1. *Accepted, then refused.* `welfareCount` is read again at 11a. The month's repayments have by then turned loans into cash, so the corporation's worth plus the order passes what it holds, and the count rises by a few hundred dollars. Reproduce: `run.sh curelimit2.mts 80000000 25000000 0`. The bank fills its limit with $3.1M of deposits, all inside it, then its capital falls; the corporation winds down with $125,000 still promised. The whole sum settles in months 39 and 40. In every month from 41 to 54 it is accepted, then "Public welfare limit". $10,000 less settles.
2. *Refused at the order.* A corporation worth less than nothing counts as nothing, and what pays its bills then counts in full. Reproduce: `run.sh curelimit.mts 0 18`: $109,600 of bills refused for 18 months running. They wait and the corporation cannot close.
How often: rarer than B1 and B2: a bank at its limit with a short corporation. A bank losing money passes its limit without buying anything. Checklist M3 ("signed installments are paid; only new commitments stop") and the stage's own row 9.30.7 ("let through"). The test (`community-limit.test.ts`, "money that only pays for what was promised adds nothing") asks `overWelfareLimit` directly and plays no month.
Repair: judge such money on the last close at both times, or leave what is within `wanting` out of the limit.

## NON-BLOCKING
1. (a) Guards no test holds, each run on six community files (cash, routes, limit, readers, shares, tax), the code right by reading or play: a missed draw as a finding (`community.ts:187`); late tax as a finding (same line); set-up refused on an agreement about to end (`settle.ts:105`); late tax loaded with cash in hand (`entity-validation.ts`, `end > ...`); the agreement's date in each close (`community-validation.ts:132`).
2. (a) Late community loans in the examiners' figure (`game/supervision.ts:98`) and in the insurance assessment (`game/assessments.ts`) have no test. A7 asks one for each reader but does not list these two.
3. (b) What the act's development costs on the CRA view (`game/cra.ts`, `developmentCost`) has no test; what is really paid has.
4. On the same six files two more lived: a corporation's bills in a trial of the group (a, `community.ts:396`) and what is paid into funds among investing cash flows (b, `corporate/history.ts`).
5. (a) An unknown field added to a saved desk loads. It does nothing.
6. An order for capital given to a sound corporation in a month when a review finding suspends it is refused at 11a in the same words as B1 (`near.mts`, month 45). B1's repair covers it.

## Rows
| Row | Verdict |
|---|---|
| A1 | Met |
| A2 | Not met for restart (B2); the rest met |
| A3 | Met: orders landing on the limit to the cent settle, a cent over is refused, either way round, promises and corporation together (`near.mts`, 12 months); by integers in every month of `tri.mts`. The holding company's corporation is free of it. No other hard gate found |
| A4 | Not met: B1, B3. Own cash, advances and Regulation W met; a pledge and a distribution leave out what is promised |
| A6, A8 (lifecycle) | Met. Three desks at once share one list, no offer twice, no fund offered to a corporation |
| B1, B2, B6, B8 (dates, saves) | Met |
| C5 by desk | Met. The desks' shares add up to the return's figure in every month of 536, two desks with funds in both |
| D1, D2, D3 | Met; tests as above |
| D4 | Not met while the bank is at its limit (B3). A closed corporation sends home the last cent; a cent more is refused (`home.mts`) |
| D6 | Met. No fund signed but by order |
| D7 | Met as far as played: packets forecast as the game does. Worker parity not looked at |
| D8 | Met. See below |
| E1 | Met. None of the banned functions; no name; every figure of both files has its reason in the text |
| E2 | Met. With the seven accounts taken out the four Stage 29 hashes return, in the tests that passed on GitHub for this tree; I did not run them again. Without the line only empty lists are read |
| E3 | Met. Two version lines changed; the older hashes stand, each now with this stage's columns taken out first |

## Orders at their exact limit
| Order | Result |
|---|---|
| Capital, a sound corporation, to the 15% | Settles; a cent over refused at the order |
| Capital, first month after an unpaid bill | B1 |
| Capital, suspended or runoff, all it lacks | Settles, a cent over refused; at the bank's 15%: B3 |
| Advance to the 15% | Settles. Past its collateral at 11a: refused, told, no trace |
| All its cash taken home, corporation at work | Accepted, then "Trapped cash or deficit", told, no trace; as for other lines |
| Holdings, bank's or corporation's, with or without capital beside them | Settle at the limit; else "Cash" or "suspended" at the lock, told |
| Renewal by a month, restart, runoff, conversion | Take effect or are refused at the order |

## Play (invariants on; each month saved, loaded and continued to the same hash)
| Runs | Months | Bad |
|---|---|---|
| `long.mts`: two desks with funds after a conversion, change of owners, failures, freezes, changes of who decides; one past the first desk's last credit and close | 236, 150, 150 | 0 |
| `tri.mts`: bank's desk, its corporation and the holding company's together, random orders, own reckoning | 350 | 0 |
| `owner.mts`, `owner2.mts`: change of owners beside a fund signed, a loan and a fund, conversion, runoff, freeze, change of who decides, policy, the same month and one apart, from three starts; ten more with frequent failures | 82 games of 17 months | 0 |
| `edges.mts`: the table above, on copies, seven seeds | 178 | 0 |
`edges.mts` lost one seed and `near.mts` one run to my own offers, numbered like the market's; I corrected `near.mts` and it passed. Eighteen more games of `owner.mts` count for nothing: nine meant to force a failure in the month itself could not load, nine named a style that does not exist; failures came at random in `owner2.mts` and `long.mts`.

## Altered fields (`alt.mts`: two desks with funds, loans one and two payments late)
Figures beside a close, the two new ones among them: 0 of 44 load altered, in four closes. Credits by desk in a close: 0 of 26. The table of credits: 0 of 35. The bank's published book: 0 of 84. Desks' closes: 8 of 371, all cash or room as recorded at the time. Of 25 changes of shape (shares dropped, swapped or moved with the sum kept; days moved from 30 to 60; desks swapped) only the unknown field loads.

## Deliberate errors: 20 of my own, none in `errors.json`
Caught 9: a team at work before it is hired; money never goes home; agreement ends a month late; offers numbered twice; promises missing from liquidity; desks' shares not checked on load; pledge forgets promises on load; conversion on the old date; who decides not checked on load. Lived 11: points 1 to 4 above, and the shares by desk of the last close, which the replay checks as well.
**Not done:** money and tax arithmetic, the study (q1's); W13; the pins again. For some minutes three of my processes ran, not two.
