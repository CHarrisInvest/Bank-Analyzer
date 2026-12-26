# Review 1 of Stage 35, parts A to D (figures, orders, refusals, who decides, no game moves): FAIL
Copy: `scratchpad/side/review-ad-1` (put back: tracked diff and every new file compared). Base: `scratchpad/base34`. My scripts and outputs: `scratchpad/review-ad-1/`.
No game moves, and the money figures hold to the cent. What fails is the orders: five findings block, each small to mend.

## Rows
| Row | Verdict | How I know |
|---|---|---|
| 0.8 no game moves | PASS | `games.mts`, `launches.mts`, `cross.mts`. 43 games (every line's own bench, the 21 companies, treasury and trust with add-ons), 13 months each, hash every month, two forecasts, two saves: identical, but for home loans made for sale by kind of customer (D1's change, told). 151 launches (all lines and ways but purchases, terms as proposed; add-ons refused alike), renewed, paid, opened, 20 months: identical. 59 saves of an open month with a `kept.service.*` row: each build opens the other's, same hash without the row, same game four months on. Pins, `SAVE_VERSION`, identity untouched |
| 0.4, A2.2 reasons | FAIL | `fuzz.mts`: 3,240 random orders on 72 saves by both builds: same answers, same codes, same state; every refusal has a reason. One reason is false: finding 3 |
| 0.6 reserved acts | PASS | On the game `desks` the same acts are open in Manual, Policy, Delegated; nothing is open once the bank is closed |
| A2.4 kept studies | PASS | `stale.mts`: 38 states of 19 saves read in one order and in the reverse: same break-evens, studies and insurer's outlook. No stale or shared study found |
| B1.1, B1.2 catalog | PASS, but for 3 | `months.mts`: all 125 open ways launched: reviews, months, costs and the month of effect are what the catalog said |
| B2.1 launch | FAIL (4) | `proj.mts`: 42 launches (22 lines) projected 22 months and played with exactly the orders told, on the same path: every month's net income and assets, and the line's own result, equal to the cent |
| Answer 9, bounds | FAIL (4) | `choices.mts`, `ramp.mts`, `studies.mts`: every field of every partner and build proposal at both ends. The rest holds. A hired team's way was tried on five lines; `beyondUsual` is asked on a handover too |
| B2.2, answer 8 | PASS | Reviewed before; later units stand on it (rows seen by no view; mutation 22 caught) |
| B3.1 active, bulk | FAIL (1, 2, 3) | `bulk.mts`: 233 random bulk changes on 4 games. Patch always taken whole; two of one kind told |
| C1.1 add-ons | PASS | Their test catches a wrong bond; closed on a closed bank |
| C2.1 partnerships | PASS | `again.mts`: 44 lines opened, wound down, proposed again: the form's words, `again` and the engine agree on all that wound down (guaranteed lending keeps its loans) |
| D1.1, D1.2 performance | PASS | `fig.mts`: 14 games (one with 52 businesses), 6 cuts, 5 spans, all books, two end months, about 110,000 checks: rows, months and totals are the income statement of the same books; ROE and RAROC recomputed. Processor's charge apart |
| D2.1 health | PASS | The same run: Health = Performance = Active businesses = Partnerships' "earned"; parts add up to the change; both ways of sharing add up to the company |

## Findings
**1. BLOCKING, B3. A term named while taking a business by hand is dropped, and nothing says so.** `packages/sim/src/businesses/desk-terms.ts:207-221`: a term equal to what is *set* is left out of the change, though a rule keeps another *in force*; handing over by hand then keeps the one in force.
Shown (`lean2.mts`) on the browser game `desks`, staffing delegated, three months: the settlement company shows "Premium (set: Usual price)". Choose By hand and Usual price: the plan lists only who decides, it is signed, and the price stays Premium. The same for most new customers (asked 12 after its head had stopped growth for a hold put on by hand: becomes 0) and people kept (asked standard: becomes lean, `lean.mts`). It is the very change a player makes to undo the rule.
Also, to the coordinator's question: No. A new price under a rule that keeps another reads "Discount, in place of Usual price", and Usual price reads "Nothing: it has these terms already", while Premium is and stays in force. The list says so only afterwards.

**2. BLOCKING, B3. "Who decides" is signed, told, and lost in the month staffing is taken by hand.** `packages/sim/src/businesses/service.ts:194` (inherited rule, `takenBack`) turns the order back to By hand and answers ok; for the company desks the lock does it. Neither the list nor `DeskPolicy.tsx` says so; `takes.mode` is null.
Shown (`final2.mts`): game `desks`: staffing By hand, then in the same month every desk to its department head. Told: three desks change. At once adviser and treasury are By hand; the settlement company shows Department head until the month is played, then By hand. This is the natural way to use the owner's answer 5. The rule may stay; the screens must say it (a reason in `takes.mode`).

