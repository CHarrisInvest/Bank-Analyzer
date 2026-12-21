# Stage 26 corrective round 1 — fixer 1b (records, final focused verification) — rolling handoff

Status: IN PROGRESS (step 0: reading). Nothing edited yet.
Read so far: brief-common, run-phase (builder, Corrections, Whole-stage integration), checklist, rA/rB/rC reports,
f1a/b1/b2/b3 handoffs, design note.

## Step 1 (done): example re-run
- `pnpm sim:run --syndications-example` twice (Node 24.22.3): both exit 0, 2,864,041 bytes, byte-identical, and identical to
  `f1a/example-1.out` (sha256 cb9250e8…547a). Outputs `f1b/example-1.out`, `example-2.out`.

## Step 2 (done): facts re-verified before writing
- Study tallies re-read from `f1b/example-1.out`: every tally (led, break-evens, attainable, none, sign changes, paid back, both bands) of the six
  sweeps equals the README table as builder 3 wrote it; only the $10B × $75M hold-0.1 units moved a cent (f1a). Paybacks 5–98 months own costs, hold 0.5.
- C-1 timeline verified read-only against `origin/phase-9-checkpoints` (no fetch): config first saved 05:46:51 (checkpoint 6) with bands/study;
  later config changes 05:50 (`ci_line` out of products), 06:21 (`purchase` block), 10:40 (f1a: `source` text only, no figure);
  `syndication-economics.ts` first saved 07:13:39 (35); `bin/syndications.ts` first 07:19:46 (37, sweeps on `revenue` and `rwa` only), then 07:21:49 (38, adds
  `BASES = ['direct', 'revenue', 'rwa']`); `b3/ex1.out` 07:19:36 has four sweeps (two allocated bases × two holds), `b3/ex2.out` 07:21:31 six; OWNER_DECISIONS first saved 07:36:14 (45).
- Purchase rule code read: `judgeOrders` pure; `lockPurchases` logs; `lending.ts` passes `chosen.participationOrders` to `buyParticipations` unchanged; `ruledPurchases` gone.
- Vitest batch started (assignment's list + f1a's five neighbours + ui/web/data-schema): `f1b/t-batch.log`, `t-batch.json`.

