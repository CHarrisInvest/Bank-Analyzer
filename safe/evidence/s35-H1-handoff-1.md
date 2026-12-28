# H1: journeys across the screens, interrupted writes and recovery (copy `side/h1`, under `denovo/`)
READY but for the group's money across Corporate, to be done on a newer copy now that F1b is joined. No file in packages/sim changed; no saved field, pin, month, budget or existing test weakened.

## Built
- `s35/H1-matrix.md`: every kind of route, refusal, mode, bulk edit, withdrawal, approval, exit and interruption, with the test that plays it and what that test does not do.
- `apps/web/e2e/journeys.spec.ts` (6): treasury management from the catalog to its approval, payment, work, closing, handing over and end, read on Businesses, Home, Partnerships, Performance, Health, Plan > Forecast, Reports, Risk > Applications and Delegation; its result one figure on all that tell it, set against the engine from the game's own file; a team hired away; a handover played through; a price asked and the month played; a bulk change taken back; an insurer its state takes over, played to its end.
- `apps/web/e2e/interrupted.spec.ts` (6): the engine stops as an order is signed (before it has it; with it done and the answer lost); a save that cannot be written; answers that come late; a projection asked for again; reloaded, imported, by the engine from the file and by the engine never saved: one hash after four months.
- `apps/web/e2e/wire.ts`: stops a worker at a call, or holds its answers and lets them through in any order. `takenOver` in `test/storm-games.ts`: storms drawn by the engine from its seed.

## Found and mended (screens and their words)
1. After the engine stopped, a screen that was being read replaced "Reload the page… The interrupted action was not saved" with a weaker sentence; and once that was closed, signing again did nothing and said nothing. Now the one sentence is said, each time (`state/game.ts`).
2. In the month after a business is paid for, Home said "None yet" and Active businesses a dash, where Performance, Health and Reports had −$10.0K. Now all have it (`rowsOf`).
3. A business that is over showed "Its last month closed" for ever, with zeros. Gone from its page.
4. A company its state has taken over: a next date of its license, "It was not open during that month", modes to choose under Delegation, and a license that simply runs out. Each says now what is so (`words.ts`, `home-words.ts`, `LineRules.tsx`, `home.json`).
5. Applications said a review is "to be filed" for a proposal that needs none (`risk-lines.json`).

## Found in packages/sim: NOT mended, for the coordinator
- **Plan > Forecast says of a business that closed months ago "it is winding down, and is not done by the end of this forecast".** Every service desk: it goes on being closed each month after its end, so `closeOf` never finds its last month (`forecast-lines.ts`). One that ends within the forecast is likely told the same: closed in the game `served`, seen five years ahead from month 60, `last` is null, and the game has it over after month 95. To show both: `BUSINESS_GAMES.refused` (treasury), `forecastView(...).lines.turns`: finished is true, `last` is null (scripts `h1w/over.mts`, `over2.mts`, put in `apps/web` and run with tsx). Mend: leave out the cases that are over, and for a service desk read `completed`. A read model alone. No test holds it: the first journey does not read Forecast at its end, and should once it is mended.
- The same cause: "Its figures" of a service desk that is over counts months for ever ("Its 7 months"), with zeros.
- Partnerships, of a company taken over: "The business is stopped", and "Then to be started again: Property and casualty insurer", though it never is (`partnerships.ts`: the stage and `asksRestart` do not read `seizedAt`). To show it: `takenOver`, one month played.
- Partnerships shows a dash in the month after the payment, where the others now have the setup cost (`resultOf` asks for a month at work).

## Checks
- Playwright: the 12 new, all passed; the late-answer test was then written over and `interrupted`, `recovery` and `save-list` passed on that text (16). Neighbours, with the journeys again: `active-businesses`, `businesses`, `home-delegation`, `family-corrections`, `risk-lines`, `journeys`, 51 of 51.
- Vitest: 1,018 of 1,018 (config; `health`, `business-orders`, `business-frame`, `businesses`, `recovery`, `client`, `forecast-client`, `restart-words`, `touched-screens`, `seized-frame`, `partnerships`, `home-words`, `family-news`, `insurer`, `desk-states`, `risk-lines`). Types and lint clean.
- Key lines undone: the guard of `useView`, that of `useProjection`, and `rowsOf`: each caught. The first mends of 1 were written after their tests had failed.
- Looked at, 1440 wide (`H1-look/`): Home in the first month in both themes; the page of a company taken over and the engine’s message in the light one; Delegation in the dark one. Not looked at: 200% text.
- Existing test changed: `seized-frame.test.tsx`, three assertions added.
- Not run: whole suites, visual, `pnpm verify`.

## Left
- The group's money across Corporate > Structure: in `journeys.spec.ts`, beside `sameEverywhere`, on the game `desks`.
- No browser test plays the month in which a review is refused (the engine's does; the browser opens a game in which it was), nor a desk built by the bank from launch to work.
- Committed screenshots that differ through H1 alone: none known.
