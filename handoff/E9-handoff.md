# Unit E9, part 1: customers' swaps (paths under denovo/)
Lines `customerSwaps` and `swapOffice`. Part 2 (syndications, Lending > Participations) follows on its own commit. No month, saved field, `SAVE_VERSION`, pin or saved sentence changed.

## Built
- The desk's page: swaps signed with customers beside the dealer's side, who owes whom, agreement and limits (dealer, room, cash at the dealer, exposure, dealer registration), figures with break-even, how it works. Words in `packages/config/data/ui/families/swaps.json`.

| Order (one a month, `MonthOrder`) | Refused when | Held by |
|---|---|---|
| sign swaps on floating loans: size, length, fixed rate, fee | no loan can carry one, rate or fee past the usual, over the room or a limit | sim, web |
| give one whose dealer failed a new dealer; end one early | it has its dealer still, or is gone; while stopped, only a dealer whose rate is set anew each month | sim, web |
| terms: who decides, fee, part of its room, review | fee past the usual | sim, web, browser |
| renew the dealer's agreement | the link to Partnerships (C2) | theirs |

- **Before signing**, the month to come is told: which are signed, for what fee, which are refused and why.

## Engine (reads only)
- `swaps-view.ts`; reasons by `swapBar` in `swaps.ts`.
- **`monthAhead` in `game/loop.ts` changed for a swap order.** A forecast drops the bank's named loans into cohorts, so it said that every swap would be refused. It now asks `swapsToday`, which runs the month's own lock, clearing and settlement on copies. A test compares it with the month played, and checks that the game's hash does not move.
- 264 random orders over eleven months, by this engine and the base's: same answers, codes and hashes, and a reason each time (the base gave none for 181).

## Choices by default (the other course)
- Highest fee the form takes: 0.6%, the most customers usually pay. Highest fixed rate: half a point over today's (let the player type any).
- The twelve-month projection cannot show new swaps, for the reason above. The form says so and shows the month ahead instead (make forecasts carry named loans: an engine change).

## Existing tests changed
None in what they assert. `business-games.ts` gains `swapping`, with a row.

## Checks
- Vitest: family-swaps 5, web swaps 7, customer-derivatives and swap-corrections (31 with family-swaps), family-capital-markets, business-refusals, business-games, config (263 with web swaps), performance 37 and health 41 with the new game: pass. Playwright: swaps (1 new): pass. Types of config, sim, web and eslint: clean.
- Looked at: dark at 1440, light at 1280.
- Not run: whole suites, `pnpm verify`, save and economy-game, visual, 200% text, deliberate errors, long random play.
- **Nobody in the invented counties borrows at a floating rate**, so signing, replacing and ending a swap are shown by unit tests only, never in the browser. The pages with swaps on them have not been looked at. `swapOffice` was not opened in the browser.

## Records needed
OWNER_DECISIONS rows for the choices; the design log. Committed screenshots: none.

## Added after: "E9, look"
- **Swaps in the browser** (`e2e/borrowers.spec.ts`): signs swaps and finds the size and fees foretold in what the month signed; a dealer that failed, and another found. `test/loan-games.ts` gives the counties lines of credit at a floating rate and equipment leases through their own market tables; no rule is changed but the odds of a dealer failing, for one month.
- **swapOffice, leasing, leasingCompany, securitizationOffice** each opened with its headings and one figure. Leases are now signed in the browser's game.
- **Found by looking, and mended**: a swap as large as its loan was refused where the balance came out a cent lower, as the lines with four months left did (it is now made out for a dollar less); the dealer that failed was offered as its own replacement; "the two sides nearly cancel out" stood beside a loss from a failed dealer.
- Looked at: signing, signed and failed, leasing and the securitization office, dark at 1440 or light at 1280. Images `swaps-signed.png`, `swaps-dealer-failed.png` (taken before the last word was changed). The pictures of swapOffice and leasingCompany were made and not studied; their tests pass.
- Checks: web swaps 9, family-swaps, web syndications, config (227 together); Playwright borrowers 6, swaps, syndications, pools (14 together); types of web, eslint: pass.
- What was said above of the browser having no swaps no longer holds.
