# Unit E9, part 2: syndications and the loan market (paths under denovo/)
Line `syndications`, and Lending > Participations. Checklist E9.1 and E9.2; STATUS items 13, 23, 25. No month, saved field, `SAVE_VERSION`, pin or saved sentence changed.

## Built
- **The desk's page**: loans it leads (lent, the bank's piece, held by others, part of the legal limit, how each stands), agreement and limits, the buying rule with what it proposes for each offer, what is signed and which limit it lies outside, cash and room for purchases, figures, how it works. Words in `packages/config/data/ui/families/syndications.json`.
- **Participations**: the rule's own amount is one of the choices; what the rule makes of each offer; what became of last month's orders and why; loans bought, each to keep or sell on, with a set-all.

| Order | Refused when | Held by |
|---|---|---|
| terms: who decides, lead or not, piece kept, fee | fee past the usual, piece under a tenth | sim, web, browser |
| buying rule: one part, in all, weakest credit, look | out of bounds, winding down | sim, web, browser |
| renew | the link to Partnerships (C2) | theirs |
| sell a bought loan (`loanActions`, by title) | no one buys its kind | sim, browser |

- **Item 13**: a stopped desk says "It is stopped", also in its log, not "outside the rule". A bank not well capitalized is told it cannot lead, by hand either.
- **Item 23**: a led loan behind has a sentence that projections hold it, with the figures measured in Stage 27 (kept in the words file with their source).
- **Item 25**: selling a bought loan; every reason an order was not filled, filled in part included.

## Engine (reads only)
- `syndications-view.ts`; reasons by `syndicationBar`; `standstill` tells why the coming month leads nothing, held by a test to what the month then finds in five cases.
- 288 random orders over twelve months, by this engine and the base's: same answers, codes and hashes, and a reason each time.

## Found and mended
- **Material loans dropped an order to sell a bought loan** whenever its own queue was changed. It now sends it along (`titleSales`); held by the browser test.
- The change list named the rule's weakest credit one grade too strong (`business-words.ts`).
- "Servicing fees last month" left out the loans the bank leads, whose parts it counted.
- "Kept one by one, on Material loans" counted loans that are not on that screen. Reworded.

## Shared files touched
`fixture-data.ts`: one optional argument, the other banks (default as before). `material-views.ts`, `MaterialLoans.tsx`, `programs-views.ts`, `loan-results.ts`, `guidance.json` (one topic).

## Choices by default (the other course)
- Fee held to 0.25% to 1%, piece to 10% to 100%, by hand too (the engine takes up to 5%).
- The price shown for a bought loan is what investors pay for its grade; a bank may bid more (show no price).

## Checks
- Vitest, all pass: family-syndications 8, web syndications 6, the twelve older syndication files with loan-resale, loan-orders and withdraw-lines/kept (260), web business-words, business-games, swaps and host with syndications (363), programs, loan-results, business-refusals, config. `loan-results` has one ten-year test that timed out once beside three other jobs; alone it passes, as fast as on the base.
- Playwright: syndications 5 (new), partnerships 5, game, corporate and active-businesses 36: pass. Types and eslint: clean.
- Looked at: both pages dark at 1440, light at 1280, and at 200% text.
- Not run: whole suites, `pnpm verify`, save and economy-game, visual, deliberate errors, long random play.
- The browser game has seven banks (`test/loan-games.ts`): the usual four have no loan to offer. As in the engine's own tests, the banks' wishes, the led loan's size and the losses of the thin bank are set by hand. The performance and health tests do not play it.

## Records needed
OWNER_DECISIONS rows for the choices; STATUS items 13, 23 and 25. Item 23's treatment itself is unchanged and still the owner's. **Participations changed: its committed screenshots are to be regenerated** (`lending-participations`, `-offers`).
