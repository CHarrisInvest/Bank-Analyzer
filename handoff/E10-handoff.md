# Unit E10: capital markets (paths under denovo/)
Lines muniDealer, muniDealerCompany, investmentBank. Rows E.1 and E10.1 are built. No month, saved field, `SAVE_VERSION`, pin, saved sentence or digested file changed.

## Built
- **Launch**: `UnderwritingTerms` in the launch's slot: the plain fields with their bounds and the agreement's end (`TermFields`, `hintText`), and under them what the team costs a month, what it can carry and its limits. `beyondUsual` is asked by `StartBusiness` as before.
- **The desk's page**: work clients offer, what it holds, sales of companies in hand with their chance, ten figures (last month, twelve months, how each is reckoned), a trend with its table, dry and booming months, break-even, people, limits, net capital, agreement, how it works.
- **E10.1**: the words of `BANKING` and `underwritingView` are in `packages/config/data/ui/families/capital-markets.json`, figures by path. The engine's `guidance` is these in a row, on the figures of its own config.

| Order | Control | Refused or left when | Held by |
|---|---|---|---|
| takes | Take on work: a tick for each client | stopped, winding down, one signed already, client gone, kind not allowed (refused); team, capital, cash, net capital (left, told before signing) | sim and web tests, browser |
| takes or clear with an exception | "Its rule signs nothing beside this" | as above | sim |
| clear | Sell what it holds | no longer held | sim, browser |
| policy | Set its terms: who decides, largest issue, most held, least fee, revenue bonds, shares, placements and advice, team's time, review | a figure outside its bounds; a rule in the month staffing is taken by hand | web, browser |
| policy as an exception | Sign nothing | as above | web, browser |
| renew | the link to its row in Partnerships, where C2 signs it | other firm, no longer than now | sim; C2's browser test signs a renewal |
| close, hand over, ask a price, restart, money | B2b's and B3's panels | theirs | browser: closing |

"Left" is the game's own rule: an order may be signed and part of it left at the month's lock. The screen now says so beforehand, by playing the month on a copy.

## New in the engine (reads only)
- Methods: `familyView`, `familyTeam`, `monthAhead` (10.9 ms in Node on one bank). Files `family-views.ts`, `capital-markets-view.ts`.
- **Keys of the base commit's read models: none added or taken.** Changed values: `cases[].underwriting.guidance` and `banking.guidance` (new wording, from config); `standing.close.people` of these lines counts people, where it counted teams ("1 person" for three).
- `submitUnderwriting` gives a reason for each refusal. 960 random orders over four desks by this engine and the base's: same answers, codes and game hashes.

## What in the frame did not fit, and was mended
1. No slot for a family's own orders: `FAMILY_ORDERS`; "Who decides on it" gives way to it. `FamilyProps` has `now`.
2. No form for a desk of one order a month (eight kinds of desk): `MonthOrder.tsx`, `useMonthAhead`.
3. The monthly order stood under everything: where a family has one, "Orders for this business" moves to the right column.
4. Figures and trends: `FamilyFigures.tsx`. Guidance topics in the family's own file, not in `ui/guidance.json`.
5. `walkSection` could not walk a business's page: `walkPage`, cut out of it, same checks.

## Choices by default (the other course)
- Renewal is linked, not repeated on the page (a second form for one order).
- While it winds down the page offers no order, though the game would take `clear`: everything is sold then anyway (offer it).
- Going on with a drafted order asks first, as with terms (B3's one-off orders do not ask).
- A dry month is under 75% of an ordinary one and a booming one over 125%: a first judgment, for the words alone (other bands).
- The outside dealer's share stays held at the usual, as the owner decided.

## Existing tests changed
None in what they assert. `business-games.ts` gains `mandates` and `bankers`, and `business-games.test.ts` a row for each. `e2e/support.ts`: item 5.

## Checks, on the final code unless said
- Vitest: family-capital-markets 13, restart 35, standing and edges 11, exits and guards 54, six web and config files 1,007: all pass. On the first commit, before the screens: save with its pins, views, authority and refusals 79; config and desk-terms 288; host and business-words 324.
- Playwright: capital-markets (5 new) and partnerships 10 of 10; businesses, launch, active-businesses, interface 48 of 48.
- Types of config, sim and web, and eslint on the changed files: clean.
- Looked at: dark and light at 1440, terms at 1280, light at 200% text.
- Not run: whole suites, `pnpm verify`, economy-game, withdraw files, other browser files, visual, deliberate errors in a copy, long random play. The company of the holding company (`muniDealerCompany`) was not opened in the browser: its words and orders are held by unit tests.

## Records needed
OWNER_DECISIONS rows for the choices; STATUS item 13, the capital markets part, closed; the design log. Committed screenshots: none beyond A1's.
Left: nothing of the unit. In the two images of `E10-look/` the page's top bar is out of view: that is how they were taken, not the screen.
