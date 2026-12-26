# Unit B2a: withdrawing an order signed this month (paths under /home/user/Bank-Analyzer/denovo)
Row B2.2 is built for every order the saved state can restore to the bit. It cannot for five kinds of standing terms: those are refused with the reason. **One decision is open (section "Decide").** No saved field, `SAVE_VERSION`, pin or month changed; nobody who does not withdraw is touched.

## How it works (`packages/sim/src/businesses/withdraw.ts`)
- `engine.signedOrders(state)`: each order signed for the month to be played: `{ key, action, id, line, patch, why }`; `why` says it cannot be withdrawn. `engine.withdraw(state, { key, action, id })`: `{ ok, issues, first? }`; `first` is the order to withdraw before it.
- **"Signed this month" is read from the state alone**, by each order's own date (`pending.month`, `changed`, `signed`, `offer.month`, `relicensing.filed`, a case's `pending`), so a save between signing and withdrawing answers alike.
- The order and its board minute are taken out, and what signing overwrote is put back only where the books prove it.
- **What stands on it**: the month's other orders are signed again on a copy, once with this order and once without. The first the bank refuses, or makes something else of, is named. Then the whole month is asked whether it still holds (`undone`, `undoes`, `servicesConflict`, `unsettled`). No list of pairs.

| Order | Taken back by |
|---|---|
| launch, raise to the next step, hand to a partner | case, its number, its minute, and the close of the old desk that goes with it. Only the last proposal of the month: a later one has its number from it (refused, naming it) |
| renew, restart | pending, its minute; consent and vote from the board's earlier minute |
| cancel, close | pending |
| ask a price | the price, unless one was asked in an earlier month |
| new license | the filing and its minute |
| company money | one order of a batch or all; its minute; the group's books too where only this month's orders opened them |
| swaps, syndications, underwriting, insurer, community, titleCompany, dataServices, securitization, lease, sba, servicing, mortgage, allocation | the pending order |
| agency, trust, wealth, card and treasury transfers | the transfer; the date of an earlier refused one from the log |
| boxes | an office's first contract |
| service | everything signed this month for that desk, terms and files together, as one order |

## What cannot be withdrawn, and why
Signing overwrites these, and nothing saved holds the old value: (1) treasury client terms, always; a treasury transfer where such terms were ever set; (2) boxes of an office that had some; (3) a price asked over an older one (its share is lost); (4) service terms where the desk has a mode of its own, an exact number of people, or ran brokerage or card terms under a rule, or first sets a sum for search; (5) anything played.
In (4) a file order signed on such a desk is refused with it. **A change of brokerage or card terms run by a rule, or a first sum for search, signed with nothing else there, is not even listed**: the state does not show it was signed.
Service terms can be set again by hand that month. The others cost the month.

## Decide (I built none of these: each touches what a save holds)
- **A, recommended**: on signing one of the five, keep the old value as a row of `state.changes`, a list that is saved now and rebuilt at every lock. No new field or version, months identical; but the open month's hash after such an order differs from today's, and the change list must skip the row.
- B: the same rows in the save's header, outside the hash. No state changes; the file's header gains an optional field.
- C: leave the refusals.

## Screens
- `components/SignedOrders.tsx`: panel "Signed for August 2026", in the Changes dialog (all) and on the business page (`business={id}`), hidden when empty. Withdraw opens "Withdraw this order?", says what goes, "Keep the order" / "Withdraw the order". A refusal is shown there, naming the order to withdraw first. Focus returns to the button, or to the line "Withdrawn. ...".
- **For the launch screens (B2b)**: put `<SignedOrders business={id} />` where the signed launch is told; `id` is `businesses.next` before signing. Or call `useGame().withdraw(order)`: it answers null if the engine did not, and never opens the problem dialog. Nothing else is needed.
- Words: `apps/web/src/order-words.ts` (`orderText`, `withdrawalText`), texts in `orders` of `ui/businesses.json`. A new part of a family's order needs a word in `orders.parts` (a test fails without it).
- `Dialog` (packages/ui) takes `returnTo`, for a dialog whose opener goes with what was done.

## Default choices (the other course)
- An earlier launch waits for the later (renumber the later one, which changes its papers).
- A month's service edits of one desk go together (one by one: nothing separates them).
- Overhead's sharing is included. Dividends, stock, filings and offices are not (corporate, outside the brief).

## Checks run
- Vitest: `withdraw.test.ts` 23, `withdraw-lines.test.ts` 5, `withdraw-random.test.ts` 2, all pass (about 2.5 minutes here in all). Alone, beside another both ways round, saved and loaded, each against the game that never signed it; then played (after each alone and one pair of each).
- The random test at 200 runs a game in a copy: 706 orders, every one exact or refused for cause.
- In a copy, every order signed by 49 existing test files was withdrawn at once: about 3,500 exact (some files ran twice), 104 refused as above. One differed because it was the desk's second edit of the month (they go together); 5 were the unlisted kind.
- 13 deliberate errors in a copy: 11 caught. The other two are the two nets for what stands on an order (signing again; asking the whole month): each alone covers the other, and with both out the test fails.
- Neighbours (save with its pinned game, business-*, line-catalog, entity-books, agency, desk-orders, orders-one-purse, all of config, web and ui): 1,114 of 1,114. Typecheck of config, sim, ui, web and eslint on changed files: clean.
- Playwright: businesses and game, 24 of 24 (2 new: withdraw by keyboard, then staffing it had barred; two proposals, refusal, reload, a month played).
- **No screen signs a business order yet**, so the browser tests open games with orders signed by the engine. Signing and withdrawing by screens alone is B2b's to prove.
- Looked at: page and question in both themes, Changes dialog and refusal at 1440, 200% text at 1280.
- Not run: `pnpm verify`, `economy-game.test.ts`, the other browser files, visual.

Existing tests changed: none. `test/business-games.ts` has a new game, `proposing`.

## Records needed
OWNER_DECISIONS rows for the choices and the open decision; the design log. Committed screenshots: none beyond A1's, but for any of the Changes dialog (its description has a sentence more).

Left: the decision above. Images: `/tmp/claude-0/s/549235183359/scratchpad/s35/B2a-look/`.
