# Recheck 1 of parts A to D after correction round 1: PASS
Copy: `scratchpad/side/ad2-1`; its tree is abe31b3b again after my deliberate errors. Scripts and outputs: `scratchpad/review-ad-1/r2/`.

| Finding | Now | My own way |
|---|---|---|
| 1 term named while taking a business by hand | GONE | `lean2.mts`: By hand with Usual price gives Usual price, over Premium in force, in every game and mode. New `bulk.mts`: 412 random changes on 10 banks, 1,556 changes told, 62 "set already, does not run so": each is what then stands, set and in force; what is asked is set or refused with a reason; nothing moves untold; 113 months played, no price or mode differs from what was told. A price a rule keeps back is now said before signing |
| 2 who decides, in the month staffing is taken by hand | GONE | `final2.mts`: no patch is drawn up; every desk, a company's too, gives the reason and "from next month". The page's editor asks the same `takes.mode` |
| 3 lines closed for good | GONE | `unpaid.mts`: "The bank has closed this business for good, and can never start it again", for treasury and for the five kinds closed before they were paid for. On the bank with 52 businesses `standing.again` is false for exactly the 16 such lines it has and the 14 services; that the Close form ends with it, and the start page with the engine's cause, I read in the code (`closingTexts`, `Closed`) and did not render |
| 4 own cards better than usual | GONE | `cards.mts`: the $1,000 fee, a $95 fee and 30 points of interest are each named by `beyondUsual`; the fee is a fact of the form |
| 5 three rules without a test | GONE | My three errors again: each caught |
| 6 "Reached" at no loan | GONE | Same bank: guaranteed lending reads "No customers now" |
| 7 other errors not caught | GONE but one | Of the seven made again six are caught (unsettled order, swap share, patch as a whole, older last month, two keys of studies). Renewing in the month the approval ends (`launch-ahead.ts`, `renewable`, `<=` made `<`) still is not. The first capital's check was rewritten into `firstCapital`; I did not break it again |

## No game moves, no order changes
- `games.mts`: 43 games, 13 months, forecasts and saves equal to the base commit's (home loans for sale by kind of customer apart, as before). `launches.mts`: 151 of 151 equal, every month.
- `fuzz.mts`: 3,240 orders on 72 saves: same answers, codes and states as the base commit; none refused without a reason. This covers `lifecycle.ts` with `heldBy` and the renamed stops.
- `proj.mts`: 8 launches of 4 lines projected and played: equal to the cent.
- Read whole: `line-history.ts`, `restart.ts`, `findings.ts`, `service-lane.ts`, `LeaveDraft.tsx`, and the changes to `lifecycle.ts`, `desk-terms.ts`, `treasury.ts`, `proposed-terms.ts`, `launch-fields.*`, the seven families' stops. The month's own code does the same sums in the same order (`laneCapacity`, `weightOf`, `findingsOf`).
- Speed as before (52 businesses: view 361 ms, catalog 11, add-ons 4, partnerships 78, break-evens 190).

## New, all NON-BLOCKING
1. B2b, `service-lane.ts`, last line: `Math.ceil(ready / first)` proposes a person too many where the desk's customers are a whole number of hundreds (100 customers: 4, 200: 7, 300: 10), since a third of 100 is rounded down. And with the right 3 people the form says "In the first month that is too few" (`laneText`), which is untrue: the month serves exactly 100. One salary and $5,000. Shown by `lane.mts`. Reckon on the whole team, or allow for a last digit.
2. The same: a desk of over 16,650 customers is proposed over 500 people (16,700: 502), past the field's own bound. No game I have comes near.
3. B2b: treasury, home loans, servicing, guaranteed lending and sponsor lines tell only at their closing, not at the launch, that the bank may have them once. Before closing is where it counts.

## Not run
Browser tests, `LeaveDraft` in a browser, restarts of my own (`restart.ts` was read, not played against causes), whole suites, lint, types.
