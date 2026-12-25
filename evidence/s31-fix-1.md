# Stage 31, correction round 1 of 2 — one batch, by the session that built it, on `claude/phase-9-stage-31`
The full review (`s31-v1-report.md`) failed on two findings in `lockTitleCompanies`; money, files, authority and study are right. GitHub's run of 88e5690f: 4,198 tests, lint, types, 40 inherited examples and 32 deliberate errors clean; 28 order pairs and one random game stopped, all for F1.
Rules: only the tests of these faults and of what they touch, types and lint; one test for each fault, shown to fail without its repair on the last version of the test; no whole suite, no long play. Aim under 30 minutes; at 45 say in your chat what takes the time.
**Must be mended**
- F1. A hiring freeze in the month a hire falls due stops the game ("Invalid title company close"). See how the insurer, the municipal dealer, the investment bank and the mortgage desk carry a hire through a freeze, and do as they do; engine and check say the same. Tests: a freeze in every month from the order to the hire and the month after, by hand and by policy, for a new
  company and for a later rise, lifted again too, each month saved and loaded.
- F2. An order on closers given while the company is stopped is carried out, or refused at once with its reason: lost standing, lapsed home license, unpaid bills. By hand the player's terms stand; people let go are paid their notice once. The change list says it.
**In the same pass**
- F3: one assertion for each of the eleven lines no test holds (the table in the report). F4: the guidance says when the holding company may not pay in. F5: prove the hire's date and target and the license's odds from the save where they can be, refuse extra keys as the other lines do, and say why where it cannot be proved. F6: reasons for `horizon` and `most`; no figure
  moves. F7: make the stale-consent test change what it says.
- `probes/pairs.mts` and `random.mts`: keep `freeze` in; add a freeze to the first four months for every route; `errors.json` gains this round's repairs.
**The owner** was told of default 18 (no money into the company while the financial standing is lost) and may still answer; leave it as built.
Hand in as before: `handoff/s31-fix-1.md` with each point and its test, push, READY with the commit.
