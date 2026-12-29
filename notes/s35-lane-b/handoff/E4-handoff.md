# Unit E4: mortgage banking, servicing, guaranteed lending (paths under denovo/)
Lines mortgage, mortgageOffice, servicing, servicingOffice, sba. Built. No month, saved field, `SAVE_VERSION`, pin, saved sentence or digested file changed.

## Built
- **Mortgage banking's page**: what became of its loans (applied for, promised, fell through, made, sold); its income, costs, trend and break-even, with the hedge by itself; processors, the mortgage rate against a year before and what that does, the part sold (link to Loan sales), and for Ginnie Mae what it may have to buy back and the net worth an issuer needs.
- **Servicing's page**: the loans by whose they are, with the rights in the books and their worth; **the rights at rates 1 and 2 points lower and higher**; what moved loans, rights and advances, each adding up; escrow, claims, months.
- **Guaranteed lending's page**: programs and approvals (link to Lending, Programs, nothing copied), the track record, loans made, the parts sold, what a buyer pays today at three fees, months.
- **Who decides**: these lines have no mode of their own. Each page says whose mode it goes with, what that mode makes of its terms, and links to Delegation.
- **Launch**: `LendingTerms`: what the people cost and can do.
- Words in `ui/families/lending.json`, figures by path.

| Order (one a month each, `MonthOrder`) | Control | Refused or left when | Held by |
|---|---|---|---|
| `mortgage` policy | Change its terms: door, way of selling, hedge, limit, processors | not at work, agreement, outside company, approval, net worth, signed already | sim, web, browser |
| `mortgage` purchase | Buy loans from other lenders | also: not set to buy, over the limit, promised loans still to be made; `monthAhead` tells what it would buy | sim, web, browser |
| `servicing` policy | Change its terms: keep the servicing, limit, time | not at work; an office keeps no rights | sim, web, browser |
| `servicing` contract | Service loans for another owner | outside company, over the limit (raised with the order) | sim, web, browser |
| `servicing` transfer | Hand its loans to a successor | not winding down, no loans, government loans under three months | sim, web, browser |
| `sba` policy | Change its terms: part sold, fee kept, time | not at work | sim, web, browser |
| `sba` transfer | Hand the servicing to a successor | not winding down, nothing sold, loans behind, a claim open | sim, web |

## New in the engine
- `lending-view.ts` (reads), and reasons in `submitMortgage`, `submitServicing`, `submitSba` (`desk-bar.ts`): the old checks, asked one by one. 1,152 random orders on four desks over 192 months, by this engine and the base's: same answers, codes and hashes, a reason for each of 845 refusals.

## Shared files changed
- **`StartBusiness.tsx`, line 497, one condition**: "The agreement" is drawn too where a line has a form of its own and no field in it (`|| FAMILY_TERMS[id]`). Guaranteed lending has no such field, so its words had no place.
- `test/fixture-data.ts`, option `clients`: small firms there seek guaranteed loans too.
- `family-views.ts`, `families.ts`, the two index files: lines of my own.

## Choices by default (the other course)
- **Contracts to service others' loans** go up to what its people can carry. The game sets no other bound and names no usual size (hold a month's contract to a figure of the config: the owner's rule 9 would like one, and it would change what the game takes).
- **Processors of an outside company** are a fact: the order would take 1,000 of them for nothing.
- **Buying from other lenders** changes the door with the order, and says that its own borrowers are turned away.
- **Handing on guaranteed servicing** is not foretold: it fails if a loan falls behind in the month, which is chance.
- Approvals stay on Lending, Programs.

## What a reader should know
- Purchases are held to what other lenders in the bank's own markets have to sell, often less than ordered. Told before signing and in the guidance.
- Mortgage banking set to buy makes nothing in a month without an order, and nothing at all while less than all its loans are sold. Both are said.
- The line's study says that mortgage banking reaches no break-even at the usual price. For Phase 12.
- The figures of a page are the desk's own. The interest and losses of loans kept are on Performance, and it says so.

## Existing tests changed
`business-games.ts` gains `lenders`, with a row. None else.

## Checks
- Vitest: family-lending 7 and lending 6 (new); mortgage 19, servicing 17, sba 44, retained-service 10, addon-trees 36, business-refusals 10, withdraw-lines 6, launch-ahead 17, save 22, economy-game 12, business-games 22, start-business 863, add-ons 25, business-words 263, health 33, host 61, config 207: all pass.
- Playwright: lending 6 (new), launch 15: all pass.
- Types and eslint of the changed files: clean. Looked at: dark at 1440, light at 1280, 200% text.
- Not run: whole suites, `pnpm verify`, visual.

## Records needed
OWNER_DECISIONS rows for the choices; the design log. Committed screenshots: none beyond A1's.
