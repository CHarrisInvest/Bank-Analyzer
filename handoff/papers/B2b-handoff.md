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

# The owner's bounds (built after the hand-in, in `scratchpad/side/launch-bounds/denovo` alone)
The form takes no less than the usual cost and claims no more than the usual. No rule, schema bound, digested file or saved field changed: the engine takes what it took.

## The one place that decides
- **Usual:** `usualRoute(config, line, way, team?)` in the new `packages/config/src/launch-usual.ts`, read from `ui/launch-terms.json`. It is B1's `proposedRoute`, moved to config so that the screen can ask it; `proposed-terms.ts` calls it, so the game's proposals are the same function.
- **The rule:** `packages/config/src/launch-fields.ts`. In `ui/launch-fields.json` a field's `hold` is `least`, `most` or `team`, with `because`; a fact marked `given` is not the player's.
- **E1 to E12:** (1) take fields from the `fields` prop, or `fieldsOf(terms, proposed)`, never from `launchForm.fields`: only those carry the bounds; `rangeText` and `readTerm` give the words. (2) Change terms through `set`, or `withTerm`: a change of team moves its costs and followers. (3) `StartBusiness` asks `beyondUsual(terms, proposed)` before any step or signing, so a family's own form that lets something better through cannot be signed. (4) A new term needs its entry in the JSON, with `hold` or `given` where the table's reasons apply.
- `fieldsOf` now needs `proposed`.

## Every field
| Field (lines or ways) | Is | Why |
|---|---|---|
| Outside company, seller, processors, networks, clearing, trustee, rater, servicer, dealer, panel, carrier, insurers, community source, licensor | choice | Names; no figure hangs on them |
| Paid to start (partner); systems (build); joining cost, price (buy) | cost, least | Less was a pure gain |
| Signing payments, promised pay (hired team) | cost, least, by team | $50,000 and $100,000 a person |
| Systems of a treasury service (9 add-ons) | cost, least, by person | Each further person raises what the desk can serve and the game asked nothing for it: now $5,000 each (a judgment, `each` in `launch-terms.json`) |
| People | choice | Paid each month. Never under what the desk hires anyway (2 for advisers) |
| Months to full pace | least | Faster had no price |
| Share the bank keeps (most lines, investment bank too) | most | Named by the owner |
| Part of the business taken (insurer, municipal dealers, community development) | choice | A larger part takes its part of cost, capital and loss |
| Customers who follow, held back, lost (hired team) | fact, by team | Not the player's; a processor's team brings 12 banks at most |
| Seller's book, what may be lost of it (buy) | fact | Not the player's |
| People and pace of a trust service (5 add-ons) | fact | The game reads neither: the department runs it |
| How long the agreement runs | choice | As you said |
| Card spending, card bounty (agent cards) | most | What an issuer pays |
| Processor's charge (own cards) | least | A cost |
| Merchants' fee (own cards) | fact | The networks set it |
| Business share, tier, line, review, spread, yearly fee, reward, cash back (own cards) | choice | Win or lose customers, or carry losses |
| Kept of each card sale (merchant) | most | The game loses no merchant for a dearer one |
| Largest merchant (merchant) | fact | A smaller one was a free cut in losses |
| Product, buyer, rural (mortgage); government, fair value (servicing) | choice | Approvals, costs or income that moves |
| Most programs (sponsor lines) | choice | A limit |
| Largest line, advance, kind of customer (fund, asset-based, warehouse) | choice | Capital, cash and losses |
| Largest credit, placed with each bank (correspondent) | choice | Cash at risk |
| Size of a lease | most | Larger ones save people and cost next to nothing more |
| Length, worth at the end, what the customer may do (leasing) | choice | Longer funding, or loss on return |
| Dealer's part, disputes (leasing) | fact | A smaller part was cheaper and lost no lease |
| How clients are charged (wealth, trust) | fact | The other schedule earned more and lost no client |
| Held in shares (wealth, trust); funds, models (advisers) | choice | Falls in the market; a yearly cost |
| Largest clients' part (wealth) | fact | Not the player's |
| Charged for safekeeping (trust) | most | The game loses no client for more |
| Who heads it (trust) | fact | An officer in training was never approved |
| Rate on idle cash, free research, lent on securities (broker-dealer) | choice | A cost or a loss once that service is added |
| Most at risk with the dealer, how often its rate is set (swaps) | choice | Lost if the dealer fails |
| Bank staff it may use (processing) | choice | Paid to the bank: what one gains the other loses |

