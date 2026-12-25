# Stage 30, reviewer p2: authority, the 15% limit, lifecycle, saves, who decides, config, tests
**FAIL**: four blocking findings, all small: one wrong result in each unit, one missing test in each. The engine never stopped, broke an invariant, or refused a good save in anything I played.
Candidate `side/w30`, tree c4d155fa. My work: `s30/p2/` (`mine.mts` random play, `long.mts`, `poor.mts`, `rescue.mts`, `edge.mts`, `along.mts`, `brand.mts`, `convert.mts`, `def.mts`, `ff*.mts`, `alt*.mts`, logs beside them; copies `w/`, `mut/`). GitHub's result for this tree: `s30/suite-b.log`, PASS (two expected pins, 73 errors caught, play and examples good).

## BLOCKING
**B1 (b). After a conversion the credits of the old desk's funds are shown on the new desk, which holds none.** `sim/src/businesses/profit.ts:133` (`creditDesk` takes the last bank desk that closed), used at `:706` and written into the load check at `:1058`; read again by the valuation, `community-economics.ts:113`.
Reproduce: `run.sh convert.mts TREE`. A bank with tax to pay takes a $2.5M new markets fund, converts to a partner, sets the partner's desk up. Over the next 12 months desk 1 holds the only fund and shows tax expense of $320,512 (the amortization alone); desk 2 never held anything and shows a tax benefit of $49,206. Desk 1's after-tax result and worth are too low by that, desk 2's too high. The line's total is right, and so is the bank's tax.
How often: every conversion, or closing and relaunch, of a desk with a fund, for as long as the fund runs (up to 17 years). Ordinary orders. Checklist C5, D4 (conversion valued). Share `expense` among the desks by what each one's funds brought; the check must follow, with one test.
**B2 (a). The owner of a corporation winding down cannot bring what it lacks: the order is accepted, then refused at 11a.** `sim/src/businesses/settle.ts:63` holds the sum to `wanting` (`community.ts:323`) both at the order and again at settlement, but `wanting` reads the books as they stand, and by 11a the month's repayments have come in. The sibling lines (`:67-68`) compare with the last close, which does not move.
Reproduce: `run.sh rescue.mts TREE`. A corporation with $620,000 of capital promises $250,000 in four draws; its own costs eat the cash (no hand on the books); it winds down owing $144,590. An order for $144,590, a cent less, $1,000 less or $4,000 less: accepted, voted, then "Authority unavailable", nothing paid. $5,000 less settles. The same at the bank's and at the holding company's corporation. Suspended, where costs exceed what comes in, the same order settles.
How often: every month of a runoff in which a corporation short of cash takes in more than it spends, which is every one with a paying loan, whenever the whole shortfall is brought. Bills and the promised draw then stay unpaid (over three years in `poor.mts`). The test (`community-cash.test.ts:79-88`) gives the order and never plays the month. Checklist A4, D4. Judge both times on the last close, and play the test on.
**B3 (b). C3, the community brand, has no test that holds it.** `test/community-shares.test.ts:185-191` is named "lifts satisfaction through the community driver once, up to its cap" and only asks that the whole satisfaction state differ: it does in the ninth digit, because cash differs. With `game/month/customers.ts:23` reading the level set instead of `developmentLevel`, all 12 files (community, tax-credits, cra, satisfaction) pass. The code is right: `brand.mts` gives driver 0.333 without and 0.705 with $2.5M held (level 1.744). Wanted: the driver by hand, with and without, and at its cap.
**B4 (a). D7, "none drawn on a given economy", has no test.** No community test uses `playAlong`; dropping `!work.driven` at `game/month/business.ts:82` passes. The code is right: `along.mts`, 8 months, no luck drawn, no offer, no failure, the same losses as the forecast, then saved and loaded.

## NON-BLOCKING
1. (b) Two joins from the desk to the return are held by no test, though both sides of each are: `community.ts:267` with `impaired` lost (a write-off then becomes deductible in the game) and `game/month/bank.ts:83` without `passed` (support then rests on losses counted as income). All 12 files pass with either. Code right by reading. Put them in the same batch.
2. (a) `corporate/history.ts:165`: the nine figures of community development beside each close (loans, late, charged off, provision ...) can be changed freely and still load, and the quarter's statements and ratios then print them. The product rows beside them have always been so (20 of 22 fields in the same test). The desk's own closes could prove them.
3. (a) A default bank misses its own draw. Balanced style, treasury by policy: cash falls from $3.6M to $0.8M in nine months as spare cash goes to securities, while the desk owes $0.875M in one month; the second payment waits and intake is suspended (`ff2.mts`, month 30, one fund of $2.5M and one loan of $1M in four draws). Paid the month after, no credit lost, all as designed (`community-book.ts:149`). Nothing holds the draws due back from the treasury's rule or warns of it. Overnight funds sold do not count either: with $26M overnight a $2.5M fund and a loan are refused for "Cash".
4. (a) Guards nothing tests: the hiring freeze (`community.ts:190`), a restart with a draw waiting (`lifecycle.ts:176`), a desk not closed with bills unpaid (`community.ts:354`), and on load the 15% limit and the one list of offers (`community-validation.ts:145-146`). (b): holdings with no Tier 1 capital (`cra.ts:366`). I played the first three: right.
5. (a) A policy order with mode "policy", then staffing taken by hand in the same month: the policy still signs that month and stays on (`community.ts:183`). All five sibling lines do the same; for a later stage.
6. (a) `test/community-cash.test.ts:199`: the conversion test returns with nothing checked if a review refuses. (a) Change list with nothing signed reads "Signed . Left ..." (`community.ts:212`).
7. (b) "four accounts" in `data-schema/src/save.ts:13` and `treasury-policies.test.ts:136`: seven now. Two figures have no reason in the config's text: `unit` ($1,000 lots) and the bad papers' income of 81 to 110%.

