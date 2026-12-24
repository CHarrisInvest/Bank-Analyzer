# Unit C handoff — reinsurance, recoveries, float (Stage 29, ID 31)

Tree: `/home/user/Bank-Analyzer`, on top of units A and B and correction round 1; nothing committed or staged, nothing re-pinned, save 112 and rule 55 as unit A set them. Design: `s29/design.md` ("Cover and float (C, as built)", state, month order, rows 27 to 37).
Config frozen before any cover was signed or bond bought: `s29/c1-config.sha256`. One sentence of its reasons and the mechanism behind it changed after the first print-out (below, "Changed after a first look"); no figure did.

## Scope done
- **The change to correction round 1.** A payment of capital too small to cure settles, and the close suspends the company (9.28.19's way). `capitalBar` and `settle.ts` no longer judge a `capitalize` by what it leaves; `standingWith` is gone. License and the holding company's standing are asked for as before. Three tests of `insurer-first-months` say the new rule: settled one cent short, the parent's cash spent, the vote used, suspended.
- **C1** Cover signed for a year from three invented reinsurers by label and number: retention, limit, premium, and the property premium it is priced for. A cent under, at and over the retention and the limit.
- **C2** A recovery is an asset (1662) beside a claim that stays whole; collected from the third month as claims are paid; lost once if the reinsurer fails (`events` 5). Gross, ceded and net in the company's view; HI 5.d.(4) net of 7193, HI 7.d net of 8397.
- **C3** The float in the company's own bonds: coupons from what it held, at rates fixed when bought; marks in OCI; a loss on an early sale in income once; sold before a claim goes unpaid. No transfer price anywhere (`f.ftp` must be 0).
- **C4** No cover, cover in its last month, the month after it, cover in suspension and runoff. No mode signs or renews.
- **E [C]** Views, `engine.insurerCover`, preview, `--insurer-example` (`cover`), modes for the float, pairs, altered saves, packets, no failure in a projection or a given economy.
- Statutory capital reads bonds, recoverables, net reserves and net premium for real. Group: bonds weighed by class, marks out of common equity as the bank's are, HC-B, margin, cash flow, valuation.

## Interfaces for D
| Where | What |
|---|---|
| `insurer-catastrophe.ts` `stormsOf(parts, s, d, month, draws)` | The seam: returns `[ultimate, first estimate]` in cents for each storm; now none. All after it is built: claims (`Accident.storm`), cover, recoveries, forced sales, reserves, formula, saves (`Work.storms`). Give it the draw of `disasters` 0, and what you need in `Work` so that a save can be worked again: today a close is believed on the size of its storms, as on `luck`. An expected loss in a projection has no way in yet: `draws` is false there |
| `insurer-cover.ts` `perilsOf(config, regional, counties, property)` | Every storm that can cost the company something, `{hazard, county, rate, least, most, shape}`, by the shipped law. Draw from it and take the hundred-year loss from it, or the price of cover and the storms part ways. If you add the footprint over neighbors, add it here: the price follows |
| `insurer.json` `catastrophe` | `values` 140 and `insured` 0.6: M4's one place, set by C because the price needs it. Add season, tail or footprint blocks beside them |
| `insurer-capital.ts` `risksOf` | `catastrophe: 0` is yours: a year's loss in a hundred, net. `keeps(cover, loss)` gives what is kept of one storm; `close.work.cession.cover` is the cover in force |
| `bears`, `forsaken`, `ceded`, `openPart` | A storm's cession. Never cut `Work.incurred`: it is gross |
| `working(w)` | Now also true while reinsurers owe or are owed. A takeover or an exit waits for that |
| `bin/insurer-market.ts` `reinsured()` | The example of C. Put a drawn storm there once there is one: now one storm is followed by itself |
| Tests | `vi.mock('../src/businesses/insurer-catastrophe', …)` puts storms into whole months; keep the export's name or change the two test files with it |

## Decisions, with the other course
Rows 27 to 37 of `design.md` (9.29.10 changed, 9.29.27 to 36). To look at first:
- 9.29.27 the premium is signed with the property premium it is priced for, and rises in proportion over it.
- 9.29.28 cover is per storm, with no yearly limit and no reinstatement premium.
- 9.29.32 only the float is invested, cash earns nothing: an insurer's own surplus of $5M or more lies idle, as every subsidiary's cash does.
- 9.29.33 bonds are at cost for the state and at market, through OCI, for the group.

## Changed after a first look
The first print-out of a two-year game showed a cover signed by a two-month-old company at $100,000 a year costing $280,000 a year in its last months, because it was priced for the $1,000,000 minimum and rose with every policy. The basis is now half way between what is in force and the most the company may cover. No figure was tuned; the config's reason was reworded with it.

## Assumptions
- Nothing was fetched. Loads, least rates, odds of failure, months of delay, buildings behind a premium and the insured share are judgments with reasons in `insurer.json`.
- A state carries investment-grade bonds at cost, from general knowledge: for the owner's source check with O1.
- Coupons are paid monthly and bonds bought at par, as the bank's are. Treasury interest is taxed by the state as the bank's is.

## Hand calculations, outside the engine (`s29/c1/hand.py`, exact fractions)
- $1,000,000 of property premium in a county with two hurricanes a year at 0.1% each: 0.09033 a year over 0.25%; between $200,000 and $1,200,000 they cost $26,651.13 a year by 400,000 slices, $26,868.98 with hail; asked $40,303.46, $47,020.71 and $53,737.95.
- A premium of $100,000.01 over twelve months and four quarters, with what is paid ahead after each.
- A storm that comes to $3,000,000, booked at $3,300,000, over $2,000,000: borne 1,105,000 / −40,500 ×2 / −6,000 ×4, collected $160,000 in the fourth month and $1,000,000 in all, each of fourteen months. One of $10,000,000 at the limit. One whose reinsurer fails owing $2,093,333.33.
- $100,000 of the Treasury at 4% with 23 months to run is worth $96,387.39 at 6% and $103,757.72 at 2%; $50,000 of companies' at 5.1% with 11 months $49,115.06 and $50,902.62. $60,000 needed: $49,110.25 from the first and $11,085.96 of par of the second.

## Tests and exits (on the final code but where said)
| Check | Result |
|---|---|
| New tests | sim `insurer-cover` 36, `insurer-float` 25; config `insurer-cover` 4. Longest 4.1 s alone (`c1/dur.json`) |
| Every insurer test, sim and config (`c1/ins.log`) | exit 0, 215 passed; the config file of 4 was written after it and passes with the other config tests (15) |
| Neighbours (`c1/n1.log`, `n2.log`): entity-books, holding-capital, capital, capital-management, corporate, organization, valuation, instruments, distributions, agency*, business-*, reporting, securities, capital-markets-books and -together, syndication-reconciliation, tax-geography, save, all config | 608 passed, 1 failed: the golden hash of `save.test.ts`. Rate risk was not touched and not run |
| Golden hashes of Stage 28 without the eleven accounts (`c1/hash.log`) | all four return |
| Typecheck of every package; eslint on every changed file | 0; 0 |
| `--insurer-example` twice | the same |
| Mutations (`c1/mutate.py`, `c1/mut.log` and reruns) | 59 broken lines, 57 killed. Four lived at first and got a test. Two still live: in a save's replay, comparing the month's bonds and comparing the month's cash. What the tests alter there is caught first by the group's stored capital and by the stored cash flows. Kept, since they hold the replay to the engine |
| Random play (`c1/play.mts`, `play2.mts`, logs 2 to 5 and 11 to 16) in a scratch copy with invented storms in the seam and, in most runs, reinsurers that nearly always fail | 660 bank-months in ten runs, 210 of them on the final code; every invariant, a save and reload monthly, copies with two random orders, packets, statements. Some 450 company-months with policies, 360 with bonds, 390 with cover, 72 with storms, 25 failures, 10 early sales |
| Not run, by order | the full Vitest and the 39 examples |

**One fault found by play, corrected** (seed 12, repeated whole): a save was refused when the group's agency was appointed in its own first month and the company held bonds, since the replay skipped that month's cash. Tested.

**Examples expected to change: none by unit C.** Against `cli-base29` the five that unit A changed (abl, brokerage, correspondent, ndfi, warehouse) should still gain only empty rows of the new accounts; the other 34 stay byte for byte. In the full Vitest only the golden hashes of `save.test.ts` and `economy-game.test.ts` should fail. `--insurer-example` gains `cover`; it is none of the 39.

## Size and time
- Save after twenty years with cover renewed each year and bonds held: 1.94 MB, 29 KB of it cover and bonds, 84 to 113 bytes a month (`c1/size.log`). At most 72 bonds; 28 seen.
- A month with no insurer, three runs turn about with `base29` on a shared machine: 18.2, 17.9, 15.0 ms against 17.6, 19.2, 14.7: no difference to be seen. With policies 23 to 28 ms, with cover and bonds too 21 to 26. Not a W13 measurement.

## Limits
- Until unit D draws storms, cover only costs money and nothing is ever recovered in a game. Read no conclusion from the figures yet.
- A save cannot prove what a past cover's storms were expected to cost, so an earlier premium is checked against the least rate, the limit and its basis only; a cover signed and not yet played is priced again in full on load. Yields of past closes are checked as far back as the save keeps the economy.
- The price reads no footprint over neighboring counties and no two storms at once; the load carries both.
- One term and one split for all of a month's purchases; no bond can be picked, and none sold by hand but by lowering the share.
- One instruction an order, as units A and B set it: terms and cover cannot be signed in the same month.
- The price rule and the ratios stay gross of cover; `grossAndNet` stands beside them.

## Files of units A and B edited, and why
- `insurer.ts`: orders, the lock's cover, the month-end trades, `failed`; the smaller bar of correction round 1; a check that the tax on marks carried into the next month is the last return's.
- `insurer-policies.ts`: cover and storms in the clearing, coupons, bonds due, cover, recoveries and forced sales in the booking, premium net of cover in `quoteOf`, `working`, `asReported` (hides what a storm will come to).
- `insurer-book.ts`: `Accident.storm` and `.cover`, `bears`; `claimsOf` takes storms; a claim stays while a recovery on it is due.
- `insurer-capital.ts`: `risksOf`, `surplusOf` at cost, `heldForPolicyholders` less bonds, `insurerBonds`. `insurer-validation.ts`: the replay.
- `insurer.json`, `config/src/insurer.ts`: three blocks and two orders added, no figure of A or B touched. `insurer-first-months.test.ts` as above; no other test of A or B changed.
- `bin/insurer-market.ts`, `bin/run.ts`: the example.
Shared: `corporate/{capital,books,reporting,valuation}.ts`, `profit.ts` (check), `selectors.ts` (view, guidance), `catalog.ts`, `lifecycle.ts` (a cover signed with a runoff stands), `settle.ts` (one condition), `loop.ts` (`insurerCover`), `save.ts`, `month/{business,parts}.ts`.

## Undone, and for the owner
- Undone in section C and the [C] parts of E: nothing. README's line for the example, STATUS, log and OWNER_DECISIONS are the coordinator's, from `design.md`.
- For the owner: 9.29.28 (no yearly limit on cover) and 9.29.32 (an insurer's own surplus earns nothing) make the line kinder and harsher than life in turn; the insured share of 60% is also Stage 33's; bonds at cost for the state joins the source check of O1.
