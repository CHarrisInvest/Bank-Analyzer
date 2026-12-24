# Stage 28, correction round 3, part 1 — records of the study, on /home/user/Bank-Analyzer

The finding: F1 of `rX2-report.md`, blocking. Decision 9.17.9 (read the row itself, `docs/spec/OWNER_DECISIONS.md`) charges catalog 27's line its share of the bank's common costs through the bank's
distribution row and refuses to ignore shared support. The records cite it for the opposite. The coordinator's own orders in `fix2.md` point 1 carried the error.

1. Correct every place that says a subsidiary carries no shared costs because of 9.17.9: README, the log, STATUS 32, the comment in `sim/bin/capital-markets.ts`, and any other (search for 9.17.9 and "shared").
   Say what the engine does, checked in `businesses/profit.ts` `allocate`: only the bank's own lines are weighed, with catalog 27's people weighing the pools through its referral row; the other subsidiaries of the
   holding company, the municipal company and the investment bank among them, are charged nothing.
2. Log it as this stage's own choice, a new row after 9.28.38 in the table, "Taken by default": the investment bank and the municipal company are charged no shared cost in the management accounts, as other
   subsidiaries but catalog 27; the other course is to charge them as catalog 27 is; where; and that Stage 34 reads all subsidiaries together. Do not change `profit.ts`.
3. C4 asks for the fully allocated result of both lines. In the study's own files (`sim/bin`, `capital-markets-economics.ts` only if needed) add for the investment bank the two allocated bases,
   by revenue and by risk weight, weighing its own drivers in the bank's common pools as catalog 27's are, clearly named as what it would carry and not what the accounts charge. Print them in
   `--capital-markets-example`. The same for the municipal company if the study has it apart from the department; otherwise say which one the study's municipal desk is.
   Every count and base case again by an independent script that shares no formula. `rX2/ibshare.mts` and `rX2/ib27.py` are a third opinion: explain any difference.
4. README, log and STATUS 32: both lines on all three bases, side by side: base case (needed against offered, dollars a year), break-even counts, inside and outside the frozen bands, clients enough, paybacks, funded. State plainly
   that with shared costs neither base case breaks even. No band, study point or figure changes.
5. The log's "Rounds and reviews": the second whole-stage review and round 3, by the owner's word of 24 December 2026 ("Proceed with round three"), with the inherited faults of STATUS 30, 35 and 36 repaired in
   it (another builder does the code and hands you nothing: leave one marked line "faults: to be joined by the coordinator"). A test for the new columns.
6. Whatever `rX1-report.md` finds, if the coordinator adds it below.
Then read each sentence of the stage's records against its source once more: citations of decisions above all. Open every decision row that is cited and check that it says what is claimed.
Limits: no engine attribution change, no config figure, no inherited test, no pin, no CLAUDE.md or `.claude/`.

Added after `rX1-report.md` (engine: PASS):
7. Its finding 2: a test for each of the four lines it names (`settle.ts:278`, `capital-markets.ts:313` and `:419`, `capital-markets-book.ts:170`) that fails without the line. The code itself is right: do not change it.
   Its finding 1 is the other builder's (the trust test in `capital-markets-together.test.ts`): leave that test alone; put yours in other files or in tests of their own.