## Step 3 (done): focused Vitest batch
- One batch, exit 0: **86 files, 1,090 tests passed** (194 s): `packages/config` 27 files, the ten syndication files, f1a's 31 neighbours
  (the assignment's list plus credit-game, workouts, bank, finance, brokerage-corrections), `packages/ui apps/web packages/data-schema`.
  File list `f1b/batch-files.txt`, log `f1b/t-batch.log`, JSON `f1b/t-batch.json`.
- Reviewer C's exact-rational recomputation re-run on the current output (`f1b/rc-check/`): 2,916 cases, 0 differences of any kind.

## Step 4 (done): lint and typechecks
- `pnpm exec eslint` on all 48 changed or new `.ts` files of the stage (`f1b/changed-ts.txt`, same list as f1a's): exit 0, log empty.
- Typecheck `@denovo/config`, `sim`, `data-schema`, `web`: all exit 0 (`f1b/tc-*.log`).
- Stage paths: 55 (48 `.ts`, three config JSON, README, three spec records) — `f1b/changed-all.txt`.

## Step 5 (in progress): records
- OWNER_DECISIONS: header note; 9.26.6, 15, 19, 20, 27, 32 revised in place (first text kept); 9.26.18 and 9.26.24 reconsidered in place;
  9.26.28–29 corrected (C-1 history, allocated result first, reviewer C's headline); 9.26.34–39 added.
- `pnpm --filter @denovo/web exec playwright test e2e/corporate.spec.ts`: 10 passed (50.2 s), exit 0 (`f1b/pw.log`).
- Probe (reviewer C's `p2.ts`, copied to `f1b/probe/unprompted.ts`, invented fixture): the example's own bank, left 24 months after the
  worked credit, leads one credit unprompted in month 23 (380,058,912 asked, 188,841,806 kept, 191,217,106 placed, fee 956,086).
- Started: the 32 inherited examples (`b1/examples.sh f1b/after`) and the four tool outputs (`f1b/tree4.sh f1b/tree4`) on the final tree, to re-measure I3.
- README edited so far: intro (bytes, `workout`, pointer to the corrective round), timing (six turns exactly), new Workout table,
  Buying under the rule (advises; table; who proposes when), Break-even study (allocated first, history of the reading, servicing share).
- STATUS edited so far: top paragraph (review failed, one corrective round, owner's stop after Stage 26); line "Stop under CLAUDE §§8.2 and 8.10…" now ends by
  pointing to the run; "Starting a session" has a first bullet for the run; approval paragraph carries every bullet of run-phase.md "Authority and startup"
  plus the owner's instruction to stop at the end of Stage 26; run table row 26 (still "local verification pending", CI PENDING) and row 27;
  Open items rewritten: 1–14 each with safety / destination / closure, item 11 closed, 15–23 added (f1a's leftovers).
- Still to do: STATUS handoff paragraphs and "Waiting on the owner"; log entry; README verification, limits, corrective-round section.

## Step 6 (done): inherited examples re-measured on the corrected tree (I3)
- `b1/examples.sh f1b/after`: 32 of 32 exit 0; 28 byte-identical to `b1/base`; all 32 byte-identical to `b3/after`.
- `f1b/tree4.sh f1b/tree4`: `--business-profit`, `--business-demand`, `--entity-books`, `--business-authority` exit 0, byte-identical to `b3/base4` (base worktree).
- The four that differ (`abl`, `ndfi`, `warehouse`, `correspondent` examples): my own line diff of the re-indented JSON shows no line removed and
  24 + 24 + 24 + 16 = 88 inserted objects, every one with `"amount": 0`, of accounts 2377 / 7187.
- So: 36 of 36 exit 0, 32 identical to the base, four with 88 empty rows only — as the records say, now measured after the corrections.

## Step 7 (done): STATUS and the log
- STATUS: stage handoff rewritten (range 9.26.1–39; "Review and correction" paragraph; what the line does incl. workout note and advising rule;
  study led by the allocated misses; inherited examples re-measured; new counts; Preserve; For Stage 27); "Waiting on the owner" (range, the stricter
  course built first / failed / replaced / still available, not-well-capitalized bank can still buy by own order).
- Log §7: still ONE entry, 80 lines, ONE table; new paragraph "Review and corrective round 1"; default-game row marked as measured before the round.
- Remaining: README verification + limits + "Corrective round 1" subsection; final cross-checks (names, links, credentials, counts).

## Step 8 (done): README finished; cross-checks
- README: "Stage 26 verification" (ten files / 178; batch 1,090 in 86; lint 48; inherited examples re-measured; default game marked as played
  before the round), "Limits to keep in mind" rewritten, new "### Corrective round 1" (table of the four findings, smaller corrections, what did not move).
- C-1 history: besides the snapshot times, `b3/probe/p2.ts` (saved 07:15:02) sweeps with shared costs of 0 and of 2,600,000 cents a month; the records say so.
- Links: 17 relative links added by the stage, all files and anchors resolve (own slug check). No institution name, credential-shaped string, URL,
  TODO or placeholder in the 690 added record lines (`f1b/records-added.txt`).
- NOTE (my slip, scratch only): I re-ran copies of f1a's probes `p4.ts` / `p5.ts`; their output paths are hard-coded, so
  `f1a/repro/p4-after.out` and `f1a/repro/p5-after.out` were rewritten by my run at 11:21 UTC. Both exit 0; the contents are deterministic and agree with
  what f1a's handoff says of them (three and eight driven months with invariants on, reload ok, participants forgiven 168,466,235); copies in `f1b/probe/p4.out`, `p5.out`.
  Nothing in the repository was touched by them.
