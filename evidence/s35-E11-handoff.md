# Unit E11: the insurer, the settlement company and the title agency (paths under side/e11/denovo)
Items 44 and 79, row E11.1. No month, saved field, pin, `SAVE_VERSION` or digested file changed. Reads and reasons only.

## Built
- **Words**: `config/data/ui/families/insurer.json`, `src/families/insurer-ui.ts`: both families and what they share. Every figure is read from config. The engine's `guidance` of these lines now comes from it (`companyGuidance`); the two long texts in `selectors.ts` are gone.
- **Views**: `sim/src/businesses/insurer-view.ts`, `title-view.ts`, `company-license.ts` (home license, what the owner may pay in). What `businesses()` holds already is not read twice; the insurer's study is the one it keeps.
- **Screens**: `family/insurer.tsx`, `title.tsx`, `company-orders.tsx`, words beside them; one line in each slot.
- **Insurer page**: first payment and the board's limit; stage; room and what holds it; capital, levels, formula, trend, what the group gives up; premium moved; figures and ratios; counties; open claims by year; storms and year before and after cover; cover; bonds; a usual company. Closing and taken over have words of their own.
- **Title page**: files, figures, the title insurer's money, mistakes to be paid, states and licenses, a usual company.

## Orders
| Order | Control | Refused when (reason told) |
|---|---|---|
| Insurer terms, cover, appointment | `MonthOrder`, three kinds | not set up, one signed already, the named order of the business, winding down, taken over; cover in force, nobody covered, cash short, no such offer; ten reasons for an agency |
| Title terms, license by state | `MonthOrder`, two kinds | as above; too many closers; seven reasons for a license |
| New home license | `CompanyOrders` | runs, waits, refused, busy, barred |
| Capital in, money home | `CompanyOrders` | group's money signed already, nothing lacked in a runoff, board or cash, `distributionBar` |

All withdraw through `SignedOrders`. New title terms that would undo a signed order name it (`undoneOrder`).

## Defaults taken (the other course)
- Capital and dividends of these companies have a form here (leave them to F1). A company short of money keeps B3's form; one winding down had none and has it here, to the cent.
- An advance from the bank has no form: F1.
- Claims by year show open claims only: a paid month leaves the books, so its last figure is not kept.
- Cover is proposed as the study has it: a tenth of property premium kept, up to the storm of a hundred years.

## Shared files touched, please look
- `game/loop.ts`: one line (the reason of `undoes`). `standing.ts`: `TEAMS` functions get the close, so an insurer's people are 5 and not "1".
- `business-words.ts`: the insurer's "Offered ..." event said "held by runoff" and "$0 waits".
- `business-games.ts`: game `insured`; a row in its test.

## Checks
- Same orders as the commit before the stage: 3,440 random orders of the two families on 24 games, taken and refused alike, a reason each time, and the same hash a month on.
- Vitest: 102 files of config and engine, `save` and `economy-game` pins among them: 2,336 of 2,339. The three were in my own two new files, half edited as that run read them; alone, on the final text: 17 of 17. All of web: 2,180 of 2,181.
- Playwright: `insurer` 4 of 4 (`walkPage` on both pages and the cover form). `businesses`, `active-businesses`, `launch`, `partnerships`: 46 of 46, two of them after a mend.
- Types and eslint clean. Looked at both themes at 1440, the vault's whole page, 1280 with 200% text (nothing runs over).
- Test changed: `active-businesses.spec.ts`, "starts a stopped business again": the settlement page now has its own order in place of "Who decides on it".
Not run: `pnpm verify`, calibrations, the ten-year game.

## For the coordinator
- `performance.test.tsx`, "were of every kind there is", fails without my change too: E4's game `lenders` sells home loans, and so shows the channel the test says no game has. `insured` shows none.
- `family-capital-markets.test.ts`, "costs what the desk then pays", fails without my change: it expects `familyTeam` of `sba` to be null, and E4 gave that line a team.
- Not seen in a browser: a storm, a license in another state, a takeover. The invented data has none; unit tests on other data hold them.
- Committed screenshots: none shows these pages.
- Records: close items 44 and 79; OWNER_DECISIONS rows for the defaults.
