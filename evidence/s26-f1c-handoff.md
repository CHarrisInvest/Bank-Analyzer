# Stage 26 corrective round 1 — fixer 1c (records, final focused verification) — rolling handoff

Status: IN PROGRESS (step 0: reading; verification runs started). Nothing edited yet.

## Step 1 (done): final focused verification on the tree as found (no code edited by me; code mtimes all <= 10:49 UTC, before f1a's end)
- Node v24.22.3, pnpm 12.26.0. Stage paths 55 (48 `.ts`), same set as f1b's list.
- `pnpm sim:run --syndications-example` twice: exit 0 both, byte-identical, 2,864,041 bytes, sha256 cb9250e8…547a (= f1a's and f1b's).
- `pnpm exec eslint` on the 48 changed or new `.ts`: exit 0, empty log. Typecheck config, sim, data-schema, web: all exit 0.
- One Vitest batch (f1b's file list = the assignment's list + credit-game, workouts, bank, finance, brokerage-corrections): exit 0,
  86 files / 1,090 tests passed (sim 39 files / 788; config 29 / 133; ui+web+data-schema 18 / 169). Ten syndication files 178
  (26, 20, 10, 12, 26, 26, 13, 12, 23, 10). Slowest test 9.5 s. `f1c/t-batch.log`, `t-batch.json`.
- Unprompted-lead probe re-run (`f1c/probe/unprompted.out`): month 23, 380,058,912 / 188,841,806 / 191,217,106, fee 956,086 (= records).
- Every README / STATUS / log / OWNER_DECISIONS figure of the example compared by me with `f1c/example-1.out`: all equal
  (timing, worked credit, boundary, servicing table, default, workout, purchases by mode, wind-down, rows, study tallies of six sweeps,
  base table, installations, funnel shares, payback ranges, shared costs).
- C-1 history checked by me: `b3/ex1.out` 07:19:36 (four sweeps, allocated only: 48/54 and 60/42 at hold 0.5; 48/60 and 60/54 at 0.1),
  `b3/ex2.out` 07:21:31 (six), `b3/probe/p2.ts` 07:15:02 (shared 0 and 2,600,000), checkpoint 6 05:46:51 config vs now: figures equal
  (only `ci_line` out of `products`, `purchase` block added, `source` text).
- Started in background: 32 inherited examples + 4 tools + `e2e/corporate.spec.ts` (`f1c/inherited.sh`).

## Step 2 (done): record edits so far (all four record files reviewed line by line against code, example output and scratch evidence)
- OWNER_DECISIONS: compared every 9.26 row with the first candidate's (checkpoint 49). 33 first rows all present, none renumbered; 39 rows now.
  Four cells had lost their first text silently; restored with a dated mark: 9.26.6 rationale, 9.26.15 location (`ruledPurchases`),
  9.26.18 rationale, 9.26.32 alternative. 9.26.38: "moved by one cent" made exact (a credit's servicing fee by one cent, totals built on it by 90 cents at most; measured).
- README "Corrective round 1": same exactness for the 162 cases.
- STATUS: owner's second instruction (continue until Stage 26 is complete) added at the top paragraph and in "Owner instructions";
  Stage 26 handoff now opens by naming the approval; new "Interruptions" paragraph (two sentences); open item 12 closure names the fourth part.
- Reviewer C's exact-rational script (rC/all.py + rC/hand.py, copies in f1c/rc-check) on my output: 2,916 cases, 0 differences.

## Step 3 (done): inherited examples and the Corporate browser file, run by me on the final code
- `b1/examples.sh f1c/after`: 32 of 32 exit 0; 28 byte-identical to `b1/base`; all 32 byte-identical to `b3/after`.
- Four tools (`f1c/tree4`): `--business-profit`, `--business-demand`, `--entity-books`, `--business-authority` exit 0, byte-identical to `b3/base4`.
- The four that differ (`abl`, `ndfi`, `warehouse`, `correspondent` examples): my own structural check removes 24 + 24 + 24 + 16 = 88 rows of
  accounts 2377 / 7187 with `amount: 0` and the rest equals the base exactly. So 36 of 36 exit 0, 32 identical, four with 88 empty rows.
- `pnpm --filter @denovo/web exec playwright test e2e/corporate.spec.ts`: 10 passed (43.7 s), exit 0 (`f1c/pw.log`). It rebuilt the
  git-ignored `apps/web/e2e/.dist`, as the same command did for builder 3 and fixer 1b; `git status` still lists the same 55 paths.
- First candidate's example (`b3/example-1.out`) against mine: only `purchases` and `study` changed and `workout` is new; in `study` 162 rows,
  all ($10B, $75M, hold 0.1): skim and unit +1 cent each, derived totals by at most 90 cents; every tally, terms, first, break-even, crossing and payback equal.

## Step 4 (done): remaining record edits
- STATUS: "played once" corrected (the default game was played by builder 1 with `--checkpoints` and by builder 3 with the diagnostics flags, both
  before the round; one distinct supplied-data game); the held-piece sentence in "Preserve" made exact (30 days in trouble becomes 60; collateral awaiting sale sold);
  open item 20's safety reason made exact (office loan in a forecast is held awaiting foreclosure, not sold).
- README: default-game paragraph (played twice, both before the round); "Limits" held-piece sentence made exact.
- Log §7: corrective paragraph says the piece "takes only what needs no draw, so a forecast projects neither its cure nor its loss"; one line saved in
  "Built" ("shared pro rata"). Entry is 80 lines from its heading to its last line, ONE table.

## Final cross-checks (after the last edit)
- `git diff <base> -- docs/spec denovo/README.md`: 693 insertions, 2 deletions (the two named STATUS line edits: the "Stop under CLAUDE §§8.2 and 8.10" line
  and the "Waiting on the owner" Phase 9 line; both keep their earlier text). `git diff --check`: clean.
- 17 markdown links added by the stage: every file and anchor resolves; anchors' headings are unique.
- No real institution name, credential-shaped string, URL, TODO or placeholder in the added lines (the one "to be written" is the approval's own bullet).
- OWNER_DECISIONS: rows 9.26.1–39 in order, four cells each; range "9.26.1–39" cited three times (STATUS ×2, log ×1).
- Record hashes after my last edit: `f1c/records.sha256`.

Status: READY (records and final focused verification). No engine code, config figure or test was changed by me. No supplied-data game was played.
