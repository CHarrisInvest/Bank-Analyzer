# Stage 34, unit U4: orders, restarts and exits of the group's companies. Handoff

Branch `claude/phase-9-stage-34-orders`, measured from 3f4ddab. All of the brief's seven points are built. Nothing of the stage's other units was touched, no figure of config, no pinned result, no version.

## What was built
| Brief | Inventory, item | What now holds | Where | Test |
|---|---|---|---|---|
| 1 | 22; 64, 76 | **One judge for every line.** As an order for a company's money is signed, the coming month is played on a copy by the same steps that will settle it (consensus, nothing drawn): its bills, tax and locks come off first, and the batch draws on one purse in the order it settles in. If the batch would not settle whole, it is refused then. The bank's own purse is read at the last close, since nobody knows what customers will pay in or draw | `settles` in `game/loop.ts`; `Purse`, `bankFree` in `settle.ts` | `orders-one-purse`, `orders-bank-purse` |
| 1 | — | Whatever is signed after it (who decides, a runoff, terms, a dividend) is refused if it would undo it, whichever comes second | `settlesWith`, same | same |
| 1 | — | An advance costs the rate of the day it was signed. It used the rate the month moved to, so that one signed at its limit could fail | `quote` in `settleEntities` | same |
| 1 | 23; 71 | Something new signed for a desk its lock is bound to stop is refused as it is signed: community development, underwriting, swaps and securitization. The room shown under the 15% is right in the month after an advance. The four rules without a test have one | `businesses/intake.ts`, `community-view.ts` | `community-orders` |
| 2 | 21; 37, first part | A trust mandate renewed after its first date is refused by the arranger, as for swaps, and the game goes on. A renewal in a save is by the same trustee, to a later date | `validation.ts`, `badRenewal` in `securitization.ts` | `trust-renewal` |
| 3 | 24; 63, 84 | **One rule for who decides**, eight lines and the shared service desks. Taken back by hand, a desk keeps what was in force at its last close: people, price, pace, hold, fee, bonds it had stopped buying, review, posture. An order naming a policy, signed in the month staffing is taken by hand, is the hand's, whichever was first. Taken and given back in one month leaves nothing behind | `businesses/who-decides.ts`, `handedTo` in each line | `desk-policy-by-hand` |
| 4 | 26; 48, 59 | Every company pays tax only from its cash, federal first; the rest waits and is paid as cash comes. Saves check it | `stage` in `settle.ts`, `entity-validation.ts` | `subsidiary-tax-cash`, all 21 lines |
| 5 | 27; 69 | Any suspended company that owes a bill or late tax takes its owner's money and can start again. The cause for securitization: only dealers, underwriters and swaps were let through | `runoffFunding` | `office-cured` |
| 5 | 28; 86 | A restart asks for no opening already paid, on every line, for the board's risk and for cash | `openingPaid` in `companies.ts` | `office-cured`, 21 lines |
| 5 | — | A restart is judged by the very rule the lock will ask, so none is taken and stopped the same month | `wouldStop` in `intake.ts` | same |
| 6 | 97 | By a rule, a processor, a title company or a company on the shared service desks lets go only as many as its own cash covers beside the month's bills | `data-services-book.ts`, `payable` in `title-company.ts`, `plan` in `service.ts` | `layoffs-and-cash` |
| 7 | 36, 41; 31 | What is left goes home to the last cent on all 21 lines: never set up, closed in its first month before anybody was hired, or after work | `homeward`, `woundDown` in `companies.ts` | `exits-all-lines` |
| 7 | 37; 49, 92 | The rule is kept. The ceiling is nothing while the bank is short, the parent in default or restricted or the board against, and the view says which and what waits: `distributionBar`, `waiting` | `homeBar`, `parentBars` in `settle.ts`, `selectors.ts` | same |
| 7 | 40; 72, 85 | The rules are kept. The view of a stopped company says what it lacks, the most the board allows at once, what a month costs, and that only the player closes it: `support`. The corporation's guidance says so at the launch | `supportFor`, `mostAtOnce` | same |
| 7 | 38; 42 | Kept; a test of the months from the takeover to the hand-over | — | `insurer-stress` (one added) |

