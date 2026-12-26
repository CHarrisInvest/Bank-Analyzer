# Unit E7: trust and wealth (paths under denovo/)
Lines trust, estate, custody, institutional, retirement, collective; networking, privateBanking, ria, advisory. Built. No month, saved field, `SAVE_VERSION`, pin, saved sentence or digested file changed.

## Built
- **Trust department's page**: client assets by kind of client, apart from the bank's own; what moved them (nine lines that add up); income, costs, trend, break-even; officer, next review, clients at risk, a bad year, funds, how long the agreement runs and what its end means; its services; how it works. **A service's page** shows its own clients and leads to the department, which has the orders.
- **Program's and advisers' pages**: the same, with the broker's share, advisers, what clients think of it, funds and models, the broker's own review where the agreement has one, and each service: whether it is offered or from which month, and what it came to.
- **Launch**: `TrustTerms`, `WealthTerms`: the plain fields and bounds, the eight services by their ticks, and what the people cost and can do at today's pay. Until now no screen signed those services; the Add-ons trees now lead there.
- Words in `ui/families/{clients,trust,wealth}.json`, figures by path.

| Order | Control | Refused or left when | Held by |
|---|---|---|---|
| service (price, growth, people) | `DeskPolicy` | B3's | B3's |
| service `brokerage` | Set the terms of its services: rate on cash, research, lent against securities | under the usual rate, outside bounds, closing, no such service; what a rule would run instead is told before signing | sim, web, browser |
| service `linkedDeposits` | Record what linked clients hold here | no sweep, nobody linked, recorded already, closing | sim, web, browser |
| `trustTransfer`, `wealthTransfer` | Hand its clients to a successor | lane A's `handoverBar`; and at the lock (people, systems, cash, a run), told by `monthAhead` | sim, web, browser |
| launch, close, hand over the business, money | B2b's, B3's panels | theirs | browser: launch and closing |

## New in the engine (reads only)
- `familyView` and `familyTeam` for the ten lines: `trust-view.ts`, `wealth-view.ts`, `client-months.ts`. `familyTeam` is handed the game and the markets (`family-views.ts`, one line of `loop.ts`). No key of a read model of the base commit added or taken.
- 900 random orders on five desks over 150 months, by this engine and the base's: same answers, codes and hashes, a reason for each of 669 refusals.

## Shared files changed (you were told)
- `config/src/launch-fields.ts`: a field may carry `elects: true`, a tick that puts a whole part into an agreement or leaves it out (`families/brokerage-services.ts` says which). `TermFields.tsx`, `launch-words.ts` and `add-on-words.ts`: one line each.
- `treasury.ts`, `DeskOrders.tsx`, `use-family.ts`, the CSS, `capital-markets.tsx` and its two tests are lane A's E1 versions word for word, but for `useFamilyTeam` (new `use-family-team.ts`) and its type in the tests.
- `test/fixture-data.ts`, `e2e/support.ts`, `business-saves.ts`: the option `clients`, which gives the invented counties clients for wealth, insurance, treasury and card sales; for games in `WITH_CLIENTS` alone.

## Choices by default (the other course)
- **How many clients take up a service** is a fact, 25% as C1 proposed (let the player claim more, which the game does not price).
- **Record of linked clients**: the figure is what the bank's own books show such a household to hold, and cannot be typed (typing $0 insures most and costs nothing).
- **Handing clients on** costs $300 a client, what the config pays for one sent by a lawyer (lane A took $100 a customer for treasury: the owner may want one rule). The game takes $0.
- The launch signs linked clients' holdings as $0 for the first month, as C1's proposal had it, and says so.
- A broker-dealer's form no longer shows "Lent against securities": the game lets no dealer offer those lines, so the field did nothing.
- "A bad year" uses the fall in shares of the economy's own adverse scenario.

## What a reader should know
- A program with any service makes the bank hire two advisers (about $35,000 a month), where a plain one hires nobody. The form says so. The line's study of break-even does not count them, which is said beside it.
- Model portfolios earn nothing in the game and cost $3,500 a month; the page says so. For Phase 12.
- **Left out**: selling annuities through the group's own agency (`annuity.agencyId`, `agency.annuities`). The game takes it at a launch; no form offers it.

## Afterwards ("E7, look")
"At no size it can reach" is right: the trust study adds the bank's common costs, some $38,000 a month in the game looked at, to own costs that are nearly covered. The line now says so in lane A's sentence, on the pages of E7, E8, E4 and processing.

## Existing tests changed
`add-ons.test.tsx`: a brokerage step leads into the launch, where it led to the catalog. Types alone in E10's tests. `business-games.ts` gains `fiduciary`, with a row.

## Checks
- Vitest: family-trust-wealth 22, trust-wealth 20, business-games, start-business, launch-terms-form, all of config, trust, wealth, brokerage, trust-renewal, save, economy-game, addon-trees, launch-ahead, withdraw-lines, business-refusals, health, performance, business-words, add-ons, host: all pass.
- Playwright: trust-wealth 5 (new); launch, add-ons, capital-markets, active-businesses 36 of 37 with four at once, the one (a five-year projection that ran late) passes alone.
- Types and eslint of the changed files: clean. Looked at: dark at 1440, light at 1280, 200% text.
- Not run: whole suites, `pnpm verify`, visual, deliberate errors in a copy.

The commit also holds the first reads and two launch fields of E8 (`agency-view.ts`, `agency.book`, `agency.alternate`), which that unit finishes and tests.

## Records needed
OWNER_DECISIONS rows for the choices; the design log. Committed screenshots: none beyond A1's.
