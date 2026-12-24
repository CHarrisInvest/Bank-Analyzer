# Whole-stage integration — Stage 28

Work ONLY in the side copy named in your orders. Units A, B and C are in it. Unit C is under review: do not rework its code.
1. Cross-unit check. All three lines (bank department, BHC municipal company, investment bank) open in one FHC bank with ID 27 and a syndications desk where
   possible: a long invented game with random orders on all of them, every invariant on, save, reload and packet monthly; no fee, cost, client or
   exposure counted twice. Make a permanent test of a short version if none exists (each test under 10 seconds alone).
2. Re-pin, once: `save.test.ts` and `economy-game.test.ts` golden hashes, by the house pattern: a dated comment, the new hashes, and the proof kept in the test
   (`beforeUnderwriting` innermost, then every older chain unchanged). Never drop an older proof.
3. `bin/run.ts` near "Without syndication accounts": wrap `beforeUnderwriting` innermost and print "Without underwriting accounts" too, so that the default game can
   show e5b95f701d1799dd / d4e85be4d48a7fac again. Do NOT play it and do not edit `tools/verification/pins.ts`: the coordinator does both.
4. Records, short (CLAUDE §8.5; plain words; no list of files):
   - `docs/spec/24_…md` §7: one entry "2026-12-24 — Phase 9 Stage 28 — Capital markets", about 80 lines at most: built, deviations and what is left out with where it lands,
     rounds and reviews, one table of measurements. Leave `W13`, `chain`, `supplied game` and `CI` marked "to be filled by the coordinator".
   - `docs/spec/OWNER_DECISIONS.md`: a section "Phase 9 Stage 28 — Capital markets", rows 9.28.1 onward from `design.md` and the handoffs, in the table form of Stage 27:
     decided, the other course, where, taken by default. Mark as the OWNER's answers (evidence `owner-answers-s28-s29.md`, copied to `s28/`): a nonbank
     municipal dealer needs municipal registration only. Include N3 (advance fee deducted in full), the exit-cash rule for IDs 32 and 33 only, 9.28.29.
   - Owner approvals of 23 December 2026 (overlap of units, merged units, side-by-side stages from 29, the two Stage 29 answers): a short dated note in STATUS's
     "Phase 9 run" section, saying what changes and what does not (`s28/owner-approval-overlap.md`).
   - `docs/spec/STATUS.md`: run table row 28 with state "Verified locally, checks PENDING" and commit "this commit"; a Stage 28 handoff (what a next stage must preserve, versions,
     where evidence is); top-of-page lines brought up to date; open items: add, each with why it is safe, where it lands and how it is closed: the inherited save fault in
     customer swaps and (unproved) syndications → Stage 34; money left in every other wound-down subsidiary → Stage 34; study misses (municipal base case never breaks even,
     investment bank base ramp not repaid in ten years) → Stage 36 and Phase 12; net capital counts tax assets and house limits bind first → Phase 12; bounded but
     unproved saved draws → accepted. Item 28 of STATUS already speaks of altered saves: extend it rather than repeat it. Update items 6, 8 and 26 only as "checked in Stage 28".
     Keep every older item and history.
   - `denovo/README.md`: "Capital markets" section with commands, the worked examples, the study with its misses, and the verification table (blank rows for the coordinator).
   - `CLAUDE.md` §8.7: at most four bullets a later session needs. Nothing else in CLAUDE.md.
   - `docs/spec/12`, `appendix A`, `20`: only a dated line where a new account or config file must be named. No requirement changes.
5. Every figure you write is one you can point to in a handoff, a report or a run of your own. Mark judgment as judgment.
6. Verify: eslint on changed files, typecheck of every package, the tests of point 2 and all of this stage's, `pnpm --filter @denovo/web exec playwright test e2e/corporate.spec.ts`, the four
   old pins, the example command. Then a list of what a reader of the diff should look at first.