## Found on the way and mended
Five labels said the wrong thing of what the game does: correspondent placement (the bank's money at the other bank, not theirs here), credit to one bank, the dealer's limit and rate, and the three brokerage terms.

## Choices by default (the other course)
Lease size held (free: the case for it is the closest); $5,000 a person for a treasury service (hold it at one person, which would cap the whole desk at 100 customers).

## Checks
- New tests: over all 60 lines and ways, with teams at the least, 2, 7 and 500, each field at both ends passes the schema and is never cheaper or better than usual, measured apart from the form's rule; one step past is caught. Every `given` fact made better is caught.
- Vitest: all of web and config with launch, line-catalog, save and business-impact of sim, 1,755 of 1,756. The one (`host.test.ts`, "hands the forecast worker the game without its counties") ran past its 20 seconds with the machine at load 16; alone it passes. The launch and catalog files again on the final text: 989 of 989.
- Playwright (port 5181, beside B3's): launch and businesses 17 of 17, then launch 7 of 7 on the final text. New: too little is typed, the reason read, a second person moves the least.
- Types and eslint clean. Looked at: the terms step in both themes. Image: `B2b-look/terms-bounds.png`.
- Existing tests changed (all mine): `launch-terms-form.test.ts` and `start-business.test.tsx` (`fieldsOf` takes the proposal, new wording); `launch.spec.ts` (shares typed are now under the usual 60%).

## Files to bring over
New: `packages/config/src/launch-usual.ts`. Changed: `packages/config/src/{index,launch-fields,launch-terms}.ts`, `packages/config/data/ui/{launch-fields,launch-terms}.json`, `packages/sim/src/businesses/proposed-terms.ts`, `packages/sim/test/launch-terms-form.test.ts`, `apps/web/src/screens/businesses/{StartBusiness,TermFields}.tsx`, `launch-words.ts`, `apps/web/test/start-business.test.tsx`, `apps/web/e2e/launch.spec.ts`.

## The join with B3 (built in `scratchpad/side/join-bounds/denovo`; it replaces my merge notes)
- `handoverFields(terms, proposed)` carries the bounds, new `handoverFacts(terms)` the facts; `Orders.tsx` tells both and signs nothing that `beyondUsual` names. The list of facts is one component, `Facts` in `TermFields.tsx`, used by the launch too. The markers in `config/src/index.ts` are gone. No other screen of B3 draws terms from the form, and no text of it promised more. C1's files are untouched.
- Files changed for the join: `config/src/{index,launch-fields}.ts`, `Orders.tsx`, `TermFields.tsx`, `StartBusiness.tsx`, `sim/test/desk-terms.test.ts`, `e2e/active-businesses.spec.ts`.
- New tests: every line an outside company may run, both ends of each field and one step past (some of these the game never hands over, an adviser of the holding company's for one); in the browser, too low a payment and too high a share are refused at the field, with the reason. B3's own handover test has the new sentence.
- Checks: types and eslint clean. Vitest 1,461 of 1,461 (config, launch, desk-terms, business-orders and their neighbours). Playwright launch and active-businesses: 15 of 16, the one my new test, which tried to hand over a business the game does not; corrected, it passes. The two files were not run again whole after that edit of the test.
- Looked at: the handover of private banking, light theme (`B2b-look/handover-bounds.png`).

## For E2: the card terms on a running desk
Interest over prime (most), the share of business cards (most) and the yearly fee (a fact: none) are held at the usual at the launch. The order `issuePolicy` sets the same interest and fee later on a running card desk, and nothing holds them there: the game loses almost no customer for a dearer card (a $1,000 fee: 2 of 761 in 54 months), so an order could take at once what the launch refuses. Take the bounds from `fieldsOf(terms, proposed)`, tell the fee as a fact, and sign nothing `beyondUsual(terms, proposed)` names, with the case's terms carrying the new policy. The rule of the game itself stays (Phase 12).
