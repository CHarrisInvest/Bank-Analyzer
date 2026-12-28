# Correction round 2 of piece 1: READY
Copy SP/side/fx2 (`git diff`, and two new files not in the index: `apps/web/test/handover-form.test.tsx`, `apps/web/test/line-names.test.ts`). Notes, scripts, looks: SP/s36/fx2. No saved field; SAVE_VERSION as it was.

**Mended**
- **BLOCKING 1.** Which businesses count: every proposal of the line, a withdrawn or refused one too, by the order they were made. A place is given with the proposal, never changes and is no other's. One line, `ranked` in `performance.ts`; Performance, Health and Reports all name rows by it. Saves `x_after`, `x_zero`: First and Second now; `cardsThree` as before.
- **BLOCKING 2.** I played each service of both desks that can be had (all but integrated payables, which needs commercial cards) proposed in the month of the handover, before it, and approved but unpaid (`t/hand.mts`). Besides the service of a service, **one signed in the month of the handover is withdrawn by the game**, so no "can go on, unless ..." was true. The form now says: "One that is not set up yet may go on with the outside company’s desk, or never open: its page says which once the month is played."
  - The closing form and the service's page make no such promise.
- **Non-blocking 1:** the recap of months played has Home's words (`saidOf`, now asked by the host; the view is read only where the news names a line, since it takes 40 to 70 ms).
- **Non-blocking 3:** approved, unpaid and left behind: "Funded: No, it is never set up."
- **Non-blocking 4:** with the closing signed, Home no longer lists the last month of the agreement or the license.
- **Non-blocking 5** left to the other builder; 2 stays.
- **Non-blocking 6:** a test for each gap: host of a service closed or withdrawn before it was set up; `due` of an agreement and of a license; a held merchant statement; storm cover (two); a closed service never set up; the form, rendered, beside what the game then does with four services.

**By default, with the other course**
1. A withdrawn proposal keeps its number, so the first business set up after one is "Second" where two of the name are listed. Other: count only those that ever booked anything; a number could then change after it was read.
2. The form says that a proposal may never open, and not which. Other: name the cases (through another service; signed this month).

**Seen and left**
- Closing form and catalog: "every service that works through it is closed too". One not set up is withdrawn, not closed. Older than the round; no finding asks it.
- The held statement was tested by setting it on an open business. In play the month that holds it also stops the business.
- rv3's error 14 (`standing.opened` in `stageOf`) changes nothing a player can reach: a service never set up is over at once. The test holds that.
- The dialog of a failed bank still has the engine's plain words for its alerts.

**Existing tests changed**: `starting-again.spec.ts` (the new sentence). Cases added to `starting-again`, `restart`, `partnerships`, `left-services`.

**Checks**
- 38 business games and 22 line examples, state hashes after 24 months: equal to rv3's record of the piece. In `packages/sim/src` only `performance.ts`, a read model, changed. `save` and `economy-game` pass, pins untouched.
- 15 errors of one line, all caught (`mut.py`, `mut.txt`), among them the gaps of rv3 and three ways to rank wrongly.
- Vitest, the files that name what changed (`v1` to `v6`): all pass. In `v1` three cases of my new `line-names` failed on faults of the test itself; mended, they pass in `v3`.
- Types of sim, web and config; eslint on the changed files. Browser (port 5203): 15 tests of starting-again, performance, answer-stop and home-delegation pass; the first and third again after the last edit. Looked at: the handover form, dark, 1280.

**Not run**: the whole suite, the other browser files, the recap in a browser, light theme, 200% text, the supplied data, W13.
**The records need**: rows for the two defaults. Committed screenshots that differ: none known.
