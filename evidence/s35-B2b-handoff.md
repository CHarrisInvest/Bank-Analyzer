# Unit B2b: starting a business, in steps (paths under /home/user/Bank-Analyzer/denovo)
Row B2.1 is built. No result of a game moves: no month, saved field, `SAVE_VERSION`, pin or digested file changed. Signing works end to end by the screens alone, up to the money that opens the business, which is B3's.

## Built
- **Screen** `/play/businesses/start/<line>?way=<way>` (`apps/web/src/screens/businesses/StartBusiness.tsx`): way, terms, approvals and dates, projection, review and sign. After signing it says so, with `SignedOrders`; a draft withdrawn is kept, to be signed again. Reached from the catalog's detail, a link for each open way.
- **Terms** (`TermFields.tsx`, `launch-words.ts`; `packages/config/data/ui/launch-fields.json`, `src/launch-fields.ts`): one plain form for all 60 lines and ways, drawn from the proposal, each field with its words, bounds and guidance. The rest of a proposal is told under "What signing states".
- **Projection** (`packages/sim/src/businesses/launch-ahead.ts`, `engine.previewLaunch`): the forecast can carry later orders without touching the month. They are signed on its own copy as each falls due: renewal, first capital, setup. `forecast` in `loop.ts` takes an optional `follow`. Beside the figures stand each review, renewal and payment taken for granted, whose it is and when; also when it would not open, or would stop later and why.
- The forecast worker has no other banks, so the game's worker hands it the rivals (`launchRivals`). The code that places rivals was moved out of `forecastState` into `placeRivals`, unchanged.
- **Study on the drafted terms**: `businessStudies(line, terms?)`; follows team, share, and the sizes and prices the agreement names. Setup is a one-time cost and shows in the projection, not in break-even. Teams over 40 are studied as 40 (said on screen).
- **Business page** (`Opening.tsx`): "Renew its approval" (the order itself) and "What opens it" (payments, amounts, from when, why refused). `BusinessPage.tsx` has three lines more; `SignedOrders.tsx` untouched.
- Coordinator's notes done: "the trust department"; links name where they go; the catalog says a larger team may pay.

## For later units
- **B3**: put the money orders in the panel "What opens it" (`OpeningOrders`). `engine.openingMoney(id)` gives least and proposed capital, setup, first month, the next order, whether signed, why refused. **Until then an approved business cannot be opened by the screens**: the page names the payment and has no control.
- **E1 to E12**: `FAMILY_TERMS[line]` in `families.ts`, props `TermsProps`; replaces the agreement's fields only.
- `DecisionPage` takes `guidance`, `bar`, `unsaved`.

## New keys and methods
- None in `engine.businesses`, `forecast`, or any read model the base commit has. `CatalogWay` (B1) unchanged.
- New engine methods: `launchProposal`, `launchReview`, `launchRivals`, `previewLaunch`, `openingMoney`.
- New config: `capital` in `ui/launch-terms.json`; `inSentence` in `ui/businesses.json`; `basis.team`, `basis.drafted` in `ui/business-catalog.json`.

## For the owner or coordinator
- The schema lets a player set setup, signing payments and promised pay to $0, and customers who follow to 1,000, and the game asks no price for it. The form keeps the schema's bounds (answer 2). A floor would be a rule.
- A first capital at the most the board allows may be refused in the game by a little: that limit moves with equity.
- On the browser's invented data most service desks win nobody (no fee pools), so projections there show costs only. On the shipped data they win customers (tried by script, 29 open lines, five years, 0.6 to 1.6 s each).

## Default choices (the other course)
- First capital is an editable figure of the projection, not signed (fixed). The withdrawal is told on the launch screen beside the steps, so it stays when the proposal goes; the text promises it only where nothing else stands on the order. A refused draft can still be signed and is refused by the game (disable). A purchase may be proposed and is said never to complete (hide). Five outside companies of a kind.

## Existing tests changed
- `e2e/businesses.spec.ts` (B1): "Go there: ..." is now "Go to Treasury management"; "no launch yet" became a check of the launch links.
- `test/business-catalog.test.tsx` (B1): links may lead to a launch, exactly for the open ways.
- `test/business-games.ts`: new game `expired`.

## Checks run
- Typecheck of config, sim, web and eslint on changed files: clean.
- Vitest: 23 sim files (save and economy-game pins, business-*, withdraw, launch) 938 of 938; all of web, config and ui with the two launch files of sim, on the final text, 1,404 of 1,404.
- B1's `same.mts`: same hashes as the base commit (profiles, game, all studies).
- Playwright: launch (5), businesses, interface, operations, game 42 of 42; then, on the final text, launch (6), treasury and forecast 13 of 13.
- Looked at: both themes at 1440; dark at 1280 and at 200% text.
- Not run: `pnpm verify`, the examples, visual, the other browser files, deliberate errors in a copy.

## Records needed
OWNER_DECISIONS rows for the choices and the $0 setup; the design log. Committed screenshots: none beyond A1's.
Left: nothing of the unit but B3's join. Images: `/tmp/claude-0/s/549235183359/scratchpad/s35/B2b-look/`.