**3. BLOCKING, A2 (reason), B1 and B3 (screens). A line that can never be had again is told falsely, and its closing does not warn.** `lifecycle.ts:184` and `:180`: once cards, trust, wealth, treasury, home loans, servicing or a sponsor line is closed and over, the catalog and the start page say "The bank already has this business or has proposed it, or was refused it too lately to ask again", under "This must be mended first" (home loans: "may have one mortgage business"). None of it is so, and waiting mends nothing.
The Close form (`terms-words.ts:35`, `guidance.json` `businessClose`) says it cannot be undone and pays nothing, never that the line is gone for good. That is 17 lines; the launch form says it for the eight whose agreement ends, and not for the other nine. Answer 10 asks units to tell these limits as they stand.
Same reason and same end for asset-based and fund lending, correspondent, merchant services and credit insurance when closed after approval and before the setup is paid (`unpaid.mts`): there closing is the only order open, and the form had said the line could be started again.

**4. BLOCKING, B2b. The launch form takes a draft far better than usual at no price.** `launch-fields.json`, `issuing.policy.annual` and `issuing.policy.spread`, left free as "win or lose customers". `cards.mts`: own cards with a partner, 54 months: usual fee $0: −$1,790,832 and 711 customers. Fee of $1,000 a year: −$102,537 and 709 customers. Interest 30 points over prime for 13: −$1,351,710 and 711 customers. `beyondUsual` names neither. The merchant's margin is held for exactly this reason, and the file's own text says nobody claims more than usual where the game asks no price. Hold them at a usual figure, or put it to the owner: the weak answer of customers is the game's rule and stays.

**5. BLOCKING (untested), D1, D2, B3.** Right in the code, held by no unit test (31 deliberate errors, below):
- two businesses of one kind in a bulk change: without `ONE_OF_A_KIND` the second order silently replaces the first (`desk-terms.ts`);
- a business younger than a year is put at a year's pace (`break-even.ts`, `pace`);
- a processor's outage credits come off what clients pay (`performance.ts`, item 96).

**NON-BLOCKING**
6. D2: a guaranteed-lending desk with a partner that never made a loan reads "Reached" at 0 loans (`many.save`, `break-even.ts:150`): doing nothing costs it nothing. "No customers yet" would be truer.
7. Other errors not caught by the unit tests I ran: launch-ahead's unsettled order; the bank's share in the swap desk's break-even; the bulk patch tried as a whole; "last month" of an agreement when the last close is older; two keys of kept studies (no stale one found); the first capital under the least (its browser test was not run). Taking out the unpaid check in `standing.ts` changed nothing seen: perhaps equivalent.

## Deliberate errors: 31 made, 19 caught, 12 not
Caught: eliminations; sign of provision; renewal a month late (catalog); given facts; team costs; five years for "once"; head stops growth; wires' bond; offer's month; insurer's facts and key; programs' key; kept rows in the change list; common costs that changed hands; rivals; percent of growth; cents as dollars; the reading; month stamp. Eleven of the 12 were tried against their own tests and again against their neighbors; the twelfth (launch-ahead renews in the month the approval ends, `<=` made `<`) against its own file alone.
## Tests of the base commit that changed: four, none weakened
`game.spec.ts` (Alt+9 is now Marketing), `earnings-bridge.test.tsx` (helper drops a span), `host.test.ts` (the answer's new shape; refusals now asked for their issue; two tests more), `ui/components.test.tsx` (one more). No name used twice in the new test files.
## Speed (Node, median, shared machine; a bank with 52 businesses at work, month 44)
businesses 365 to 455 ms (kept by the host until a change), catalog 10 to 17, add-ons 5 to 7, partnerships 81 to 90, performance 72 to 107, health 131 to 146, break-evens 170 to 180 (0.9 to 1.0 s at first asking), bulk change of all 20. On the browser games: 45 to 106, 6 to 19, 6 to 14, 0 to 34, 5 to 39, 3 to 66, 0 to 20. By reading, no screen asks the slow ones twice for one state.
## Not run
Browser tests, whole suites, lint, types, examples, screenshots (GitHub or the other reviewer). The projection against the game was compared to the cent on a bank with no county markets; with markets a forecast has no other banks and cannot be equal.
