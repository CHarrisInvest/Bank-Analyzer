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

# Second part: W1, a company that buys whole issues (measured from 8de4d41d)
No rule of the month changed: `issue-room.ts` is read by launches and the desk's page alone, and every size comes from config.

- a) **The proposal.** First capital = the plain sum of `launch-terms.json` and what carries the commonest issue ($3M for the dealer: $14M; $10M for the investment bank: $48M), held to what the board and the owner's cash let in at once. Where that is too little for the smallest issue, more would lie idle, and the plain sum stands. On the bank played: the dealer $8.6M (held by its board) in place of $2M, $6.8M with a partner; the investment bank keeps $8M, since this board lets in $8.6M and its smallest issue needs $20M.
- b) **Terms and projection**, "The issues it could take on": the sizes clients bring, the largest this capital carries, how many in 100 of them, what the usual one needs and what the board allows. It follows the first capital as it is typed. "What this bank could bring it today" counts only what it could take: 4 a year at $8.5M, 0 at $2M, in place of 24.
- c) **Beside an offer**: "Left. One issue may take $500K of the company's own equity, no bound of yours".
- **Played** as proposed (built): 6 of 57 clients in 14 months could be taken on, and one was. It is still a thin business here: about $118,000 a month goes out before any fee.

**For "Room for more" (`holds.ts`)**: the view's `limits.issue < limits.least` means no issue at all can be taken. For the investment bank only its issues, since placements and sales stay open. `limits.least` is new.
**Left**: In the news of a month the reason is still the engine's saved word.
**An error that had passed** (the largest issue shown at 50% of equity): `family-first-capital.test.ts` sets the figure shown against what the month signs, and one denomination more.
Existing test changed: `capital-markets.test.tsx`, one call, which now passes the offer and the limits.

**Checks**: Vitest, simulation 1,697 (launches, catalog, pay-in, restarts, studies, capital markets, closing money, orders) and app with config 2,106, all pass; Playwright 29 pass (corrections, launch, capital markets); types and eslint clean. Four mends undone in turn, the 50% error among them: each caught. Looked at: terms and projection of the dealer, dark at 1440 and light at 1280. Not run: whole suites, `pnpm verify`, save and economy-game, visual.

# Third part: what the study counts in (from a5213aa4)
Beside "Covers its costs at" the launch, the catalog (way by way), Business health (its table and a line's own page) and the desk's page now say: "This counts issues of $10.0M each. The company's capital carries no issue over $2.10M, so it can take on none of these and cannot cover its costs that way." At work the size is the mean of what the desk signed in a year. The investment bank's study counts a mix of all its work, which is what it says. The studies and their figures are as they were (`issuesCounted`, `countedText`). No frame file was touched.
Checks: Vitest 325 (simulation) and 1,640 (app with config), Playwright 31, all pass; types and eslint clean. The row of Business health undone once: caught. Looked at: catalog dark, Business health light.
