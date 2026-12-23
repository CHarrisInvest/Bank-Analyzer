# Unit A handoff, second builder — Stage 28. READY

Follows `a1-handoff.md`, which still holds except where this page differs. Rulings of `a-scope2.md` applied. Nothing committed, nothing re-pinned.

## Done
1. **Chart**: 1350, 4227, 4228, 7188, 7189 stand just before 2377; `syndications.test.ts` untouched and passing. `beforeUnderwriting` (`test/previous-books.ts`) removes them by place
   and throws if one is nonzero. `hash-bridge.mts`: all four old pins return (0276bf8ed27ce625, 577a22e89655d60d, fc170f0174f421b5, cd4a03b81043b99f). New hashes are a1's.
2. **`syndication-reconciliation.test.ts`**: 111 with a dated comment; 110 joins the refused versions.
3. **ID 33's subsidiary** needs municipal registration alone (3 months; first effective turn filed+9 for a build, as at the bank). Removed: FINRA filing and licence, net-capital test,
   $250k minimum, statutory capital in `profit.ts`, `underwriterCapital`, `netCapital` in the view. Config and authority texts say so; no figure in config changed value.
   - `Evidence.equity` is gone. `Evidence.capital` is the capital of the entity that signs, at its last close: the bank's total capital or the subsidiary's own equity (`capitalOf`). The same two
     house shares apply (25% an issue, 50% in all). Validation ties both to the closes.
   - Economic capital = target × RWA + operational share, like other BHC subsidiaries. The view has `capital` (what the limits are shares of).
   - `netCapital` stays in `capital-markets-book.ts` with its cent test. Nothing in `src` calls it: unit B does.
4. **9.17.4 does not apply** to ID 33: it protects a broker-dealer's net capital and segregation. The subsidiary may take a covered advance and distribute retained earnings while effective; it is
   formed with its setup at least. In a runoff it takes no order (ordinary). Suspended, it may be capitalized only while it owes operating costs (as the swap office).
5. **Tests added** (sim 45, config 5 in the new files): conversion to a partner for both entities, up to the new desk signing its 40% share; the subsidiary's runoff through discharge; arrears, cure and restart
   (each with reload and identical continuation); authority lost after signing through the real month runner (an exam report due that month, formal and consent, both entities);
   the subsidiary's equity limit at the cent through the runner; distribution and advance.
6. `design.md` updated (authority table, month order, books, defaults 9.28.4, .6, .11, .12).

## Choices to look at
- **Order inside 11a** (`game/month/business.ts`): a subsidiary's desk settles before entity orders, the bank's after them and after the loan trades, as before. Otherwise a distribution
  ordered with a mandate would take the cash the closing needs, and an advance would pledge cash the desk then spends. One generator and one issuer numbering serve both passes.
- **Funded pro forma of a subsidiary** is now cash, and unsold bonds within half of the equity it has left (the house limit again); it was net capital. If it fails, unsold bonds are cleared, as before.
- **Inherited fault, fixed in one place** (`entity-validation.ts`, the advance check): an advance to a subsidiary that owed income tax between two quarters stopped the game with "Invalid subsidiary
  books". `apply` pledges cash less that tax and the check did not deduct it. ID 33 can reach it now that it may borrow. From reading the code, any profitable subsidiary could reach it before; I reproduced it on ID 33 only.
  The check is unchanged where no tax is owed.
- a1's attribution check refused a month with an advance (its fee was missing): fixed in `profit.ts`.

## Evidence
- eslint on changed and new files 0. Typecheck config, sim, data-schema 0.
- Whole Vitest suite once on this code (`a2-all.log`): 3,580 passed, 2 failed of 3,582. The two are the golden hashes of `save.test.ts` and `economy-game.test.ts`, the only failures in those files. The requested neighbours
  also passed alone (`a2-g1.log`, `a2-g2.log`).
- 38 examples exit 0 (`cli-a2/`). 33 byte for byte; abl, brokerage, correspondent, ndfi and warehouse gain only zero rows of the new accounts and lines (`a2-cli-diff.py`).
- `pnpm sim:run --capital-markets-example` exits 0 (`a2-example.json`). Both desks together for 14 months, with a reload each month: identical (`a2-p7.mts`, a probe, not a permanent test).

## For unit B
- ID 32 brings back for its own line: the FINRA filing in `powers.schedule`, `netCapital` at signature and in the funded pro forma, statutory economic capital in `profit.ts` (as `brokerDealer`), and its own answer on 9.17.4
  (`settle.ts`, `entity-validation.ts`, `selectors.ts`, all keyed on `terms.wealth?.dealer` again). Key them on the line, not on `terms.underwriter`.
- `beforeUnderwriting` must go innermost in the chains of the golden tests at the re-pin.
- The example bench's company now has $9M in three contributions and a larger offering: with a quarter of its own equity it signs issues up to about $2M.

## Limits
- "Cash lost after signing" is still tested by calling the desk's own steps: with the new order no ordinary order can take that cash.
- A group capital pro forma is run before signing and not again after a subsidiary's closing. A subsidiary's leftover cash after a runoff stays in it: residual claims are for C.
- No timing was taken. The two pins of the supplied data were not checked.
