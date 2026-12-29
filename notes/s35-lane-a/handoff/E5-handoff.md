# Unit E5: fund finance, asset-based lending, mortgage warehouse (paths under denovo/)
Built, in one shape for the three. No month, saved field, `SAVE_VERSION`, pin, saved sentence or digested file changed.

## Built
- **Each borrower's line**: where it stands (what is wrong first), what stands behind it, drawn, limit, what its collateral carries, what is drawn over that, its end, the fund house.
- **Limits**: largest line, advance rates, the most promised to one house or borrower and to all beside what capital allows, whether lines can be opened, who serves them.
- **Figures** (drawn, room under the collateral, behind, draws and repayments, visits, losses), trend, break-even, how it works.
- **Orders for its borrowers**: one table, one order for each borrower, a button that gives the same order to all, a sentence of what is drafted, and what the coming month would turn down of the renewals (`useMonthAhead`). All are signed as the one order a month the game takes.
- Launch: the plain form carries every term of these lines. Words in `packages/config/data/ui/families/files.json`.

| On the page | Engine order | Open when | Held by |
|---|---|---|---|
| Renew its line | `renew` | the month it ends | sim, web |
| Have a shortfall repaid | `cure` | more is drawn than its collateral carries and its investors were called on for | sim |
| Look at its books (asset-based) | `review` | at any time | sim, browser |
| Call on its investors (funds) | `normal` with `call` | something drawn is not called for yet | sim |
| Sell what it left | `liquidate` | it failed and its claim stands | sim, web |
| Release a draw | `discharge` | it failed with a draw waiting | sim |
| Hand its service over | `successor` | winding down, borrowers left | sim, browser |

## The sale of what a failed borrower left
- Order `liquidate`, filled in at the claim less the usual loss of such a loan (`credit.lgd`: 10% funds, 45% finance companies, 25% asset-based). The game would have taken any sum up to the whole claim, held only to what the collateral supports. The sum, what was owed and what is lost for good are told before signing.
- Played to the end of a closing for the three desks: with these orders each is done; without them the first two stand open for good. The game sells a failed mortgage company's home loans itself.

## The owner's answer 3
Not offered, since the last close does not show them: `missed`, `failed`, `withdraw`, `hold`, `delay`, `ineligible`, `excluded`, `delayed`, `defaults`, `sponsors`, `amount`, `enforceable`, and the collateral reports. A warehouse `cure` needs a late loan, which arises from such a notice alone.

## Changed since E3, as you asked
- Cards page, three commits marked "E2, look". (1) The break-even is right: it counts common costs and what money costs, which the panel leaves out, and the line now says so on every service desk (`FamilyFigures.tsx`). (2) The cost of a customer is over all won, with how many came because of it. (3) The credit tier is chosen by name, at the launch too.
- `clients.spec.ts` with lane B's three files of e1885377, taken as they are (`walkPage` is there): fees, sweeps and handover of treasury management; both merchant companies opened, one handed over. My `business-games.ts` and its test carry lane B's lines for `WITH_CLIENTS` and `marketAssets(clients)`: join by keeping both names in the set.
- E3: a client-bank desk with a failed bank does finish closing, with and without a draw waiting (test).

## Engine (reads only)
- `files-view.ts`; `familyView` answers for the three lines. Reasons: `ndfiBar`, `ablBar`, `warehouseBar`, `filesWhy`. 576 random orders, 192 to each desk over eight months, by this engine and the base's: same answers, codes and hashes, a reason each time.
- Costs, and interest with fees, agree with the line's accounts to within two cents (test).

## Choices by default (the other course)
- A shortfall is repaid when asked for, as the engine has it (leave the order out). Of funds it is offered only for what their investors were not called on for: in play it brought nothing more otherwise.
- The sums are never typed (let the player ask for less).

## Checks
- Vitest: family-files 17, files 6, the three desks' own files and corrections, business-refusals, families of E1 to E3, launch-terms-form, start-business, health, performance, business-games, config: pass. Playwright: files 2 and clients 2 (new), launch, cards, capital-markets, treasury-desk: pass. Types of config, sim, web and eslint: clean.
- Looked at: asset-based lending dark at 1440, light at 1280, at 200% text; own cards dark.
- Not run: whole suites, `pnpm verify`, save and economy-game, withdraw files, visual, deliberate errors, long random play.
- The invented counties have no funds and no mortgage companies: those two pages are seen empty in the browser, and their borrowers are shown by unit tests only. So are a renewal, a shortfall and a failure.

## Records needed
OWNER_DECISIONS rows for the choices and the sale; the design log. Committed screenshots: none beyond A1's.
Left: nothing of the unit.
