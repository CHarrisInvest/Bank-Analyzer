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

@@RESULTS@@

## For the records
- STATUS: close 31, 37 (first part), 42, 48, 49, 59 (first half), 63, 64, 69, 71, 72, 76, 84, 85, 86, 92, 97. Item 37's seven guards are U5's.
- Log: the table above, the defaults, and the rate of an advance.
- README: `bin/company-lines.ts`, a bench of every company line. No command changed.
- **The save version must rise with the stage.** No field was added, but a save of an earlier build whose staffing was taken by hand may hold terms the new check refuses.
- Stage 35: `distributionBar`, `waiting` and `support` on a company's view wait for a screen.

## Open points
- The bank's service desks: what a rule holds back for a month (swept balances, credit against securities, a card tier, bids) still ends when staffing is taken by hand. Item 84 does not name them.
- Not reached: a company that cannot be cured because it is too large was tested by its figures, not by years of play.
