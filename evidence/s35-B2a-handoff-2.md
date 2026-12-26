# Unit B2a: withdrawing an order signed this month (paths under /home/user/Bank-Analyzer/denovo)
Row B2.2 is built: every order for a business or the group's money can be withdrawn until the month is played. The owner chose course A. No saved field, `SAVE_VERSION`, pin or month changed. **State: in `/tmp/claude-0/s/549235183359/scratchpad/side/review-b2a/denovo`, after the first correction round and course A**; the main tree has neither yet.

## How it works (`packages/sim/src/businesses/withdraw.ts`)
- `engine.signedOrders(state)`: each order signed for the month to be played: `{ key, action, id, line, patch, why }`; `why` says it cannot be withdrawn. `engine.withdraw(state, { key, action, id })`: `{ ok, issues, first? }`; `first` is the order to withdraw before it.
- **"Signed this month" is read from the state alone**, by each order's own date (`pending.month`, `changed`, `signed`, `offer.month`, `relicensing.filed`, a case's `pending`), so a save between signing and withdrawing answers alike.
- The order and its board minute are taken out. What signing replaced is kept until the lock as a row of `state.changes` (`packages/sim/src/game/kept.ts`) and put back, and the row goes.
- **What stands on it**: the month's other orders are signed again on a copy that has none, those that close a desk last. Reached what is left: withdrawn. Not reached, but reached with this order among them: refused, naming the one the bank would not take. Neither: refused without a name. A proposal always waits for a later number of the month. Last, the checks a save is opened by must pass (`gameProblem` in `save/save.ts`).

| Order | Taken back by |
|---|---|
| launch, raise to the next step, hand to a partner | case, its number, its minute, and the close of the old desk that goes with it. Only the last proposal of the month: a later one has its number from it (refused, naming it) |
| renew, restart | pending, its minute; consent and vote from the board's earlier minute |
| cancel, close | pending |
| ask a price | the price asked before, or none (kept row) |
| new license | the filing and its minute |
| company money | one order of a batch or all; its minute; the group's books too where only this month's orders opened them |
| swaps, syndications, underwriting, insurer, community, titleCompany, dataServices, securitization, lease, sba, servicing, mortgage, allocation | the pending order |
| agency, trust, wealth, card and treasury transfers, treasury client terms | the transfer; the terms and date before (kept row) |
| boxes | the contract before, in its place in the list, or none (kept row) |
| service | everything signed this month for that desk, as one order: its first terms of the month (kept row), its orders for files gone |

## What cannot be withdrawn, and why
- Anything played. An order another stands on, until that one is withdrawn (named).
- An order that replaced something, in a game saved in an open month by an earlier build: it has no row. Refused with the reason; service terms alone are not listed there, since nothing shows them.
- An order of a game whose save would not open anyway (some test benches alter a state by hand).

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
- (first hand-in; the later figures are at the foot) Vitest: `withdraw.test.ts` 23, `withdraw-lines.test.ts` 5, `withdraw-random.test.ts` 2, all pass (about 2.5 minutes here in all). Alone, beside another both ways round, saved and loaded, each against the game that never signed it; then played (after each alone and one pair of each).
- The random test at 200 runs a game in a copy: 706 orders, every one exact or refused for cause.
- In a copy, every order signed by 49 existing test files was withdrawn at once: about 3,500 exact (some files ran twice), 104 refused as above. One differed because it was the desk's second edit of the month (they go together); 5 were the unlisted kind.
- (first hand-in) 13 deliberate errors in a copy: 11 caught. The other two are the two nets for what stands on an order (signing again; asking the whole month): each alone covers the other, and with both out the test fails.
- Neighbours (save with its pinned game, business-*, line-catalog, entity-books, agency, desk-orders, orders-one-purse, all of config, web and ui): 1,114 of 1,114. Typecheck of config, sim, ui, web and eslint on changed files: clean.
- Playwright: businesses and game, 24 of 24 (2 new: withdraw by keyboard, then staffing it had barred; two proposals, refusal, reload, a month played).
- **No screen signs a business order yet**, so the browser tests open games with orders signed by the engine. Signing and withdrawing by screens alone is B2b's to prove.
- Looked at: page and question in both themes, Changes dialog and refusal at 1440, 200% text at 1280.
- Not run: `pnpm verify`, `economy-game.test.ts`, the other browser files, visual.