## Defaults, each with its other course
1. An order may still fail at settlement for news of the month: a loss, a run, a storm, a bank's cash drained by customers. *Other:* reserve the money as it is signed; that would be a new rule.
2. A month played on a copy is the judge, and not a list of rules line by line. The lines' own rules stay, as they give the ceilings. *Other:* a formula for each line's bills.
3. Lines without a closer reckoning keep last month's costs out of the ceiling they show.
4. A department head's pause on leading credits, and its stop on growth or on buying bonds, stay when staffing is taken by hand: "what is in force" is read whole. *Other:* they end with the department head.
5. The rule for buying parts of loans is advice and stays the player's own figures.
6. A company with no cash at all keeps its people, by a rule. Three months of their pay cost what their severance does; after that keeping them is the dearer. The player may let them go by hand. *Other:* let them go once it is stopped anyway.
7. A layoff its cash has held up is not carried over to the hand.
8. A renewal still locks with the month on syndications, underwriting, swaps and trusts: a restart waits for it, as an inherited test asks.
9. A trial of books that cannot be played forward (only made by hand) refuses nothing: the month itself judges.

## Shared files
`game/loop.ts` (submitDecisions, `along`, the runner's `drive`), `game/month/{business,decide,parts}.ts`, `businesses/{settle,lifecycle,selectors,books,entity-validation,validation}.ts`, `companies.ts`, `intake.ts` and `who-decides.ts` (new), `community-view.ts`. For U5: `entity-validation.ts` and `selectors.ts` (`subsidiary`). For U6: none of `profit.ts`.

## Inherited tests changed
All hold one of two rules now overturned; each has a dated note.
- *Accepted as signed and refused at settlement* (64, 76): `community-owner`, `community-routes`, `entity-books` (two), `capital-markets-exit` (two), `capital-markets-books`, `capital-markets-guards`, `data-services-game`, `data-services-group`, `insurer-float`, `title-company-authority`.
- *The hand drops a review* (84): `title-company-orders` (two).
- *Only some lines send money home* (31): `capital-markets-exit` (one).

## Results
- **Pinned games.** The two tests of `save.test.ts` and `economy-game.test.ts` fail on your base already (its results are not set again). Every hash they ask for, 40 in all at 24 and 120 months, is the same here as on the base. `pnpm sim:run --months 36` on the supplied data ends on b86d08c33e61a167 on both. So no new hash is to be set for this unit.
- **New tests**: 9 files, 162 tests, all pass; one test added to `insurer-stress`. Types (sim and web) and eslint are clean.
- **Older tests**: 108 files of the companies, desks, group, supervision and policies were run. The failures left are the base's own, each compared with the base and the same to the figure: `abl` (21 of 24: its example is no longer funded at its opening, so that file proves nothing at present), `agency`, `business-service`, `community-readers`, `customer-derivatives`, `data-services-study`, `dealer-corrections`, `sba`, `securitization`, `syndication-conditions`, `syndication-lifecycle`, `trust`, `warehouse`, `wealth-corrections`.
- **One figure of an older test moves by this unit**: `equipment`, Batch A, the agency's unpaid bills after 82 months of runoff, $257,190.14 against $250,508.39 on the base (the test still asks for $251,778.94, from before). Cause: item 97. The agency has no cash, so its policy keeps an idle person for the months before the runoff in place of leaving their severance unpaid. Please set it again with the rest.
- Files that ran out of the 20 seconds only while this machine was loaded, and passed or kept the base's pace alone: `community-guards`, `community-owner`, `data-services-late`, `data-services-orders`, `insurer-stress`, `insurer-support`, `title-company-ends` (65 s against 61 s).
- **Deliberate errors**: 60 in `probes/errors.json`, each caught on 9a4cf44. Three first drafts survived and were dropped, since a second lock catches the same: a restart the lock would stop, a set-up beyond a corporation's cash, late tax with cash in hand in a save.
- **Play**: `probes/play.txt`, 45 lines. Here: all 21 lines with `companies.mts`, 1,130 or 1,469 pairs of orders each, 0 bad (13 on 9a4cf44, the other eight on an earlier state of the code); `group.mts` seeds 1 to 5 and 12, five companies on one purse for 30 or 36 months, 0 bad. In those six games every order that was signed settled.
- **Speed**, supplied data, 36 months, three runs each turn about, ms (base, then this):

| | Base | This |
|---|---|---|
| Quarter-end month, slowest | 766, 775, 793 | 776, 714, 847 |
| Mean month | 608, 624, 651 | 643, 629, 683 |
| Forecast of 24 months | 166, 185, 181 | 170, 162, 193 |
| Preview | 169, 178, 190 | 173, 171, 183 |
| Save, MB | 25.5 | 25.5 |

  Signing an order for a company's money, or anything beside one, now plays one month of a forecast. Nothing else does.

## For the records
- STATUS: close 31, 37 (first part), 42, 48, 49, 59 (first half), 63, 64, 69, 71, 72, 76, 84, 85, 86, 92, 97. Item 37's seven guards are U5's.
- Log: the table above, the defaults, and the rate of an advance.
- README: `bin/company-lines.ts`, a bench of every company line. No command changed.
- **The save version must rise with the stage.** No field was added, but a save of an earlier build whose staffing was taken by hand may hold terms the new check refuses.
- Stage 35: `distributionBar`, `waiting` and `support` on a company's view wait for a screen.

## Open points
- The bank's service desks: what a rule holds back for a month (swept balances, credit against securities, a card tier, bids) still ends when staffing is taken by hand. Item 84 does not name them.
- Not reached: a company that cannot be cured because it is too large was tested by its figures, not by years of play.

## Added after the handoff: a swap dealer fails once (Stage 33, M11 and M12)
Asked by the coordinator from Stage 33's last review, allowed by the owner in this session's chat on 25 December 2026. A commit of its own.
- **Rule.** A line for customers' swaps draws its dealer's failure itself (`swaps.json`, unchanged), so the supplier's draw leaves the dealer out: both lines join `OWN_DRAW` in `shocks/companies.ts`. The core provider's failure and a shut head office stop them as before.
- **Default beyond the request: the partner stays.** `OWN_DRAW` leaves out every company a line names. For a swap line that would also have ended the failure of a partner who runs the desk, which is another company and has no draw of its own. Only the dealer is left out. *Other:* leave both out.
- **A dealer another line names too.** Failed by the swap line's draw, it is gone: it is not drawn for the other line, whose successor serves it without a stop, and `engine.shocks` shows it with `failed: true`. Failed as the other line's supplier, it does not fail for the swap line while it is down, and the swaps go on; its successor may fail later, once. *Other:* one failure stops or defaults every line that names it, a dearer event.
- **Shown.** A dealer that only a swap line names is no longer among `engine.shocks`' suppliers, as a merchant's processor is not; the line's own months say that it failed.
- **Saves.** A supplier's failure after the swap line had seen that company fail is refused. No field was added to a save.
- **Files**: `shocks/{companies,suppliers,selectors,shocks-validation}.ts`, `businesses/swaps.ts` (`settleSwaps`).
- **Tests**: new `shocks-dealer` (6). Inherited, changed: `shocks-suppliers`, "reads each company a line's own terms name": the rows of `customerSwaps` and `swapOffice` are gone, and both are asked with a partner in place of them. `shocks-lines` and `shocks-table` name no swap dealer and did not change.
- **Deliberate errors**: six added to `errors.json`, each caught.

**Checked after the repair** (1c10c47): all 40 pinned hashes are still the base's; `save` and `customer-derivatives` fail as on the base; engine types, web types and lint are clean. The play and the first 60 errors were run on 9a4cf44, before the repair; the repair's own six errors on the repaired code.

## Corrections of the full review, round 1 (26 December 2026)
On 1682945. Points 1 to 4 of the review and the abl scene. The agency's fault (point 5) is a commit of its own, if the owner allows it.
1. **A restart that is signed is a restart.** `lockBars` (`lifecycle.ts`) is the one list of what bars a business at its lock; the signature of a restart and of a renewal asks it too. The new test, over every line of the catalog, found two more of the same kind, mended in the same place: a line that settles for others (sponsor bank, fund finance, asset-based, warehouse, bank-to-bank) restarted while an outage lasts, and a lessor whose vendor has left it. A renewal is included because the lock would let it expire again.
2. **What the bank can spare.** A stopped company of the bank's shows what an order could take now: cash, and liquid assets over the board's floor. The note names the floor. `ValidationIssue` has an optional `reason`: a company's order refused as it is signed carries the words its settlement would use. No screen shows it yet.
3. **Income tax and a desk's setup: proved, and mended.** With tax owed and not due that month, a setup within that tax of the last cent was signed and would have been refused. `Purse` holds cash, liquid and tax apart (`purseOf`).
4. **Settlement's words.** A setup stopped by the floor now reads "Insufficient free cash: Bank liquidity floor".
- **Tests**: new `restart-lock` (44); two added to `orders-bank-purse`; `abl`, the 36 months, written anew on the owner's word as the coordinator reports it. Its bench (`bin/abl.ts`, `installed`) now has the board lower the floor in month 33, without which the second line never opens; a second run without that keeps the refusals and the orders the month's news stops.
- **Checked**: 77 related test files, the same 25 failures as on 1682945, all with the same message; the pinned games of `save` and `economy-game` pass, every hash as the branch records it; types and lint clean.
- **Deliberate errors**: eight added (83). Four of the earlier ones named lines that are gone and are set again with the same meaning.

## Round 2 (26 December 2026)
- **Tax at a quarter's end.** Tax due in the month leaves by its whole sum from cash, and by its sum times (1 - the floor) from what the bank has over the floor on liquid assets (`purseOf`): what settlement finds once it is paid. The test pays the tax on a copy of the books and reckons the room there, to a cent either side.
- **Add-ons.** The restart or renewal of a line that is part of another's desk is refused while that desk is about to stop, by whatever would stop it at the lock, and down the chain (institutional, custody, trust). Nor may a desk be told to close in the month its add-on restarts, whichever is signed first. All 13 add-ons played with their desk have rows of their own in `restart-lock`; `integratedPayables` also needs commercial cards at work, which that desk has not, and stands by the treasury desk.
- **Deliberate errors**: five added (89).

## Round 3 (26 December 2026)
- **A projection asked for while a line is to open beside an insurer.** Where the group has no service desk yet, `forecastState` makes the counties' pools for the opening. It made insurance's at its size at the start; it is now as large as the insurer knows it (`asKnown`), as the month itself will make it, and the packet loads. Older than Stage 34.
- **The other places that make pools**, by reading: the cards' pools a few lines below keep cards alone, which `asKnown` leaves as they are; `refresh` already asks it. There are no others in `src`.
- **Tests**: `pending-opening-forecast` (an agency, a municipal desk, a community corporation: the pools are the insurer's to the last bit, the forecast is the game's own, and asking changes nothing); `untested-room` (the merchants' money in `bankFree`; "The group is short of capital" in `parentBars`), each at its limit and a cent past it. Both of those rules were right as they stood.
- **Deliberate errors**: three added (92).
- **Added after it**: the cash half of the tax due at a quarter's end, with the floor at nothing, to the last cent and one over (`orders-bank-purse`), and its deliberate error (93).
