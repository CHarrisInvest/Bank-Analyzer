# How a family is built, with E10 (capital markets) as the example (paths under denovo/)
## A family's own files (no other lane touches them)
| File | What is in it |
|---|---|
| `packages/config/data/ui/families/<family>.json` | Every word of the family: how it works, its orders, guidance topics, figures, notes. A figure a config file holds is `{percent:capitalMarkets.limits.issue}` |
| `packages/config/src/families/<family>-ui.ts` | Its schema; `fillWords(file, parsed, config)` writes the figures in; `...UiFrom(config)` for the test that a changed figure changes the text. A topic is `familyTopicSchema`: label, what, affects, risks, peers |
| `packages/sim/src/businesses/<family>-view.ts` | A read model `{ family: '<family>', ... }`: customers, holdings, limits, 24 months, `policy`, `handed` by mode, `closed` (why no order can be signed), and what a launch's team costs |
| `apps/web/src/screens/businesses/family/<family>-words.ts` | Pure: drafts to orders, verdicts, figure rows, notes |
| `apps/web/src/screens/businesses/family/<family>.tsx` | `...Orders`, `...Panels`, `...Terms` |
| `packages/sim/test/family-<family>.test.ts`, `apps/web/test/<family>.test.tsx`, `apps/web/e2e/<family>.spec.ts` | Its tests |

## The slots (`screens/businesses/families.ts`, one line in each)
- `FAMILY_ORDERS[line]`: the desk's own orders and who decides. It takes the place of "Who decides on it", stands under the first panels, and is not drawn once the business is over. A service desk keeps `DeskPolicy`: it is drawn over this slot.
- `FAMILY_PANELS[line]`: what it does and its figures. Drawn at every stage: return null while `familyView` is null (not set up), and leave out what has no sense once it is over.
- `FAMILY_TERMS[line]`: the agreement of a launch. Keep `<TermFields {...props} />` (it carries the bounds and the end of the agreement) and add under it; change terms through `props.set` alone. The way in (`route.*`) stays the plain form. A part of the terms a bank may leave out is a field marked `optional` in `ui/launch-fields.json` (E2: a partner's name on the card, a takeover). A running desk that sets the launch's own terms again uses the same fields: `drawUp(proposed, changes, now, from)`, with the terms in force as `from` (E2, `CreditTerms`).

## Orders
- **One order a month** (syndications, swaps, securitization, community, insurer, title, processing): `MonthOrder`. Hand it `closed`, the kinds, the chosen kind's topic, the order without its month, a problem, the button's words, `onReset`. It does the projection, signing, focus and "Signed for ...". `SignedOrders` on the page withdraws.
- **Service desks** (treasury, cards, merchant, programs, client banks, lines of credit, trust, wealth, agencies): `DeskPolicy` stays, and `DeskOrders` (E1, `family/treasury.tsx`) goes in `FAMILY_ORDERS`: each order opens under its name with its words, the topic of the control in focus, your form and `SignOrder`; those with a `closed` reason stand under them. No second guidance panel on the page. The months every service desk has alike: `serviceMonth` in `sim/src/businesses/service-view.ts`.
- **Handing customers over** (`treasury`, `cardTransfer`, `agencyTransfer`, `trustTransfer`, `wealthTransfer`): the reasons are `clientsBusy` and `handoverBar` in `treasury.ts`; `usualHandover` holds the sum paid at what is usual, a figure of the family's own file. The form is `HandoverForm`; a sum typed is read by `readSum` beside it.
- **What the month would do**: `useMonthAhead(id, order)` plays the coming month on a copy: `month.<family>` is the desk's close with what is taken and left. Ask it with `null` for what stands. Use it wherever the game accepts an order and may still leave part of it. Prove it: signed, played, compared, 16 months.
- **Reasons**: in the family's `submit...`, `firstOf` over the old checks in the old order, `refused(control, reason)`. A word of the engine's (`refusals` or `reasons` in `ui/businesses.json`) or a plain sentence. Prove by random orders on the base commit and on yours: same answers and hashes, a reason each time.
- A mode a rule cannot take this month: `deskTerms().takes.mode`. Terms on a change of mode start from `handed[mode]`.

## The view on the screen
`useFamily('<family>', id)` narrows it. In a test: `need(engine.familyView(s, id)) as TreasuryView`.

## Figures
`FiguresPanel` (the panel with its table), or `FigureTable` alone (last month, twelve months, how reckoned, from what), and `FamilyTrend` (its table is in the chart). A service desk's rows are made with `rowsOf` (`family/rows.ts`), which names and explains each from the family's words. A wide table of files: `TableScroll` inside `<div className={styles.family}>`. Break-even: `engine.breakEvens()` with `distanceShort`. Clients keep the number the change list gives them.

## People
`standing.close.people` reads `seats`. If your desk's seats are teams, add your line to `TEAMS` in `sim/src/businesses/standing.ts`.

## Shared files, and keeping out of each other's way
Add lines of your own; never reorder, reformat or reword another's. At a join keep both sides.
| File | You add |
|---|---|
| `config/src/index.ts` | one export line |
| `sim/src/businesses/family-views.ts` | an import, a member of `FamilyView` (and `FamilyTeam`), your lines in `DETAILS` and `TEAMS` |
| `sim/src/index.ts` | one line of types |
| `web/.../families.ts` | an import, a line in each slot |
| `web/test/business-games.ts`, `business-games.test.ts` | a game at the end, a row |
| `ui/businesses.json`, `ui/launch-fields.json`, `ui/business-orders.json`, `test/business-sentences.ts` | entries of your own lines only |
No change is needed in `loop.ts`, `api.ts`, `host.ts`, `guidance.json`, `BusinessPage.tsx`, `StartBusiness.tsx`. A change to a shared component (`MonthOrder`, `FamilyFigures`, `standing.ts` beyond its table) is told to the coordinator first.

## Tests to copy
Words plain at every month from the opening to the last; each draft at its lowest, usual and highest passes the schema and is taken; the view equals the desk's record; `walkPage(page, name, true)` for each kind of order; one journey: draft, a limit passed, sign, withdraw, sign, play, the change list, close. After signing wait for the focused line before Continue. Look at both themes, 1280 and 200% text.