Existing tests changed: none. `test/business-games.ts` has a new game, `proposing`.

## Records needed
OWNER_DECISIONS rows for the choices and for course A (the owner, 26 December 2026); the design log. Committed screenshots: none beyond A1's, but for any of the Changes dialog (its description has a sentence more).

## After the review
**First correction round** (tested by itself before course A: 42 of 42 withdraw tests)
1. *A withdrawal that left a broken game.* (a) A later number of the month always holds an earlier proposal, by rule. (b) The old reckoning compared two copies that might both miss the month; it is gone. Now the game left must be one the player could have reached, or the withdrawal is refused. (c) `withdraw-hosts.test.ts`: a service, its host closed or handed over, and an unrelated proposal or a second service, in every order of signing; each saved, loaded, some played; all taken back by the engine's advice to the opening game. The closing is now always withdrawable. `withdraw-random.test.ts` has a third game, treasury with its services; the old code fails it within 8 tries. Seven of the new tests fail on the old code.
2. *The page that went with its proposal.* `SignedOrders` takes `onWithdrawn(text, order)`; `Withdrawn` (same file) says it, takes the focus and holds the links. `BusinessPage` shows it, with the way to the desk that goes on after a handover. Two browser tests by keyboard.
3. No row for an order nobody signed: a row exists only where something was signed (course A). Tested.
4. The Changes dialog promises only what is now true.
5. A refusal without a name says "It cannot be shown that the other orders of the month would stand without it, so it stands too." Never met in random play.
6. A forecast's copy: its rows travel with it. A renewal or restart there, without the board's record, is refused.

**Course A** (`withdraw-kept.test.ts`, 17 tests)
- A row: `control` `kept.service|desk|boxes|offer.<number>`, `to` the old value as JSON. Written in one place, `keep()`, called once in `submitDecisions`. **Whoever reads `state.changes` between months reads `monthChanges(state)`**; a test holds the list of files that touch the raw one.
- The four conditions: a later or simultaneous change of who decides is applied to the kept value (five kinds, four changes, before, after and with); box places (three offices, four orders of signing); the first value is kept; an earlier build's save is refused with the reason.
- Views, digest, wholesale view and a forecast are the same with and without the row; the month played with it and without it gives the same hash. A save with an altered or doubled row is refused.
- Dropped: `standingBefore`, `known`, the reading of the log. The rows are written for every transfer and price too, not only where an old value existed: one rule, so those orders also change the open month's hash.

**For the launch screens (B2b)**: a panel that goes with the withdrawn launch must take `onWithdrawn` and show `<Withdrawn text={text}>…links…</Withdrawn>`, or focus and message are lost. Pass an order of `signedOrders` as it comes.

**Checks after both**: withdraw files 58 of 58 (about 10 minutes on this loaded machine, one process); save and economy-game with their pins untouched, policies, automation, desk-policy-by-hand, host, businesses, order-words 199 of 199; before course A, config, web and neighbours 1,006 of 1,006; browser `businesses` 12 of 12; typecheck of sim and web, eslint on changed files clean. The reviewer's own comparison (`review-hook.ts`, in a copy): 2,156 withdrawals from random months of 11 banks and from every order of 21 test files: 1,901 exact, 1,902 saved and opened again, 858 played alike, the rest refused, naming the order to withdraw first, but for 11. No broken game. Those 11 are states the test benches had altered by hand (ten tried: their saves would not open; the eleventh, in wealth.test.ts, is the bench of one of the ten). Its other lines are rows for orders the bench had signed before the recorder began.
My own tests changed because the behavior did: the refusals of the five kinds in `withdraw.test.ts` and two in `withdraw-hosts.test.ts` now show the order going back. No inherited test changed.
Not run: `pnpm verify`, visual, other browser files.
Images: `/tmp/claude-0/s/549235183359/scratchpad/s35/B2a-look/`.
