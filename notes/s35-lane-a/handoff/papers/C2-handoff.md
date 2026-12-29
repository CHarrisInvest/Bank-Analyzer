# Unit C2: partnerships (paths under /home/user/Bank-Analyzer/denovo)
Row C2.1 is built. No month, saved field, `SAVE_VERSION`, pin or digested file changed.

## Built
- **Read model** `packages/sim/src/businesses/partnerships.ts`, `engine.partnerships(state)` (also on `EngineApi`), one row shape for every family: companies, for what, share, until, the license's date, what follows its end, whether the line may be started again, renewal, earned, how a failure reaches it, down until, restart asked, an outside broker's review, storm cover. `contractsOf` is the one place that knows how each family keeps its dates. Beside the rows: `offers` (sponsor programs, lending partners) and `relied` (`shocks().suppliers` with what stops, what must be started again, what waits for it now, and what a failure would cost).
- Renewals and answers are tried on a copy by the engine. Their orders are drawn up in `packages/config/src/partner-orders.ts` (`renewAgreement`, `bidFor`, `renewProgram`, `declineProgram`), used by engine and screen alike.
- **Screen** Businesses > Partnerships (`Partnerships.tsx`, `partnership-words.ts`), address `?with=<key>`: offers, agreements (soonest end first), the one chosen in full beside them, companies the bank relies on. Words: `packages/config/data/ui/partnerships.json` (`src/partnerships-ui.ts`), figures by path. Four guidance topics: `partnerRenew`, `programBid`, `programDecline`, `programRenew`.
- **Signed here**: a longer agreement for merchant services, swaps, syndications, underwriting (municipal and investment bank), community development and securitization; a bid, a refusal and a renewal of a sponsor program. Each with projection, and withdrawn on the same page (`SignedOrders`, `Withdrawn`).
- **Not offered, since the engine has no order**: cards, vendors, brokers, carriers, trust, wealth, secured lending and correspondent agreements. The page says they cannot be renewed and what happens at the end.
- Led elsewhere: offers of lending partners to Lending > Programs; storm cover, `verify`, `reconcile` and `replace` to the business's page, with no control promised.

## Changed in the engine (same results)
- `lifecycle.ts`: `asksRestart`, and `startsAgain` cut out of `submitBusiness`. `platform` left out of that list: `discharged` is never true of a sponsor desk, so nothing changes. `shocks/suppliers.ts`: `costOf` exported as `failureCost`.
- **New keys in a read model the base commit has: none.** New engine method: `partnerships`.

## For later units
- **E3**: the bid on this tab states agency title, records and no linked balances as facts. A fuller bid, `verify`, `transfer` and `terminate` are yours. **E11**: storm cover is a row while in force, and nothing tells that it is missing. **E2, E9**: `reconcile`, `replace`. **F2**: `relied` is ready for the shocks view.
- Test games `partnered` and `providerDown` in `test/business-games.ts`. The latter is a real draw of the game's (seed `PROVIDER-<n>`); a change to when a line opens may need another seed.

## For the owner or coordinator
- **A sponsor bank, and the lines for cards, trust, wealth, treasury, home loans, servicing and guaranteed lending, can never be started a second time once closed** (inherited: `submitBusiness` and `discharged`). The page says so where an agreement cannot be renewed. For the sponsor lines it looks like an omission, since they stand in the first list and not in the second.
- `ui/launch-fields.json` tells every line to "renew it in time" of its agreement, and most lines have no renewal. Not touched (C1's builder has the file).

## Choices by default (the other course)
- Earned is what the whole business earned after tax, as on Active businesses, so two agreements of one business show the same figure (payouts to the partner, which the books mix with commissions).
- Loans through partners show no income, only what was lent: the game keeps none apart.
- Offers are those of partners. Community funds, municipal issuers, processing clients and parts of loans are customers' business, and stay with their families (list them all here).
- A renewal runs to at most 120 months from now, as the launch form does; 60 proposed.
- One row for a contract with several companies (trustee, rating agency, backup servicer).

## Existing tests changed
- `e2e/businesses.spec.ts`: the walk takes in the new tab. `config/test/guidance.test.ts`: four topics. `test/business-games.test.ts`: two rows.

## Checks run
- Typecheck of config, sim and web, and eslint on changed files: clean (after the withdrawal landed).
- Vitest: `partnerships.test.ts` 203 (all 60 lines by every way but a purchase; a row for each of the 23 families; every worked example at work: each renewal said open is taken at its first, proposed and last month, played and saved; ends and restarts beside the lines' own rules). All of web, config and ui 1,260 of 1,260. 36 neighbouring sim files 1,387 of 1,388: `economy-game` ran past its 30 seconds with three jobs on the machine. Again by itself with save, both partnerships files, business-games and config: 639 of 639. The first two runs were under way when the withdrawal landed; its own tests I did not run.
- Playwright: partnerships 5 of 5 (new); active-businesses, add-ons, businesses, interface 35 of 35.
- One reading: 25 to 28 ms in Node on the test games.
- Looked at: both themes at 1440; 1280; 200% text. After the last look: a darker ink on the chosen row, and one sentence more where a business is stopped.
- Not run: `pnpm verify`, the examples, visual, the other browser files, deliberate errors in a copy.

## Records needed
OWNER_DECISIONS rows for the choices and the lines that may be had once; the design log. Committed screenshots: none beyond A1's.
Left: nothing of the unit. Images: `/tmp/claude-0/s/549235183359/scratchpad/s35/C2-look/`.

# After reading: what the end of an agreement means, told before signing
- **One place**: `ending` on the three "How long the agreement runs" fields of `ui/launch-fields.json` (`renewed`, `again`, `once`) with its words in `endings`; the months are `agreementMonths` (60) and the new `onceMonths` (120) of `ui/launch-terms.json`. `endOf(terms)` in `config/src/launch-fields.ts` gives the field. `proposedTerms` reads it, so handovers follow too.
- **Renewed** (14 lines): merchant services, swaps, syndications, underwriting, securitization, community development. **Again** (11): secured lending, correspondent, leasing, agencies. **Once** (8): both card lines, trust, networking, private banking, both advisers, broker-dealer. The other 27 name no end in their terms: treasury and the add-ons, sponsor lines, home loans, servicing, guaranteed lending, insurer, title, processing.
- **Held to the engine** (`launch-terms-form.test.ts`): every line and way against `partnerships` (`contractsOf`) and `startsAgain`, with the month proposed. The list of lines is in the test.
- **Told** under the field, in its guidance and, for the last group, under "What signing does" with the date. **E1 to E12**: a form of your own must show `hintText(field)` (`launch-words.ts`) for this field.
- **Nothing else moves**: no study and no answer of the board or the reviews differs between 60 and 120 months, by a test over the 8 lines. A five-year projection of these lines no longer runs into the end of the agreement.
- **Title**: it wraps beside "Back to the list" in the catalog, the add-ons and partnerships (`.chosen > section > header` in `Businesses.module.css`).
- Tests of this stage changed: only additions, to `launch-terms-form`, `start-business` and `launch.spec.ts`.
- **Checks**: types of config, sim and web, and eslint clean (one error seen for a moment in `health.ts`, which D1 was editing). Vitest 2,083 of 2,083 (all of config; partnerships, launch, catalog, desk-terms, add-ons, business-games and their screens). Playwright: launch, partnerships and active-businesses 22 of 22. Looked at in the dark theme at 1440.
- The images in `C2-look/`: `renew-vault.png` is new, with `once-field.png` and `once-review.png`.