## Rows
| Row | Verdict |
|---|---|
| A1, A2 | Met. Wrong owner, no holding company, bad or expired agreement, late, doubled, refused, cancelled, expired, suspended, restarted: refused or played on. A corporation formed and never set up whose agreement runs out gives its capital back |
| A3 | Met. In exact integers over 15 random games (Build, Partner, Lift-out; bank, CDC, holding company's, two at once): never a cent over in a month that signed. Zero and negative capital, two orders in a month, capital falling before 11a, promises and advances: read and agreed. The holding company's corporation is free of it even with the bank over it |
| A4 | Own cash, advances, distributions and pledges met; rescue in a runoff fails (B2). Borrowed money is never lent on; promises stay out of distributions and pledges; Regulation W limits are the shared ones |
| A6, A8 lifecycle | Met. One list for the group, each offer once, one month |
| B1, B2, B6, B8 as to saves and dates | Met. 250 months with a change of owners, failures and a runoff: each year's row adds up and loads every month |
| C2, C5, C3 | C2 met. C5 fails by desk (B1). C3 right, untested (B3) |
| D1, D2, D3 | Met. A lift-out brings no clients |
| D4 | Not met: B1, B2. The rest right. Severance and notice once; bills and draws wait; all goes home at the end. B2 for the money its owner brings |
| D6 | Met. In random play no fund was ever signed but by order; a department head signs nothing before bounds; causes in the change list. 5 above |
| D7 | Right; given economy untested (B4). Forecast, packet and game agree |
| D8 | Met. Table of credits 0 of 26 fields load altered, limits 0 of 22, the case 0 of 35, the bank's published book 0 of 102, a middle close 4 of 140 (cash and room recorded, two paper dates of an offer not taken). 2 above |
| E1 | Met. No banned function, no name; 7 above |
| E2 | Met. I ran both pin tests with the seven accounts removed: all four hashes of Stage 29 and every older one return. Without the line only empty branches run |
| E3 | Met. The two version lines are the only inherited tests changed. Unit b's changes to unit a's tests weaken nothing: the pair test in three parts still plays every pair, and the total asked is the same; seven accounts for four; three tests added |

## Payments with no cash, by the game's own rules
| Payment | Reached | Result |
|---|---|---|
| CDC's bills, severance | Yes (`poor.mts`, bank's and holding company's) | Wait in 2320, intake stops, restart refused, paid as loans repay; closes at the end |
| CDC's draw | Yes, bills having eaten it | Waits whole over three years, paid as loans repay; what its owner brings is refused in a runoff (B2) |
| Bank's draw or installment | Yes, default bank (3 above) | Waits, paid the month after |
| New holding | Yes | None of the month's |
| Advance repaid | Kept back | Never short |
| Tax or taking back at the bank | Falls in the quarter's payment | Found by the funding steps |
| CDC's tax | Not reached by me either | Guard only |
| Bank that fails with a fund and a loan | Yes, month 28 | Saves and loads |

## Play
| Runs | Months | Bad |
|---|---|---|
| Random orders, 15 games (24 to 230 months; also with a moving economy and a costly bank): 24 kinds of order, among them freeze and thaw, two entity orders, placement, launch of a second or third desk, changes of who decides; monthly checks, save, load and identical continuation, packets | 1,454 | 0 |
| Long games of funds, a change of owners, failures, runoff: 250, 120, 120, 100, 90, 60 | 740 | 0 |
| Poor corporations and edge cases | about 330 | 0 |

## Deliberate errors of my own (18, both units, none in `errors.json`)
Caught 5: owner brings any sum in runoff; agreement a month longer; a child may hold credits; a department head buys in a slump; a desk keeps its mode when staffing changes hands.
Lived 13. No change in what happens, since another guard does the same work: room while over the cap, one till for two desks, the order left with a runoff. Untested code: B3, B4, the two joins of 1, the six guards of 4.
The brand and the two joins were run on all 12 files; the others on the one to three files that should hold them, with a search of the rest for the hiring freeze and the given economy.
**Not done:** money and tax arithmetic, the study (p1's); full suite, W13. One run of mine (company, lift-out, 150 months) was cut off when I stopped its batch and counts for nothing. For some minutes three of my processes ran, not two.
