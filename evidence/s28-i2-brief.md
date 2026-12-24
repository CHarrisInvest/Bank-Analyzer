# Integration pass 2 — Stage 28, on the main checkout /home/user/Bank-Analyzer

Close the findings of `rC-report.md`, small and exact:
1, 2. README's study section and the log: the cause of the municipal base miss (unsold bonds cost $2,796 an issue more to finance and clear than their coupon pays; the study is
   before tax, and the exemption alone would bring the case to about +$18,000 a year), and how many paybacks can be funded (34 of 77 municipal, 36 of 108 investment bank, none of
   those at the advised $10B). Check each figure in `s28/rC/` output or by your own arithmetic before writing it.
3. OWNER_DECISIONS: the money of a wound-down subsidiary cannot come home while the bank is short of capital or the parent of cash (join it to the row that is there).
4, 6. Tests that fail when `ISSUER_FAILURES` is replaced by `BANK_ORDERS` (game/month/business.ts) and when each guard named in finding 6 is removed.
5. Log it, do not change it: the desks share one generator for issuer failures, so one desk's holdings move another's draws in the same month; results stay reproducible (add to STATUS item 34 or the log).
7. `evenShare` returns null where no share would match the desk, with its test.
8. STATUS item 6: the two inherited tests over 10 seconds alone (`outlook.test.ts` 11.5 s, `economy-game.test.ts` 12.0 s, the base as slow).
Then the records: unit C passed its review with eight findings that block nothing (say so in the log's "Rounds and reviews" and README); nothing may still claim that CLAUDE.md was
edited (the notes are in STATUS's Stage 28 handoff); "Safe:" in items 30-34 must be true as written; log entry within about 85 lines. Leave the coordinator's blanks (whole-stage review, W13, chain, CI).
Run: eslint on changed files, typecheck, this stage's tests in two groups side by side, the example command. No other change.
