# H1: journeys across the screens, interrupted writes and recovery
First part joined before. **This is the second, in the copy `side/h1b` (measured from tree 8e2525f0), under `denovo/`.** No month, forecast figure, saved field, refusal or pin changed. No existing test weakened. The matrix, `s35/H1-matrix.md`, is up to date.

## Read models mended (packages/sim)
1. **Forecast** (`forecast-lines.ts`): a business that is over is left out, and one that ends on the way is told its month, for every kind of desk. A projected row (`projectedBusinesses`) has `over: true` once nothing of it is left: a new key, on such rows alone.
2. **"Its figures"** (`family-views.ts`, `asLeft`; `endedIn` in `companies.ts`): they stop at the desk's last month.
3. **Partnerships**, of a company its state has taken over: "Ending", no renewal, never "then to be started again".
4. **Partnerships** has the result of the month a business is paid for, as the others have.
- Held by `packages/sim/test/over-in-views.test.ts` (42): 19 desks of the bank's and 21 companies told to close and played to their end; the month told the month before is the one that came. Left out: guaranteed lending, whose loans run past 90 months.

## Found and mended on the way (screens)
- **Risk > Applications showed a filing's cost a hundred times too small** ($250 for $25,000): the cost of a review is kept in dollars (`LineRules.tsx`).
- **Corporate > Structure lost what it had just said**, and the focus: every change of the game took the page away and drew it anew, so "Signed for…" and "Withdrawn…" were never seen. It stays now, keeps its last figures until the next are read, and puts away its own forms (`Workspace.tsx`, `Group.tsx`, `useKept` in `use-ask.ts`). The other pages of Corporate begin anew as before.

## New in the browser (`journeys.spec.ts`, now 9)
- The first journey reads Plan > Forecast at its end too.
- **The group's money**, on the game `group`, which has a company of the bank's at work and one formed and never set up: capital for two in one signing; terms that would undo one of them refused, by its name; both withdrawn, with the hash of the game that never signed; paid; a loan of the bank's and its return; money home. The sums agree on Structure, the pages, Home's alerts and Reports by each company's own books. Home and Performance show results, not capital: those are compared as results.
- **A review refused in its month**: new game `answering`, five lines proposed at once, the engine's own draw.
- **A desk the bank builds itself**, by the test of the hired team: it adds the wait for people looked for.
- The company taken over reads Partnerships too.

## Checks
- `save` and `economy-game` by themselves: 34 of 34, no pin moved.
- Vitest, in parts, all passing on the final text: every family's tests in the simulation and the app, partnerships, impact, standing, launch, exits, risk, corporate, group money, health, performance, and the games of the browser. A first run had 8 failures in three files, told below.
- Playwright: `journeys` 9, `corporate` 10, `group-money` 4, `interrupted` 6, `lines-beyond`, `partnerships` and `risk-lines` 11: all passed.
- Types and lint clean.
- **Existing tests changed because the pages now stop at a desk's end** (they had read the empty months after it): `desk-accounts.test.ts` and `family-accounts.test.ts` ask for the desk's own last month, and that the accounts have nothing of the line after it (stricter than before); `desk-states.test.tsx`, one row of a closed mortgage office, which now tells its last year ("$0" where the row had gone).
- Added to: `risk-lines.test.tsx` (the cost), `business-games.test.ts` (a row for `answering`).
- Not run: whole suites, visual, `pnpm verify`; no timing of a forecast against the commit before (one question a month for a business winding down, no more). Structure was not looked at anew in pictures: its look is unchanged.

## By default (the other course)
- Structure shows the last month's figures for the moment until the new ones are read, as most screens do (an empty page in between).
- Two years after a desk's end its figures still stand on its page (drop them).

## Left
- Auto-advance and a business that needs an answer: open in the matrix, for the session that hands it in.
- Committed screenshots that differ: Applications, where a review's cost shows.
