# Unit C1: add-ons (paths under /home/user/Bank-Analyzer/denovo)
Row C1.1 is built. No month, saved field, `SAVE_VERSION`, pin or digested file changed.

## Built
- **Read model** `packages/sim/src/businesses/addon-trees.ts`, `engine.addonTrees(state)` (also on `EngineApi`): 57 steps in the 7 trees of 12 §5. `STEPS` is the one place that says which steps there are and what each stands on. A step is one of:
  - `line`: launched like any line (all 14 registered add-ons, and their parents); `raised`: the merchant steps, a new agreement for the same business;
  - `signed`: part of another line's agreement, settled at signing (8 brokerage services, agencies, FHA and VA, Ginnie Mae, government servicing, business cards, taking over the agent's cards, co-brand);
  - `order`: an order to a business at work (3 mortgage channels, servicing kept, servicing for others, card rewards, sale of guaranteed parts);
  - `page`: taken up on Lending > Programs or Customers > Fees (2 approvals, basic remote deposit); `earned`: preferred lender, with its record; `held`: the three books the trees begin with.
- What is open is asked of the engine: launches through the catalog and `launchReview`, orders tried on a copy. Costs and months come from there too.
- **Screen** Businesses > Add-ons (`AddOns.tsx`, `add-on-words.ts`), address `?step=<id>`. Words in `packages/config/data/ui/add-ons.json` (`src/add-ons-ui.ts`), figures by path. The catalog's detail links to a line's place in the trees.
- `use-chosen.ts`: the list-beside-detail behavior, taken out of `Catalog.tsx` and shared by both. `placeOf`, `stepLink`, `stepName` in `words.ts`.

## For later units
- **E2**: `merchantTerms(c, s, line, model, from?)` draws up the sales-agent and own-acquiring agreements, raised or new. **E2, E4, E8**: `electedTerms(c, s, step, line)` gives a line's proposal with a step chosen; `orderFor` the order of a step. They are in the engine and tested, not exported from `@denovo/sim`.
- A signed step leads into the launch once `launchForm.fields` has its `term` path; until then to the line in the catalog. A family with its own form must change `leadsOf`.
- Until E: no screen signs the brokerage services, co-brand, the takeover of agent cards, the sales-agent step, mortgage channels, servicing orders, rewards on a running desk or the sale share. Those steps lead to the business's page or its line, and no text promises a control. A sales-agent step with no merchant business yet says "Open now" and leads to the catalog, whose launch proposes a referral.
- C2: the tab goes after Add-ons in `sections.ts`; `businesses.spec.ts` walks the tabs with Active businesses last.
- Test game `referring` in `test/business-games.ts`: a merchant referral at work.

## New keys and methods
- None in a read model the base commit has. New engine method: `addonTrees`. `line-catalog.ts` gains `catalogLine` (cut out of `lineCatalog`, same result); `desk-terms.ts` exports four things it kept to itself.

## Choices by default (the other course)
- Rural home loans left out: `mortgage.rural` adds a review and changes nothing else in the game. **The launch form still says it brings business** (`ui/launch-fields.json`): to be corrected there, or the rule built.
- "Bank-deposit sweep at scale" of 12 §5 is not a step: the game has one sweep.
- Networking before a broker-dealer, agent cards before own cards, swaps before syndications and the merchant steps are shown as "usual, not needed", since the engine does not ask for them.
- Credit lines against securities hang on the investment program alone: a broker-dealer's agreement refuses them.
- Approvals, government servicing and the takeover are steps though 12 §5 does not draw them.
- Proposed share of clients for a brokerage service: 25%, a first judgment (`adoption`).

## Existing tests changed
- `e2e/businesses.spec.ts`: the walk takes in the new tab. `test/business-games.test.ts`: a row for `referring`.

## Checks run
- Typecheck of config, sim, web and eslint on changed files: clean.
- Vitest: `addon-trees` (11: every step that can be taken up was put to the engine and accepted; every closed step has a reason; asking changes no hash), with line-catalog, desk-terms, launch-ahead, launch-terms-form, save and its pin, and all of web and config: 1,916 of 1,916.
- Playwright: add-ons (4 new), launch, active-businesses, interface 29 of 29; businesses 10 of 10, on the final text.
- One reading of the trees: 33 to 76 ms in Node on the test games.
- Looked at: dark at 1440 and 1280, light at 1440, light at 200% text. At 200% the list alone was in view, not the detail over it.
- Not run: `pnpm verify`, `economy-game.test.ts`, the examples, visual, the other browser files, deliberate errors in a copy.

## Records needed
OWNER_DECISIONS rows for the choices; the design log. Committed screenshots: none beyond A1's (a Businesses screen gains a tab).
Left: nothing of the unit. Images: `/tmp/claude-0/s/549235183359/scratchpad/s35/C1-look/`.
