# Unit D handoff — storms, takeover, standing, exits, study (Stage 29, ID 31)

Tree: `/home/user/Bank-Analyzer`, on top of units A to C; nothing committed or staged, nothing re-pinned, save 112 and rule 55 as before. Design: `s29/design.md` ("Storms, takeover and study (D, as built)", state, month order, draws, map, rows 38 to 54, the last four the landed round's; rows 13 and 33 say what replaced them).
Config frozen before any storm was drawn, exit played or study run: `s29/d1-config.sha256` (its last line is after the wording of the landing). Not one figure moved since. Disclosed: the states' shipped hazard figures (an input) were read first, to choose the study's three storm points; and before the bands were written I had made a rough sum in my head that put the base case near $12 million of premium.

## Scope done
| Row | What | Test |
|---|---|---|
| D1 | Storms drawn on `disasters` 0 for the home state, by season, county and neighbors, from the shipped odds and tails. Each county keeps its own; a share of its storms strike the neighbors too. `eventsOf` apart from `lossOf`. None drawn in a forecast or a given economy: the season's average, net of cover | `insurer-storms`, `insurer-catastrophe` |
| D2 | The formula's hundred-year storm is real now, net of cover; room, levels and the group's deduction follow. Intake stops, the parent adds money or not, runoff or the state follows. The bank is the same to the cent | `insurer-catastrophe`, `insurer-stress` |
| Takeover (owner) | Under 70% of the authorized control level at a close: no intake, order, money in or money home, ever; ends when it cannot pay or has nothing left to do | `insurer-stress`, `insurer-authority` |
| Standing (owner) | Without the standing the parent may add what brings the insurer to its legal minimum, and not a cent more, also in runoff, never after a takeover; no other subsidiary may | `insurer-stress` |
| D3 | Bank, insurer, parent, eliminations and group in a storm season, by month, quarter, year to date and trailing; return on the required minimum; no loss used by another return | `insurer-catastrophe`, `insurer-beside` |
| D4 | The bank's incidents, loans, allowance, premises, tax and capital are those of the same game with no storm at all | `insurer-catastrophe` |
| E4 | Valuation of a sale and a conversion, a sale proposed and nobody buying, the end to the last claim, money home only after it. Nobody waits for ever | `insurer-study`, `insurer-authority`, `insurer-stress` |
| E5 | The study below | `insurer-study`, `--insurer-example` |
| E7 | A company that falls inside the horizon, worker parity, no mutation | `insurer-stress`, `insurer-catastrophe` |
| 9.29.32 | Decided before the study was run: the player may put a share of the surplus over the minimum in the same bonds (`invest.own`); the minimum stays in cash | `insurer-stress` |
| rB 5 | As many customers wait when the price moves | `insurer-stress` |

## The study
486 cases: groups of $1, $3 and $10 billion, three prices, half, usual and twice the customers, three storm climates, one to three teams, ordinary and adverse. Two sums, the engine's own month and `bin/insurer-study.ts` by hand, agree within a dollar in all 486 on three bases (1,458). The month runner's own sales, with no luck, come within 0.2% of the study's policy.
**What the accounts charge.** `allocate` gives the bank's common costs to rows of the bank alone, and to catalog 27's dealer (9.17.9); 9.28.39 leaves every other subsidiary out. So an insurer is charged none, by either method. The other two bases are what it would carry if its people and work weighed the pools as that dealer's do: $116,690 a month by revenue, $116,666 by risk weight, on the example's small bank.
Base case: two teams, standard rates, usual customers and storms, cover over a tenth of property premium up to the storm of a hundred years.

| | Own costs (what the accounts charge) | With shared costs, by revenue | By risk weight |
|---|---|---|---|
| A policy leaves a year | $363 | $363 | $363 |
| Costs a year | $1.99M | $3.39M | $3.39M |
| Breaks even at | 5,500 policies, $11.0M of premium | 9,250, $18.5M | 9,250, $18.5M |
| Year at 10,000 policies | $1.71M, 19% after tax on its capital | $0.31M, 3% | $0.31M, 3% |
| Put in by its owner; lost on the way | $9.8M; $3.3M | $12.5M; $5.9M | $12.5M; $5.9M |
| Earned back in | 47 months | not in ten years | not in ten years |
| Cases that break even, of 486 | 297 (180 of 243 ordinary, 117 adverse) | 162 (99, 63) | 162 (99, 63) |
| Cases earned back | 204 (141, 63) | 96 (75, 21) | 96 (75, 21) |
| Premium against $8 to $25M: below, within, above, none | 27, 261, 9, 189 | 0, 144, 18, 324 | the same |
| Months against 24 to 84: below, within, above, none | 6, 171, 27, 282 | 0, 69, 27, 390 | the same |

Corners on own costs: one team breaks even at $9.8M, just under its full $10M, and never earns its start back. 10% cheaper does not break even with two teams ($192 left of a policy); 10% dearer at $8.25M, back in 40 months. Half the customers: 66 months; twice: 39. Quiet storms $10.3M, 41 months; exposed $13.9M, 72. Adverse $16.9M, not earned back. No cover $10.9M, 45 months. Worst of all: never; best of all $8.8M, 23 months.
**Every crossing.** With a fixed team each case has one or none (297; 162; 162). Hiring as the size grows gives 486 on own costs and 297 on the others: in 54 cases, the base among them, a second team undoes a profit (from 4,900 policies, lost at 5,050, found again at 5,500).
**Each miss** (own costs, of the 162 cases a group size has; the three sizes are alike, since a spare $20M is enough for any):
- No break-even, 63: 45 of the 54 cheap ones (a tenth off the price for the same claims leaves $192 a policy); 15 at standard rates, one team in the adverse market or under exposed storms, since 5,000 policies cannot carry three officers there, and two teams under both; 3 dear ones, one team under both.
- Breaks even but not earned back in ten years, 31: a year that just covers its costs cannot make up a start of $3 to 5M.
- Below $8M, 9: dear policies in quiet or usual storms with one or two teams, which need only 3,500 or so. Above $25M, 3: three teams, exposed storms, adverse.
- Under 24 months, 2: dear, twice the customers, three teams. Over 84 months, 9: thin margins that end above.
- With shared costs one team never breaks even, nor any cheap company; the rest is the same list moved up by $1.4M a year.
**Smallest and usual group.** To form one: $55.0M of equity ($51.0M with a partner), the board's tenth of equity on the first payment of $5.5M. To carry the base case out of spare cash and spare regulatory capital: a group of about $0.5 billion with 12% of capital ($400M is too small, $500M enough). The guidance says both, from the config and the rates of the day.

## Decisions, with the other course
Rows 38 to 50 of `design.md` (9.29.37 to 49). To look at first: 9.29.38 (the 70% is of the authorized level alone), 9.29.39 (what is left after a takeover is written off, not kept on the group's books), 9.29.40 (the hand-over is neither taxed nor deducted), 9.29.42 (neighbors are struck at the same rank of their own tails, not at half the damage as drafted) and 9.29.43 (one worst storm, not a year's sum).
**A consequence to know.** A company that cannot pay a bill has less than nothing, so it is its state's at that very close. Units A and B let it wait for its parent; two of their tests said so and were rewritten (below). Money must come before the close.

## Assumptions
- Nothing was fetched. Reach, the first estimate's error, the 70%, the study's points and bands are judgments with their reasons in `insurer.json`; the 70% is from memory, for the owner's source check with O1.
- Only damaging events count (over a quarter of a percent of a county's buildings), as in the price of cover; smaller ones are in the usual claims.
- The state's guaranty fund pays what a wound-up company leaves; no other insurer or bank is charged for it.

## Hand calculations, outside the engine
- **One storm year** (`d1/own.py`, Python, from sales, luck, storms drawn and the player's orders): 35 months with storms of $1.71M, $4.57M and $0.85M, cover renewed each year, the float and half the surplus in bonds. 945 checks of premium, claims, estimates, cover, recoveries, bonds, cash, tax, surplus and the state's formula: **largest difference 0 cents**.
- **The tail** (`d1/tail.py`, Panjer's recursion): two counties, two storms in five years each. Apart: a calm year 44.9%, a year in a hundred 15.8% of one county's buildings. Nine tenths of storms shared: 64.4% and 18.0%, on the same average of 1.46%. The engine's draws meet the case of the test (57.1%, 17.3%) within 1 point and 8%.
- The storm of a hundred years by its formula, takeover floor and required level by hand from a close, the average of the tail, one policy ($344 of $2,000), the hand-over of a made-up balance sheet.
- The states: expected storm cost with and without the reach is equal in all 59; the storm of a hundred years is higher with it in all but one (American Samoa, where fewer and capped events lower it).

## Interface for Stage 33
- `insurer-storms.ts` `eventsOf(strikes, rng)` returns `Event[]`, `{hazard, damage: [county, share of the value of its buildings][]}`; `strikesOf(config, regional, counties, near, month)` for every county gives the nation's. Draw on `disasters` 0 once a month, and pass the events to `stormsOf` in place of its own draw. Today it draws for the home state's counties only: with the nation's drawn instead, a game's storms will differ.
- `lossOf(config, event, property)` is what insurers pay. The insured share is `insurer.json` `catastrophe.insured`, the one figure (M4); what owners bear is the rest. `reach` is the footprint.
- Nothing else reads an event yet: the bank's incidents (7.6.5), collateral, premises, deposits, the agency's own book. No loss is in two places today; whatever Stage 33 adds must leave insured property claims to this line.
- `events` 7 is taken (a storm's first estimate).

## Tests and exits
**Unit B's round 2 is landed** on this tree, as ordered: way back in `s29/d1-before-landing/`; `f2/land.py … --takeover` (no conflict); the three test patches; one sentence of `insurer.json`'s reasons (no figure). Everything in this table was run after it but where it says "before".

| Check | Result |
|---|---|
| Every insurer test and every config test (`d1/ins.log`) | exit 0, 449 passed; longest 8.0 s with another process running. One test was added to `insurer-capital` afterwards and passes |
| Neighbours: entity-books, business-authority, -profit, holding-capital, capital-markets-authority, -books, investment-bank-authority, agency, organization, tax-geography, distributions, valuation, reporting, save (`d1/near.log`) | 261 passed, 1 failed: the golden hash of `save.test.ts`, as expected |
| Four golden hashes of Stage 28 without the eleven accounts | all four return |
| Typecheck of every package; eslint on config and sim | 0; 0 |
| `--insurer-example` twice | exit 0, the same bytes. The study's figures are what they were before the landing |
| Save after twenty years with cover, bonds and storms | 2.01 MB, 1.1 s to load; packet 341 KB |
| An idle month against `base29`, turn about, twice | 14.4 and 14.4 ms against 15.2 and 14.1: no difference to be seen. Not W13 |
| Pairs (`d1/pairs2.log`), before the landing, on a copy with the round merged in | 262 accepted in twelve states (at work, poor, without standing, winding down, taken over, under its state, ended, closed), 0 bad. **After the landing the pairs from lift-out starts were stopped** when the owner's word on long runs came: only the short tries below ran on the landed tree |
| Random play, before (`d1/play1.log`, `play2.log`) | 13 runs of 45 months with storms, one stopped at month 28 by unit B's lift-out fault, which the round repairs; the same start passes since |
| Altered fields | 700 each in two states before, 120 each after: `finding` in months closed to policies (known), and the storm share a company's very first close opened with, which decides nothing there |
| Broken lines | 49 of unit D. Eleven lived at first: five got a test, two were redundant and removed. **Four still live and are in `errors.json`**: "estate unproved", "estate amount unproved" (the ledger tie of the same month catches what the tests alter), "ceiling shown" (it is nothing anyway once the cash is gone) and "average beside a storm" (the replay catches it first) |
| Tax assets as surplus (the coordinator's finding) | It matters: an asset stands unreserved on the bonds' marks. New test at the cent in `insurer-capital.test.ts`, with marks both ways and a loss carried forward; both lines broken, both caught |

**Probes for GitHub**: `s29/probes/`, 42 lines in `play.txt`: order pairs by build, lift-out and partner in 12 parts (first three months, at work, suspended, without standing, under the minimum, winding down, taken over, under its state, ended, closed); 14 random runs of 60 months with storms, an agency, an investment bank, a municipal company and a broker-dealer beside it, and my own checks each month; altered fields in 12 parts; four storm histories against `own.py` (needs `python3`). `errors.json`: 72 lines of units C and D and the round, each with its test files.
Each script ran once here for about a minute on the landed tree, no BAD line: 43 pairs, 12 months of play, 240 fields, 35 months to the cent.
**Examples expected to change: none** of the 39 by this unit. `--insurer-example` gains `storms`. In the full suite only the two golden files should fail.

## Files of other units edited, and why
- `insurer.ts`: takeover, hand-over, support, `invest.own`, orders refused after a takeover. `insurer-policies.ts`: storms, averages, the hundred-year share, customers who wait, `estateOf`. `insurer-capital.ts`: the storm in the formula, the floor, `cureOf`. `insurer-cover.ts`: perils moved to `insurer-storms.ts`, price at standard rates and by neighbors. `insurer-float.ts`, `insurer-book.ts`, `insurer-validation.ts`: one term or check each.
- Shared: `settle.ts`, `powers.ts`, `corporate/organization.ts` (the standing), `lifecycle.ts`, `books.ts`, `bank/tax.ts` (one optional argument, nothing by default), `entity-validation.ts`, `profit.ts` (check), `selectors.ts` (view, guidance), `save.ts` (last close's storms proved), `loop.ts`, `month/{business,parts}.ts`, `bin/run.ts`.
- Tests of A and B: `insurer-authority` ("owes what it cannot pay…") and `insurer-policies` ("pays claims before people…") said a company with unpaid bills waits for its parent. By the owner's decision its state has it. The first is three tests now, the second keeps its claims and adds the new end. The round's three patches changed four expectations more, by your order. No other test changed.

## Limits
- One worst storm in the formula; the reinsurer's price now reads the footprint, but not two storms in a year.
- In a month that draws none, gross claims are shown net of what cover is expected to bear.
- A save proves the last close's storm figures and only bounds earlier storms by all there was to lose, as every seeded draw (STATUS 34).
- After a takeover a refund of income tax that comes later stays in the empty company. The hand-over makes HI 7.d negative that month.
- The study follows Build. Lift-out differs by its setup and customers, Partner by its own costs; neither has a table.
- The study's capital counts three times surplus, the house mark, though a player may now pass it by hand.
- Nothing of this was timed for W13 on an idle machine.

## For the owner
- The takeover and the support without standing are built as approved. New in words: the 70% is taken of the formula's level, not of the $5M; after a takeover nothing comes back, and what is left over is written off.
- 9.29.32 is settled as a choice of the player's, off until made.
- An insurer pays its way from about $11 million of premium on its own costs. If the bank's common costs were shared with it, as they are with catalog 27's dealer, it would need $18.5 million and would not earn its start back in ten years (9.28.39, which Stage 34 reads again).
- From unit C, for the reviewer: the property premium a cover is priced on was changed after a first print-out. No figure moved.
