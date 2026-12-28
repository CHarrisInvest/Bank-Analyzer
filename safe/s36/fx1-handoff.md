# Correction round 1 of piece 1: READY
Copy SP/side/fx1 (`git diff`; one new file, `apps/web/test/left-services.test.tsx`). Notes, scripts, looks: SP/s36/fx1. No saved field, no change of SAVE_VERSION.

**What was mended**
- rv1 B1: `delivery-view.ts` asks `endsIn`. By grep no other reader takes the signed end of cards, issuing, trust or wealth; what still names `.expires` is asked at the launch or gets its terms by `asOf`. Test: `agreement-renewals` holds the page beside each month past the first end.
- rv1 B2, rv2 B1, B2: one place says whose a service is, `above` in `line-history.ts`: the desk that has it (`partOf`); one not set up, the last business of the line, so the next desk after a handover. `servicesOpen`, `hostOf`, `closedAbove` read it, and through them every page, list, break-even, tree, row and refusal.
  - One left behind (`Worked through a closed`): restart refused by the engine, never offered. The one act told is to close it. A trust service can be had again once nothing is left of it, which waits for the old department: told as that, with no month, since none is known.
  - A proposal with no business to join (`Was to work through a closed`): renewal refused, no date of opening; the one act is to withdraw it. Add-ons says why instead of "On its way".
  - A proposal whose desk was handed over: "It may open, if … is at work by then"; run out before that, "can be renewed once … is at work, or the proposal withdrawn", and no renewal is offered until the engine takes it. Then it opens at the new desk (played).
  - The handover form says what becomes of the services. A service left behind has no break-even any more.
- rv2 B3: in the last month "ends this month" (dates, bars, Partnerships, what stands against a restart), "ran out" after it, for every family; Home still stops there. Tests play it for agent cards, merchant and municipal dealer; the state of thirteen lines in that month was read by play (`ends.mts`).
- rv2 B4: a renewal is told only while the engine would take it (`renewal.why`); a business winding down has one sentence.
- rv2 B5: `PerformanceRow.rank`, among all the bank set up in the line. Shown, as before, only where two of one name stand in the list.
- rv2 B6: `exits-all-lines` (engine half), `business-words` (screen half).
- rv1 NB1: the four readers of the last own cards and the save's check have tests. `renewedInVain` in a withdrawal is out: a withdrawal only takes orders away, and each pair is refused as the second is signed.
- rv2 NB 1, 2, 3, 4, 5 (Home), 6, 8 mended. 7 stays.

**Not mended, and why**
- rv1 NB2 (`deskEconomics` of a closed desk): two of one line stand side by side only once the first is over, and the break-even and the orders skip one that is over. Not reached.
- rv1 NB3 (a pool that outlives its cards): the bank's own balance and the pool shrink at the same rate, and the pool is called first (`pool2`, months 66 and 84). A larger pool was refused in every month I tried (`pool3`, `pool4`: "Collateral changed"). Not reached; I did not prove that it cannot be.

**By default, with the other course**
1. A proposal left with no business still holds its line shut until it is withdrawn. Other: it waits for a new treasury desk.
2. A merchant agreement renewed in its last month still stops the business that month, as the game has it; the page now says so before (`Processor renewed from next month`). Other: change the rule, as the other families have it. For the owner.
3. The rank is not shown where only one of the name is in the list. Other: always.

**Existing tests changed** (each held the old words or the old rule): `restart-words`, `businesses` (dates; a bar in the last month), `business-frame` (a closed service), `partnerships` ("run out" one month later), `performance` (rank), `agreement` (a renewal not open), `exits-all-lines`, e2e `starting-again`. `two-lives`, `home-words`, `business-words`, `starting-again`, `agreement-renewals`: cases added.

**Checks**
- Hashes of the 38 business games and 22 line examples after 24 months, and three random games of 60 months (`dif.mts` 11 to 13): equal to the piece as reviewed, which rv1 set beside 2434a8d9.
- Mutations: 31 single lines, all caught (`mut.py`; three only after a test was added or mended).
- Browser: 116 tests of 16 files pass: starting-again (one new: a handover on screen), active-businesses, partnerships, add-ons, group-money, performance, home-delegation, trust-wealth, cards, dealer-agency, launch, treasury-desk, businesses, touched-screens, answer-stop, health. Port 5213: the other builder held 5203.
- Types of three packages, eslint on changed files. Vitest: the files that name what changed, 4,929 tests, all pass (`v2` to `v5`; one of my own cases failed in `v2`, was mended and run again). `save` and `economy-game` pass, pins untouched.
- Looked at, dark theme at 1280: the handover form, a service left behind, one that goes on.

**Not run**: the whole suite, the other browser files, light theme, 200% text, the supplied data, W13, games of 20 years.
**The records need**: rows for the three defaults; 9.36's "a closed trust service" beside 1; LESSONS: "whose a service is, is asked of `line-history.ts` alone". Committed screenshots that differ: none known.
