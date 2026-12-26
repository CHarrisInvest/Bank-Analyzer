# Unit E13: the screens the businesses touch (copy: scratchpad/side/e13/denovo)
Row E13.1 and the E13 parts of STATUS items 56, 57 and 129 are built. No month, saved field, `SAVE_VERSION`, pin or digested file changed.

## Built
- **Credit quality** (item 56): `creditQuality().community` in `sim/src/game/credit-views.ts`, a row in the shape of a product's (what the credit model keeps of a product alone is null). The screen's rows are `creditRows(view)`. `view.products` is as it was.
- **Risk > CRA** (item 57): table of the level set, what is on the books and what counts, each as a level and in dollars, what the rest costs, and links to the two lines whose holdings count. `cra().programs` gains `developmentExpected` and `bookedLevel`.
- **Lending > Products**: panel "With a line of business" holds all 8 loans that come with a line, whatever its state. **Deposits > Products and rates**: the 6 accounts likewise, those at work too. Each names the line by the catalog's name, says whether the bank has it (13 states) and what the line adds. `ComesWith.tsx`, `line-product-words.ts`; `OpensWith.tsx` is gone.
- **First-time explanation**: a panel over the first Businesses page opened in a browser; it folds away on the next page and comes back by the button "Guidance" beside the tabs. No dialog. `Introduction.tsx`, `state/introduction.ts` (localStorage `de-novo.introduced`), four lines in `Shell.tsx`.
- **Customers > Segments and Cross-sell**: cards and leases really stand there, (cards proved on a played game; leases read in the code, not played) so a line under the table names and links the lines. A product a line brought is no longer "Not offered" beside its holders. "Agent cards" is now "Credit cards", since it counts the bank's own cards too.
- **Network > Facilities**: people of the bank's own desks sit at the head office: how many, by line (`operations().headOffice.businesses`). The other Network tabs hold none of a line's people: nothing added.
- **Small wordings** (129): "The bank has proposed this business" until it is set up, "is closing" in runoff; catalog column "Proposed". Where something closes a line for good, only that is listed. An add-on tells what it cost only if the bank had it.
- Words: `config/data/ui/line-products.json`, `src/line-products-ui.ts`.

## What a reader should know
- In the game `escrow` and `commercial_sweep` never hold a deposit: servicing earns interest on escrow kept apart, sweeps are borrowings or an outside fund. The screen says so.
- The product files (digested) keep their own names for lines; no screen of Lending or Deposits shows them now.
- `equipment_lease` says "The bank does not have it" where the group leases through a company of its own; the sentence adds that such a company keeps its own books.
- The head office's people are counted as the month was planned, the desks' as it closed. They may differ by a fraction in a month a desk hires.

## Choices by default (the other course)
- Line products stand in one panel without a box to tick: that box did nothing for them (keep them among the offered, by kind).
- The explanation is once a browser, not once a game (once a game would need a saved field). It is not tied to a guidance level: the app has none yet.

## Existing tests changed, each because the wording changed on purpose
- `e2e/game.spec.ts` (cards: "Comes with Own card issuing."), `e2e/businesses.spec.ts` (link "Mortgage warehouse"), `test/start-business.test.tsx` (two lines: "has proposed"). Lines added to `restart-words`, `add-ons`, `business-games` (new game `lendingToFunds`).

## Checks
- New: `sim/test/credit-funds-row.test.ts` (every column against the view's totals, 26 months, with late and lost loans), `web/test/touched-screens.test.tsx`, `e2e/touched-screens.spec.ts` (5).
- Typecheck of config, sim, web; eslint on changed files: clean.
- Vitest: all of web and config with 101 files in all (sim: save and economy-game pins, cra, credit, community, group totals, operations, customers, add-on trees): 2,704 of 2,704.
- Playwright: touched-screens, businesses, game, launch, add-ons, active-businesses, partnerships, performance, health, capital-markets, cards, treasury-desk, trust-wealth, operations, risk, interface: all pass. After the last edits (column widths on Products, spacing on Facilities) touched-screens and operations were run again.
- Looked at: light and dark at 1440, light at 1280 with 200% text; Cross-sell and Segments in light at 1440 alone.
- Not run: `pnpm verify`, visual, corporate, treasury, forecast, recovery, opening and save-list browser files.

## Records needed
OWNER_DECISIONS rows for the two choices; design log; STATUS 56 closed, 57 (CRA) and 129 (E13's part) closed. Item 57's guidance in `community-view.ts` is E12's, the returns grid G1's, the risk-weight names F2's. Committed screenshots that differ: Lending products, Deposit rates; Risk CRA, Customers and Facilities if pictured.
Left: nothing of the unit. Images: `s35/E13-look/`.
