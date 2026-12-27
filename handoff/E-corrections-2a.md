# Part E, correction round 2, lane A (measured from "Round 2, base", dc13b830)
No month, saved field, pin or answer of the engine changed.

| Point | What changed | Held by |
|---|---|---|
| N1 | `accountsClaimed` (`settle.ts`): the form and the catalog bar a sponsor bank and prepaid cards against each other, both ways, from the month the first is signed until it is withdrawn, refused or gone, by its name and with what has to be done first. The engine takes the launch and refuses the second payment as before | FC sim: both orders played, signed, reviewed, approved, withdrawn, paid for |
| N3 | A failed company is known by the name the page shows, on every row (`partnerships.ts`). Its agreement has no renewal, no notice and no "may fail"; another line that names it says a successor goes on; the list of companies says "Failed" | FC sim and web, browser |
| Lending with 1% of its time | A part of a line is no room: the desk is "full" and the panel says renewals alone (one line in `holds.ts`) | FC sim |
| "Nothing was bought" twice | Said once | FC web |

Each of these was undone once and its test failed.

**For the frame** (`businesses.json`, not touched): `holds.program.mend` says "Answer an offer of a program." though none may be waiting. "Answer an offer of a program once one comes." would be true in both cases.

**The engine still renews a swap agreement with a dealer that failed**, if asked by an order no screen draws up any more.

## Existing tests changed
`apps/web/test/partnerships.test.tsx`: the row it makes up has the new field `succeeded`. My own of round 1: the words of the bar.

## Checks
- Vitest: partnerships, families, frame, words, launch, catalog, holds, accounts, config: 2,810 pass. Playwright: family-corrections, partnerships, sponsor, launch: 29 pass. Types and eslint: clean.
- Looked at: Partnerships with a failed dealer, dark at 1440. The state of another line naming the same company is made in a test, not played.
- Not run: whole suites, `pnpm verify`, save and economy-game, visual.
