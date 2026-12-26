# Part E, correction round 1, lane A (paths under denovo/; measured from "Round 1, base", 221f40e3)
No month, saved field, `SAVE_VERSION`, pin or answer of the engine changed. FA = `apps/web/test/family-accounts.test.ts`, FC = `family-corrections.test.ts` (sim or web), PW = `e2e/family-corrections.spec.ts`; all new.

| No. | What changed | Held by |
|---|---|---|
| R3-2 | A dealer's limits stop at nothing; "equity is used up" | FC sim |
| R3-3 | A stopped desk promises no starting month | FC sim |
| R3-8 | "No team" and no longer "yet"; no "0% of what it may hold" once over | read |
| R2-B1 | The agent program says the bank's own cards ended its intake; so does the launch of own cards | FC web, PW |
| R2-B2 | The next step says it closes the present one at once and for good, whatever the review says | FC web |
| R2-B3 | Launch review and catalog bar prepaid beside a sponsor bank with the true sentence; the same reason when it is set up. The game still takes the launch, as before | FC sim, PW |
| R2-B4 | Leases handed over: people and systems end, each lease dearer | FC web |
| R2-B5 | Funds, asset-based, warehouse: "It eases nothing here"; issues: nothing changes where another collects | FC web |
| R2-B6 | The three lending desks name what fails, by the lock's own conditions (`credit-cause.ts`); leasing names the holding company | FC sim |
| R2-B9 | Leasing in `TEAMS`: lenders and those who serve | FC sim |
| R2-B10 | Terms compared by value (`same.ts`) in all five `MonthOrder` forms | FC web, PW |
| R2-B11 | After its dealer fails: no signing, no room, no renewal link, and the way on | FC sim, PW |
| R2-B13 | Nothing bought has one wording, on the page and in the news | FC web |
| R2-B14 | The holding company's leasing company speaks of itself (`lease-owner.ts`) | FC web, PW |
| R1-1 | `serviceMonth` counts what a company pays for shared systems | FA |
| R1-3, R1-13 | Fees no more than the usual: 0.35% and 0.5%; topics no longer say customers or borrowers decide by it | FC web |
| R1-5 A | 17 desks, 14 months each, 6 of them closing, page against accounts within two cents; and the lines over each result add up to it | FA |
| R1-5, R1-14 | Each listed figure of mine | FA, FC, family-syndications, web syndications |
| R1-15 | `standstill` reads whether the run is over | FC sim |

**Proved**: 29 errors put in one at a time. 26 were caught at once. Two were not, and their tests were added (the limit an order lies outside; a bought loan's price): caught since. The last, an issue's worth, is no error: for one that is sold both figures are the same by definition.

**Notes taken along**: customers whose swap was turned down, by name; words of a closing business (leasing, swaps, lines); what a released draw gives back; "asked for" in one sense; what a closed securitization desk and syndications desk go on costing; the leading form closed while winding down; one sum after a dealer's failure; the head's 80%; "graded when last looked at"; how seldom an order to buy is filled; hiring for middle-market customers; the overnight rate; a draw that cannot be held back; leasing's advertising.

**Not done**: two regions of one name (`MonthOrder`: browser tests find it by that name); safe boxes signed untouched (against R2-B10); "More columns across" on Participations.

**For the frame** (not touched)
- R2-B11: the first panel still says "What stopped it is cleared. It waits to be restarted" after a dealer's failure. `SwapsView.dealerFailed` and `signClosed` have the answer.
- R2-B1: "Room for more" of the agent program still blames its plan, people or cash. `CardsView.replaced` has the answer.
- R2-B12: mine was right already; the first panel is yours.

## Existing tests changed
Only my own of E9, where the fee's top or the closing form is asserted (family-syndications, web swaps and syndications, their two browser specs).

## Checks
- Vitest: every family's sim and web tests, businesses, launch, partnerships, performance, health, programs, config: 2,914 pass. Playwright: 13 specs of these families, 59 tests: pass (one of mine expected the old words of R2-B13 and was changed). Types and eslint: clean.
- Random orders beside the base: 288 to syndications over 12 months, 264 to swaps over 11: same answers, codes and hashes.
- Looked at: agent program and prepaid dark, own cards' launch and the failed dealer light, leasing company closing dark.
- Not run: whole suites, `pnpm verify`, save and economy-game, visual, long random play. A holding company with an overdue bill was set up in the state, not played.
