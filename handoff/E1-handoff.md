# Unit E1: treasury management, its nine services and safe boxes (paths under denovo/)
Built. No month, saved field, `SAVE_VERSION`, pin, saved sentence or digested file changed.

## Built
- **The desk's page**: price list of the nine services (where each stands, price for an item, its cost, a small customer's month, its last month, what it lacks with the way to mend it), terms in force beside those set and why a rule holds them back, twelve figures, trend, break-even, how it works. `DeskPolicy` stays as it was.
- **A service's own page**: its row of the list and the way to the desk, where its orders are given.
- **Network > Safe boxes** (new tab): boxes by branch, what a rent lets in time and leaves, the order for a branch, its withdrawal.
- Words in `packages/config/data/ui/families/treasury.json`.

| Order | Control | Refused when | Held by |
|---|---|---|---|
| treasury terms | Set its terms for clients: middle-market part, part that takes the services up, taken off the price, where cash is swept, part swept, over or under the overnight rate | not at work, no service yet, sweeps not at work, one signed already, told to close | sim, web, browser |
| treasury transfer | Hand its customers to another company | not winding down, no customers, some waiting, bills unpaid, cash still swept; too little cash (at the lock, told by `monthAhead`) | sim, web |
| treasury boxes | Network > Safe boxes: boxes, rent, who sets the rent | no full open branch, one signed already, nothing to give up | sim, web, browser |
| service (price, growth, people) | `DeskPolicy` | B3's | B3's |
| launch, close, hand over the business, money | B2b's and B3's panels | theirs | theirs; browser: closing |

Launch terms: the plain form and `laneText` already say all these lines' agreements hold; no form of their own is needed.

## What the brief asks and the game does not have
**No service has a price of its own.** The prices are the config's; the player moves them all together, by the desk's price and by what is taken off. So the table has no set-all or bulk edit: those two controls are it, and the page says so.

## New in the engine (reads only)
- Methods: `boxOffices`; `familyView` answers for the ten lines. Files `treasury-view.ts`, `service-view.ts`. No key added to or taken from a read model of the base commit.
- `editTreasury` gives a reason for each refusal, for cards, trust, wealth and agency handovers too (`clientsBusy`, `clientTermsBar`, `handoverBar`, `boxesBar`). 1,008 random orders over six kinds of desk by this engine and the base's: same answers, codes and game hashes.

## For the other units
`DeskOrders.tsx`, `use-family.ts`, `service-view.ts`; see `family-pattern.md`. No component named as shared was changed; `families.ts` by my lines alone. Lane B's families have their handover reasons already.

## Choices by default (the other course)
- **Customers who take the services up** are held at the usual 75% at most: more brought fees and cost nothing (answer 9).
- **Handing customers over** costs at least $100 a customer: the game takes $0. A first judgment, in the family's file.
- **Middle-market part** is free. In a run of 30 months on the worked example all of them against none brought about $159,000 more, but the desk ended with 23 customers in place of 178: it is paid in room. For Phase 12: it still looks too good.
- **Box rent** is free: a dearer rent lets fewer boxes, for about the same rent in all and a little less cost.
- Safe boxes stand under Network, since they are a branch's and of no line (a page under Businesses).

## Existing tests changed
None. `business-games.ts` gains `payments` and `dealerCompany`, with a row each. `capital-markets.spec.ts` opens the page of `muniDealerCompany`, as you asked; the tests of E10 name their view's type.

## Checks
- Vitest: family-treasury 8, treasury-management, -policies and refusals, 75 in all; web and config 376; family-capital-markets and withdraw-lines 19: all pass.
- Playwright: treasury-desk (2 new), capital-markets, operations 12 of 12. Types of web (which reads sim and config) and eslint on changed files: clean.
- Looked at: dark at 1440, the price list at 1280 and at 200% text in the light theme, Safe boxes in the dark theme.
- Not run: whole suites, `pnpm verify`, economy-game and save (no month touched), visual, deliberate errors, long random play.
- **The browser's invented data has no customers for a treasury desk**: fees, sweeps and the handover are shown by unit tests on `bin/treasury.ts`, not in the browser.

## Records needed
OWNER_DECISIONS rows for the choices; the design log. Committed screenshots: the Network screens gain a tab.
Seen and left: on this page "Working: No. Its own checks stopped it" stands where a service lacks what it needs (`words.ts`, being corrected by others); the price list names it.
Left: nothing of the unit.
