# Stage 29, final full review, reviewer y2: authority, lifecycle, saves, pool, who decides, config and tests

Candidate `side/w29d` (tree-g), unchanged by me. Scripts, logs and copies are in `s29/y2/`.

**VERDICT: PASS.** No BLOCKING finding. Seven NON-BLOCKING ones: one difference between two ways of giving support (1), four lines with no test that holds them (2 to 4, 6), one inherited gap (5), money kept back while the bank is short (7).

## Payments
My table, made from the code before I read the handoff's: claims; refunds, commission and premium tax; cover's quarter and the part over its basis; people, vendor, review, notice and severance; bonds; federal and state tax by the quarter, in January and beside April's refund; an advance and its fee; setup; dividend; hand-over; money home. It agrees with `fw3-handoff.md`; I found no payment that is missing there.
How each was reached with no cash (storms of a size taken from the company's own cash, invented markets, with orders in the months about them):
| Run | Games, months | Result |
|---|---|---|
| `fuzz.mts 11`, monthly checks on | 67, 968 | 0 bad |
| `fuzz.mts 12 off`, checks off, every month's save loaded | 50, 763 | 0 bad |
| `fuzz2.mts 21`, `fuzz3.mts 31` and `33`, companies that owe tax, cover slow to pay | 220, 2,453 | 0 bad |
| `fuzz3.mts 44 off`, the same with the checks off (tax waited at 17 closes) | 39, 617 | 0 bad |
| `long.mts 1`, storms drawn by the game on shores of my own, up to 150 months and after the end | 25, 1,287 | 0 bad; 7 taken over and all handed over, 7 ended by themselves. Nine more games played on without saves: 0 bad |
In `fuzz3 33` alone tax waited at 57 closes: 12 in a runoff, 10 at January's close, 4 beside money from the parent. A bill stood unpaid at 362 closes, claims at 360, refunds or cover at 46; 47 takeovers. Not met in random play: tax that waits at the very close of a takeover, and an order to convert that settled beside it. Every month of `fuzz` and `long` was saved and loaded; in `fuzz2` and `fuzz3` the save's own two checks ran every month, and the save itself was loaded wherever tax waited, at each takeover, hand-over and end, and every fifth month. About a third were played on beside a copy.

## Rows
| Row | Verdict | Evidence |
|---|---|---|
| A1 | PASS | `small.mts`: no election, another state, no actuary: refused. An insurer under either of an agency's outside carriers' names: refused |
| A2 | PASS | Reviews due 2, 2 and 6 months after signing. In force 13 months after it (Build, Lift-out) and 10 (Partner), a lapsed consent renewed on the way; Buy ends as a proposal |
| A3 | PASS, finding 1 | Support table below; an unresolved incident at the bank, a failed review, a bill or late tax stops new policies, and only the player restarts |
| B4 | PASS | `pool.mts`, 3 games of 16 months: one size of pool on both books, never over the pool, the agency's register and the company's the same to the cent, the pool unmoved by the appointment |
| B5 | PASS by reading and GitHub's tests; the freeze and the room lines broken by me are caught | |
| C4 | PASS | Cover signed at work, beside an end, when the last has run out; a failed reinsurer in the same month. No mode signs cover |
| E1 | PASS | GitHub: tests, lint, types and the examples pass (the coordinator's word) |
| E2 | PASS | Settlement measures on the open month; an order refused leaves the books as they were |
| E3 | PASS | All three routes in every probe; one insurer at work at a time |
| E4 | PASS | Ended by itself, by its state, after a storm in its runoff. Nobody under its state for over 60 months; the money goes home once, nothing is left (`home.mts`); finding 7 |
| E6 | PASS | Three modes in the starting games and as orders; automation moves price, room and bonds alone |
| E8 | PASS, findings 2 and 5 | Altered fields below |
| F1, F2, F3 | PASS | No random, clock or power function in the insurer's files; no company named; reasons in `insurer.json`. The four hashes of Stage 28 stand in the two tests behind `beforeInsurance`, which refuses a column that is not zero. Every step is behind `if(insurers)`. Inherited tests changed only by that wrapper, the re-pins and the two version lines |
| F4 | PASS | Rows 9.29.41, 9.29.38, 9.29.39, 9.29.13, 9.28.28, 9.17.4, 9.15.14 opened and say what is cited. No gate without a row |
| F5 | the coordinator's | |

## Support (`sup.mts`, a real loss in the open month; $108,600 lacking)
| The order signed while | Loss in the month: none / $22M (slips to adequate) / $23.5M / $27M |
|---|---|
| standing lost by its CRA record, or a formal agreement | settles / settles / refused / refused; a cent more refused at signing |
| consent order | refused at signing |
| standing intact | settles / **refused** / refused / refused; a cent more settles, as ordinary capital may |

## Altered fields (`alt3.mts`, `alt4.mts`: up, down and taken out; full load for what the checks pass)
Partner: tax that waits, one and two months on, in a runoff, with money in, taken over, ended, three months after. Build: at work, tax waiting, ended. Lift-out: at work, tax waiting. 27,886 changes in 13 states. What loads: an empty `order` or a `collateral` of nothing taken out (the same thing said otherwise), and the inherited fields of finding 5. GitHub's `altered.mts` over the insurer's own record: 0 bad in the parts finished.

## Findings, all NON-BLOCKING
1. **Support to the minimum is refused for a month if the bank slips to adequately capitalized in the very month it settles and the standing was intact.** `settle.ts:277` with `relieves` (`settle.ts:236`): the relief is asked of the last close. With the standing already lost the same payment settles. The owner's rule names "only slipped" as allowed. It needs the insurer under its minimum and a large loss at the bank in one month; the order can be signed again the next month. It would matter only if the company were also taken over at that close. Not a loosened gate; to be mended or said in 9.29.41.
2. **The line at `insurer.ts:319` ("what stayed owed") is held by no test, and it is the only guard.** In the tree every such save is refused: 690 of 690 changes to `tax.federal.unpaid` and `tax.state.unpaid`, by a cent, each and both, in every month on record (33, 37 and 45 rows, a closed year included). With the line broken in a copy, 492 of the 690 pass both of the save's checks, and those loaded in full loaded: no other check stands behind it (`line319.mts`). So the code is right and the test is short. The present test changes only the last month, which the tie to `child.tax` refuses first. Add to "is proved in a save": `refused(y=>{row(y,month(y)-2).tax.federal.unpaid+=1;})`. `fw3-handoff.md` ("16 of 16 caught") is wrong on this one.
3. **No insurer test has an unresolved incident at the bank** (`insurer.ts:167`, `!!s.incidents.tail`). Without the clause authority, guards and writing pass, and no insurer test names it. It works: `outage.mts` suspends the company. Its news does not name the outage as a cause.
4. **No test has an insurer take a carrier's name** (`insurer-policies.ts:203`, first half). The comment in `insurer-pool.test.ts:197` says it, no line asks it; the code refuses it (`small.mts`).
5. **Inherited.** The working fields of a subsidiary's tax (`ytdTaxableIncome`, `nolAtYearStart`, `federalCurrent` and like) and `supportedTiming`, `reserved`, `carry`, `premium`, `flows.agency*` load when changed. It is so for every subsidiary; for Stage 34.
6. `insurer-policies.ts:197`, another company of the group already holding the agency: no test fails without it. I found no way to reach it: the older company's last policies end before a newer one can work.
7. **What a company that has wound down still has stays there while the bank is undercapitalized or the parent is restricted.** In 2 of 10 ends in the long games $1,896,136.48 and $1,903,645.62 could not be sent home for 20 months, though the ceiling shown was that sum. I looked into the first: the bank was undercapitalized, its parent restricted and asked for $2,036,230.52 for the bank, and the board refuses any dividend then (`consent.ts:95`). The second I did not. It is the ordinary rule, the same for lines 32 and 33 (9.28.28), and goes once the bank is cured; but the money is kept from the one use it is wanted for, and the ceiling says nothing of it. For Stage 34.

`storms.mts` from month 25 to 33 is BAD on GitHub only because nobody is covered yet by Build or Lift-out: the script's own starting month, no fault of the tree. The four older survivors ("estate unproved" and three more) I did not judge again.

## Lines broken (`mine.json`, 14, none in `errors.json`)
11 caught: cover signed with the end; a license about to run out; leverage assets; the trial's minimum; an agency opened later; the agency past its room; commission twice in HI; April's refund; policyholders' cash; the hiring freeze (`first-months`); the bank's own agency (`ends`). 3 live: findings 3, 4 and 6.

Not done: my own run of B5's arithmetic, a Build or Lift-out company with tax waiting in a runoff in the altered fields, and GitHub's rest, which was not over.
