# Stage 30, correction round 1, unit a's part

| Point | Repair | Test (fails without it) |
|---|---|---|
| **B2 (new), blocking.** Owner cannot bring all a corporation in runoff lacks | `wanting` (`community.ts`) reads the last close before the order's month, at signing and at 11a: promised draws + bills + tax − cash. `settle.ts` passes the order's month | cash: "its owner may bring all it lacks…". Bank's and holding company's corporation, whole sum and a cent less settle in a month whose interest exceeds its costs; a cent over is refused; saved and loaded |
| **B3/B4, blocking.** No test of a given economy | None needed: the engine was right | readers: "on an economy that is given…". Six months of `playAlong` at failure odds of 90%: no luck, no offer, no failure, first month's loss by hand, reload equal; the same months played draw all three |
| N1. One and two payments behind in no past-due figure | `days30`, `days60` in the bank's published book, in each close, in the credit view, and in the share of all loans behind that a lending policy watches (`game/policy.ts`) | readers: "is 30 and then 60 days late…" |
| N2. Group's stress loss, capital screen | Late community loans join the 30% of the stress; loans, late loans and promises stand under loans, past due and commitments. Deposits, claims and funds stay other assets | same test, and "on the capital screen…" |
| p2's 2. Figures beside a close could be altered | `figuresAt` reckons all eleven from the desks' closes; a load compares every month, play the last | limit: "the figures beside each close…": each one altered by a cent is refused |
| p2's 4. Five guards untested | None needed | cash: freeze, restart with a draw waiting, open while a bill waits. limit: on load, the 15% (to the cent) and the one list of offers |
| p2's 6. Conversion test could end with nothing checked; "Signed . Left" | The test now requires the partner to be let in; the change list says "Signed nothing" | cash: "to a partner…", "says in the change list…" |

**15 deliberate errors, one for each repair or guard, 15 caught** with the last tests, in an experiment copy of c4d155fa with only my changes. They are in `probes/errors.json`, now 98, each `from` once in the tree as it stood at 04:32.

**Checks**
- In that copy: `save`, `economy-game` (the re-pinned files), `holding-capital`, `community-limit`, `community-readers`: 81 passed, exit 0. **No pinned hash moves.**
- In the shared tree, with unit b's edits: `community-{cash,limit,readers,routes}`, `reporting`, `organization`, `policies`: 146 passed, exit 0;
typecheck of `packages/sim` 0 and eslint on my 12 files 0.
- Not run: full suite, other examples, play probes, W13.

**Files.** Mine: `community.ts`, `community-book.ts`, `community-validation.ts`, `corporate/{history,capital}.ts`, `game/{credit,capital}-views.ts`, tests `community-{cash,limit,readers}`. Outside the list: one line of `settle.ts` (B2) and three of `game/policy.ts` (N1). None of unit b's files.

**For the records**
- A corporation's owner may bring, in suspension or runoff, what it lacked at the last close, not what it lacks by 11a. The other course is to pay in only what is still missing after the month's receipts.
- A policy that tightens lending on late loans now counts late community loans among all loans. No family's own figure moves.
- Closes and `bank.community` have two more fields: layout 113 as before, since it is not out yet; a save made on c4d155fa with a desk does not load.
- The loan totals of the credit view include these loans as 30, 60 and 90 days late, but the table by product does not: they are no product.
- The reviewer's finding 3 (a draw the treasury's rule does not hold back) and 5 are left as ordered.

**Time.** About 17 minutes: reading 3, repairs 3, tests 5, waiting 6 (the machine ran at a load of 12 to 15).
