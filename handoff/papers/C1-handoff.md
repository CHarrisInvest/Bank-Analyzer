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
- Until E: no screen signs the brokerage services, co-brand, the takeover of agent cards, the sales-agent step, mortgage channels, servicing orders, rewards on a running desk or the sale share. Those steps lead to the business's page or its line, and no text promises a control.
- C2: the tab goes after Add-ons in `sections.ts`; `businesses.spec.ts` walks the tabs with Active businesses last.
- Test game `referring` in `test/business-games.ts`: a merchant referral at work.

## New keys and methods
- None in a read model the base commit has. New engine method: `addonTrees`. `line-catalog.ts` gains `catalogLine` (cut out of `lineCatalog`, same result); `desk-terms.ts` exports four things it kept to itself.

## Choices by default (the other course)
- Rural home loans are no step, and are out of the launch form: see After reading.
- "Bank-deposit sweep at scale" of 12 §5 is not a step: the game has one sweep.
- Networking before a broker-dealer, agent cards before own cards, swaps before syndications and the sales-agent step before own acquiring are shown as "usual, not needed", since the engine does not ask for them.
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
- Looked at: dark at 1440 and 1280, light at 1440, light at 200% text. The rest at 200%: see After reading.
- Not run: `pnpm verify`, `economy-game.test.ts`, the examples, visual, the other browser files, deliberate errors in a copy.

## Records needed
OWNER_DECISIONS rows for the choices; the design log. Committed screenshots: none beyond A1's (a Businesses screen gains a tab).
Left: nothing of the unit. Images: `/tmp/claude-0/s/549235183359/scratchpad/s35/C1-look/`.

# After reading (the coordinator's four points)
1. **What a step asks of another** is now one of four (`asks` in place of `needed`): `start` (cannot be taken up before it), `work` (may be started, does nothing until it is there), `same` (settled in the same agreement), `usual` (no condition). Words in `bonds` of `ui/add-ons.json`.
   - International wires: the engine takes the launch without domestic wires, opens the service, and then neither handles nor bills a wire until they are there. Remote deposit capture is alike with basic remote deposit; the treasury desk with business checking, mortgage banking with home loans and guaranteed lending with commercial loans take nothing on. Their row says "idle until it is there" and their detail names what is missing.
   - Correction: guaranteed lending does not need the SBA approval (504 first mortgages ask for none), nor swaps commercial lending: both are now "usual".
   - Tests: over 20 worked games and a strong bank with none, no step is open or at signing while a `start` is missing; each `start` of a line or an agreement is refused by the game without it; five of the seven `work` bonds are shown idle in play (not servicing kept on mortgage banking, nor basic remote deposit on business checking: read in the code). The web test holds the words of each row to it.
2. Rewards are chosen as own cards are signed and changed by an order after (new kind `either`), so they and cards in a partner's name are both "At signing", "in the same agreement".
3. **Rural home loans**: the field is out of `ui/launch-fields.json` (listed under `hidden`), so the proposal's `false` stands. Schema and engine as they were. **For the records: the rule itself is missing. The game registers `mortgage.rural`, files a review for it and charges its cost, and no loan, price or demand reads it.** `launch-terms-form.test.ts`: its two lines on rural now use Ginnie Mae without and with government loans, and a new test holds the field out.
4. The sales agent, with no merchant business, is "After the step before it": it begins as a referral, whose agreement may then be raised, and the link leads to that step. The engine would take it directly; once E2 has a form for that, `ofMerchant` is the place to open it.
- 200% text: the detail over the list reads whole, 1280 light and 1440 dark. Names in "What it stands on" got room where they wrap.
- Checks: Vitest 1,401 of 1,401 (addon-trees, launch-terms-form, line-catalog, launch-ahead, all of config, five web files with start-business); Playwright add-ons 5 of 5, launch 7 of 7; typecheck and eslint clean.
