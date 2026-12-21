# Stage 26 — reviewer C (economics study, CLI evidence, inherited equivalence, records, integration) — report

**Verdict for this portion: FAIL.** The study (C8), the CLI example (C1), inactive equivalence (I2), the inherited
examples (I3) and test integrity (I4) pass on my own recomputation. The records (D1–D4) fail: they state things
the code and the snapshot history do not bear out (C-1, C-2, C-3). Integration: the union of A, B and C covers all
51 files and every checklist item; A's B1 and B's F1 are the same defect, found independently.

Candidate: uncommitted working tree on `phase-9` over `da1398c5356eace3a687fb0c27b8114978eab139`. I changed nothing
in the repository. Expectations were written before the checklist, design note, handoffs and new code were opened:
`/tmp/claude-0/s/597193682272/scratchpad/p9/s26/rC/expectations.md`. A's and B's reports were read last, for item 7 only.
No supplied-data game was played. Scratch: `/tmp/claude-0/s/597193682272/scratchpad/p9/s26/rC/` (`hand.py`, `all.py`,
`ex-1.out`, `ex-2.out`, `i3/`, `probe/p1.ts`, `t-eight.json`, `t-pins.json`, `syn-c6/c8/c20.json`).

## Commands run (Node 24.22.3, pnpm 12.26.0, from `denovo/`)

| Command | Result |
|---|---|
| `pnpm sim:run --syndications-example`, twice | exit 0 both; byte-identical, 2,860,155 bytes; identical to `b3/example-1.out` |
| 12 inherited examples in the base worktree and in the tree (`rC/i3/run.sh`): abl, ndfi, warehouse, correspondent, customer-derivatives example and corrections, business-profit, entity-books, securitization, sba, mortgage, business-authority | 24 of 24 exit 0; 8 byte-identical; 4 differ by 24 + 24 + 24 + 16 = 88 rows of 2377 / 7187 with amount 0, and equal the base byte for byte once those rows are removed |
| `pnpm exec vitest run` the eight syndication files | 142 of 142 pass (conditions 10, desk 19, example 11, lifecycle 26, purchases 25, reconciliation 13, study 12, syndications 26); slowest test 1.7 s |
| the same eight plus `packages/config` | 37 files, 275 of 275 pass |
| `pnpm exec vitest run` save, economy-game, treasury-policies | 63 of 63 pass (21, 12, 30) |
| `python3 rC/all.py`: my own exact-rational recomputation of all 2,916 study cases | 0 decision-level differences; 162 cases 1 cent apart in a credit's servicing sum |
| `pnpm exec tsx rC/probe/p1.ts` | total capital at the worked credit 2,625,243,043; legal 393,786,456 |
| `pnpm exec tsx rC/probe/p2.ts` | one credit led unprompted at the fixture's size (month 23) |
| read-only `git show` / `git log` of the local `phase-9-checkpoints` objects (no fetch, no checkout) | every snapshot of the config and of the study code, with times |

## Evidence by criterion

| ID | Verdict | Evidence |
|---|---|---|
| C1 CLI | PASS | `packages/sim/bin/run.ts:193, 399, 481` register the flag; `bin/syndications.ts` builds `createEngine(bankConfig, { checkInvariants: true })` on the stand-in `setup` and plays `engine.advance` (no shipped data; credits are put before the lenders by `ask`, the default and the payoff are invented certainties, all three said in README). By hand from the printed inputs: capital 2,625,243,043 × 15 ÷ 100 = legal 393,786,456; asked 4 × legal + 7 = 1,575,145,831; kept ⌊legal ÷ 2⌋ = 196,893,228 (agent's tenth 157,514,584 is inside it); placed 1,378,252,603; ⌈placed ÷ 500,000,000⌉ = 3 parts 459,417,535 / 534 / 534; fee round(placed × 0.005) = 6,891,263. Boundary: 10 × legal led with kept = legal, fee round(3,544,078,104 × 0.005) = 17,720,391; one cent more, the tenth is legal + 1: not led, overline 393,786,456 / 3,544,078,105, no fee. Month 16: outstanding ⌊placed × 192,532,841 ÷ 196,893,228⌋ = 1,347,729,893; servicing 0.0025 ÷ 12 × average held = 283,957; collected 38,000,421 − fee = remitted 37,716,464. Default: 30,522,710 + 741,251,444 + 606,478,449 = 1,378,252,603; ⌊86,639,778 × placed ÷ kept⌋ = 606,478,449; the bank's own piece 4,360,387 + 86,639,778 + 105,893,063 = 196,893,228. `test/syndication-example.test.ts` derives these in whole numbers of its own (`bpsOf`, `floorOf`) rather than calling the production helpers. |
| C8 study | PASS, with C-1 on its record and N1–N4 | Freeze: `syndications.json` first saved 05:46 (checkpoint 6) with `bands`, `study`, fees, costs, hold, skin and panel as they are now; the only later changes are `ci_line` removed from `products` (05:50, before any run) and the `purchase` block with its sentence in `source` (06:21, before builder 2's first test log 06:48). Final file = checkpoint 20 byte for byte. `src/businesses/syndication-economics.ts` was saved once (07:13) and never changed; the first sweep ran at 07:15. No judgment figure moved after a result. Independence: the worksheet (`bin/syndications-study.ts:11–73`) writes every figure out by hand, shares no helper with production and walks an explicit list of credits; it is the same model by the same author, so it checks arithmetic, not assumptions. My own script, written from the config alone in exact rationals, reproduces all 2,916 cases: led or not and why, kept, placed, fee, the four capacity bounds, every crossing, first credits, break-even, payback month and credits led are identical. Cells by hand: $1B/$25M/50 bp/12/1 seat/own costs: unit 17,931,653, curve −30,000,000 … 50,358,265, first 2, $32M, payback 20. $3B/$75M/25 bp/6 offered/strained/revenue (shared 6,866,987): available 3, first 3, $144M, at offer 9,666,018, no payback, `above`. $3B/$75M/100 bp/24/3 seats/risk weight (shared 5,771,420): available 12 (panel), first 2, $96M, payback 7. Contract items: three prices × three paces × calm and strained × three seat counts × three cost bases × two holds; fixed (seat, platform, shared), per-unit ($150 a credit) and step ($4,000 at 25) all in the curve up to the span; one sign change in each case with a break-even, none reversed; distance and sustained payback or none; misses kept and each given a cause. Every README study figure I checked equals the output (base table, six-row summary, installations, funnel shares, the 5–98 month range, $8,576.89 / $64,822.33). |
| I2 | PASS | `b3/checkpoints.out` (exit 0): data `2026-06-30-ba8e91da0b`; quarter36 8,396,734; release45 41,821,950; income 910,094,266; assets 38,332,966,781; cet1 3,760,094,266; trailing net 342,042,550, pretax 374,608,753, raroc 0.20943, coe 0.10895; severe `peak` 2,309,768,230 with the gap at 141, `failure: null` on both paths; "Without syndication accounts" e43cf81c3f408aa1 / 16f33bb978fb6977. All equal the base's STATUS and README. The capture is of builder 2's end tree (dcce2129). Diffing that tree with the candidate, the only engine changes since are `selectors.ts` (the `constraints.capacity` line, inside `if(c.terms.syndication)`) and `syndications.ts purchaseFacts` (called only with a desk, `:189`, `:257`): neither runs in a game with no desk. The pinned games pass on the final tree. The coordinator's chain re-measures. |
| I3 | PASS | My runs above. The other 24 from captures: `b3/after` 32 of 32 exit 0, 28 identical to `b1/base` (captured 05:37–05:42, before the first edit; six of them equal my own base runs), the four differing as above; `b3/tree4` = `b3/base4` for the four tools. `bin/run.ts` holds 32 inherited one-line example flags plus `entity-books`, `business-authority`, `business-example`, `group-example` = 36, and the new one. No other example flag. |
| I4 | PASS | Existing files edited, all listed in builder 1's handoff: `treasury-policies.test.ts:136` 108 → 109; `save.test.ts` and `economy-game.test.ts` (the old pin kept as an assertion on `beforeSyndications(state)`, every older proof wrapped the same way with its value untouched, one new dated inline pin at 24 and at 120); `previous-books.ts` (the helper: drops the last two leaves, throws if either is non-zero or a desk or agent loan exists); `tools/verification/pins.ts` (dated comment, new pair). Nothing in `vitest.config.ts`, `package.json`, `game.json`, `apps/web`, snapshots, budgets, discovery or timeouts. |
| I5 | PASS | No real or made-up bank name in config (`"label":"Participant"`; the example's `nearby:0`, `largest:3` are the existing lead ids). No `Math.pow/exp/log/random`, `**`, `Date.now`, TODO or placeholder in the new or changed sources. Nothing under `apps/web`; the 51 paths are all under `denovo/` or `docs/spec/`. |
| I6 | PASS | Synthetic panel and sellers only; Buy and sale are read models; no screen. |
| I7 | See C-3 | Nothing was decided silently. 9.26.18 touches 4.10.1 and plan decision 9.P1d; I agree with reviewer B that it is the owner's. |
| D1 STATUS | FAIL (C-2, C-3), otherwise sound | Diff is 60 lines added, 1 changed; no history or owner obligation removed. Approval paragraph matches `run-phase.md` (N5 lists what it leaves out). Run table and CI PENDING correct. All eight carried items of checklist F.4 are there. Figures equal the captures. |
| D2 log | FAIL (C-2), format sound | One entry, 78 lines, one table, no file list, names the config file. |
| D3 OWNER_DECISIONS | FAIL (C-1, C-2, C-3) | 33 rows, each with the decision, the other course, location and default status. Checked against code: 9.26.14 (`catalog.ts registerSyndications` refuses a line, a draw, interest-only months and non-collateral recovery), 9.26.26, 9.26.31–33 hold. 9.26.1 (standalone, the 12 §5 arrow as advice) is a fair reading of 12 §1 with its other course recorded. No §2.9 matter. |
| D4 README | FAIL (C-1, C-2), commands sound | Both commands that do not need supplied data reproduce; every figure I compared equals the output. |

## Findings

### C-1 — BLOCKING (records; C8 evidence) — the claim that the study's reading was written down before it was run is not borne out
- Where: `denovo/README.md` "Break-even study" ("How the study reads them was written down before it was run
  (9.26.28–29)"); `docs/spec/OWNER_DECISIONS.md` 9.26.28 ("Written down before any result") and 9.26.29 (three bases,
  "the desk's own costs, as the bands were set"); `test/syndication-study.test.ts:5`.
- What the snapshots show: the study's first run in the example (`b3/ex1.out`, 07:19:36; `bin/syndications.ts` at
  checkpoint 37) tallied the bands on the two allocated bases only: 48 within / 54 above by revenue and 60 / 42 by
  risk weight at the house's hold. The own-costs basis, on which 108 of 108 are within the band, entered the
  example in the next version two minutes later (checkpoint 38, 07:21:49; `b3/ex2.out`). The first durable copy of
  the 9.26.28–29 text is checkpoint 45 (07:36). An earlier probe (`b3/probe/p2.ts`, 07:15) had run with shared
  costs of 0, so the builder had looked at own costs; nothing shows the reading was written first.
- What holds: 9.26.28's semantics are in the docstring of `syndication-economics.ts`, saved 07:13 before any sweep,
  and the config's `source` (05:46) does set the band on about $300k of direct cost. No figure was changed.
- Why it matters: the order of events is the whole of W8's evidence, and 9.P1 asks for the bracket fully
  allocated. The records lead with the basis that passes and say it was fixed in advance.
- Fixed when: the three records say what the snapshots show (bands and study figures frozen 05:46; study semantics
  07:13; the own-costs tally added after the first allocated results, because the band was set on direct costs),
  and lead with the fully allocated result.

### C-2 — BLOCKING (records) — record lines that state more than the code does
These follow from reviewer A's B1 and B2 and reviewer B's F1; whichever way the code is corrected, these lines change.
- OWNER_DECISIONS 9.26.24 and README "Limits to keep in mind", STATUS handoff "A forecast leads nothing and keeps
  the pieces of led credits on record", log "Corrected inside the stage": only a paying piece moves with its cohort
  (`bank/loan-book.ts:662–669`); a piece that is behind is frozen, breaks `bank.books-tie-to-ledger` in
  `engine.playAlong` and leaves a game that cannot be saved (A p4/p5, B p4).
- OWNER_DECISIONS 9.26.6 ("share pro rata without recourse … every cent placed is accounted for once"), STATUS
  handoff "losses are shared in the proportion the credit closed at", log "Built" (same words): an A/B-note
  workout gives the bank 30% of the write-down back and the participants nothing (`workouts.json:33` `recovered 0.3`,
  `families ["cre"]`; seven of the eight led products are CRE).
- README "Stage 26 verification", STATUS handoff and the log's table carry 142 / 790 / 44-file counts and the
  example's 2,860,155 bytes; all move with the corrective round.

### C-3 — BLOCKING pending the owner (records; joins reviewer B's F2) — 9.26.18–19 are recorded incompletely and STATUS says nothing is pending
- 9.26.19 says "By hand the player's own rule stands". With no rule ever set the house's figures bind by hand too
  (`agents/syndication-policy.ts:40`, `if (mode === 'delegated' || !own) return house`).
- No record says which mode it is. The desk's mode is the staffing area's (`businesses/settle.ts:414`,
  `game/loop.ts:737–739`), and `player/defaults.json:5` delegates staffing in the Balanced style a bank opens in. So
  by default, once a desk stands, the player's own signed purchase is held to a quarter of the legal limit a part,
  tier 2, a standard look and a quarter of capital, and is closed while the bank is not well capitalized.
- After a conversion the governing desk is the new partner desk (`governingDesk`), which starts with no rule of the
  player's (by reading; not probed).
- STATUS "Waiting on the owner" says "No new decision pending". 4.10.1 keeps buying "the player's own in every
  control mode", 9.P1d is a plan decision ("proposes terms and the player authorizes each purchase"), and row 26
  asks for the rejection of unsigned buys, not signed ones. I agree with B: a defensible recommendation, not one a
  stage can settle. It was not decided silently (row, open item 11, "the one to look at first").
- Fixed when: the owner confirms 9.26.18–20 or the other course is built, and the rows and STATUS say the three
  facts above and list the decision as waiting.

### Non-blocking
- N1. The annual band is the builder's own direct cost over its own fee ($300k ÷ 50 bp, the fee range either side),
  so "108 of 108 within on own costs" is close to a restatement; the months band ("two to six years") and the cost
  and fee figures cite no source. The informative result is the allocated one, which misses in 42–54 of 102. Safe to
  defer: W8 forbids tuning here and the misses are kept. Destination: open item 9, Stage 36 and Phase 12. Closure:
  the acceptance record reads the allocated result against a band set for it.
- N2. The study's unit revenue is more than half servicing fee (base case $99,316.53 of $179,316.53). The old
  overline already earns that fee on what it sells with no desk (`participatedOut`, 7160), and at the house's hold
  the desk keeps half what the overline would ($9M against $18M in the hand example), giving up that interest to the
  loan product's row. The line's row follows 9.26.5 and 9.26.23, so nothing is counted twice, but the study is not
  the desk's marginal value to the bank; only builder 3's handoff says so. Destination: Stage 36 per-line evidence
  (a row beside the old overline). Closure: that comparison in the acceptance record.
- N3. One seat at $192k and a $108k platform is light against 12 §4.6 ("brutal fixed floor (MD + associates +
  analysts)"); it is the likely cause of paybacks under 24 months. A W8 figure, set once. Destination: Phase 12
  through open item 9.
- N4. `syndication-economics.ts:55` rounds a float product; where the exact value is a half cent it lands a cent
  from exact arithmetic (162 of 2,916 cases, all the $10B bank's $75M credit at hold 0.1, $57M placed, calm and strained; no decision changes). Read model
  only, and the worksheet makes the same float step so it cannot see it. Destination: Phase 12 cleanup, or the
  corrective round if the file is touched. Closure: integer arithmetic for the schedule and `all.py` at zero.
- N5. STATUS's approval paragraph leaves out three parts of the approval in `run-phase.md`: the split of stages into
  internal units, written exit tests as predefined requirements, and investigated retries of failed jobs. It
  overstates nothing. `STATUS.md:447` and "Starting a session" (`:1613`) still read as before the run (separate
  authorization; the `de-novo` branch); the top paragraph overrides them. Destination: the corrective round's
  records edit, else Stage 27's STATUS update. Closure: a reader of "Starting a session" is sent to the run section.
- N6. Open items 5, 6, 8 and 14 name where they land but not how closure is verified. Destination: the same edit.
- N7. Builder 3's handoff gives the study and example files 13 and 10 tests; they hold 12 and 11 (33 either way).
  Not in the records.

## My view on the desk that leads nothing unprompted

Not an unexplained miss, and not a failure of row 26, but the records should not be softer than this:
- Row 26's exit tests are of mechanism (agent fee, retained piece, legal limit, adverse selection, diligence, the
  rule). They pass on invented fixtures through the runner, and the mechanism does lead unprompted at the fixture's
  own size (my probe `rC/probe/p2.ts`: left alone for 24 months after the worked credit, the $26M-capital bank leads one of its own, $3,800,589.12 asked in month 23, $1,888,418.06 kept, $1,912,171.06 placed, fee $9,560.86 = 50 bp).
- "0 led in 24 months" at the three installations is as much the fixture as the engine: they are the stand-in
  bank with $120M to $1.2B of capital held in cash, lending business term loans about a $350,000 median. README
  says so. No bank of $3B of lending has been played with a desk; open item 10 says so.
- The engine's cause is real and correctly named: `credit/material.json` draws credit sizes about fixed medians
  whatever the bank's size. I recomputed the hotel share at $3B and the house's hold: Φ(ln(87 ÷ 3.5) ÷ 0.8) −
  Φ(ln(27 ÷ 3.5) ÷ 0.8) = 0.0053. At the least hold of 0.1 it is 29%, so at the advised size the desk has volume
  only if the player keeps a tenth of the limit; under a department head (hold 0.5) it has almost none, and at $10B
  none at either. The line as built favours small banks with frequent overlines, the reverse of 12's advice.
- The study's paces (6, 12, 24 credits a year of $10–75M) are therefore conditional offers, not what the funnel
  delivers, and its "attainable" is conditional on them. README says this in one sentence; the log and STATUS carry
  it as open item 10 with Stage 34, Stage 36 and Phase 12 named. That is an explained miss under C8, and 12 §1
  forbids treating the advice as a profit target. Whether credit sizes should grow with the bank is a calibration
  or spec question the stage was right not to settle.

## Integration (item 7)

**(a) Coverage.** 51 paths (`git diff --name-only` plus untracked). Every checklist item has a reviewer: R1–R5 A;
R6–R9 B; C1 A and C; C2, C3 A; C4, C6, C7, C9, C10 B; C5 A and B; C8 C; C11 A and B; I1 A; I2 A and C; I3 C; I4 A
and C; I5 A and C; I6 B and C; I7 B and C; D1–D4 C. Eight small hook files were linted by A or B but cited by
neither; I read each diff line by line: `businesses/agency-license.ts` (`discharged`), `books.ts`,
`entity-validation.ts`, `settle.ts`, `validation.ts`, `game/decisions/index.ts`, `config/src/authority.ts`,
`config/data/businesses/authority.json`. Each mirrors the customer-swaps hook beside it, term for term; no finding.
`test/syndication-conditions.test.ts` (builder 3's) was run by A and B and read by B for the run on deposits; I
read its projection tests (six earnings effects tied to the cent, closing month, packet parity, fan of 50, removal):
they assert what they claim, and all use a paying piece, which is why none meets B1/F1.

**(b) Boundaries.**
- Purchase rule and lifecycle: closed in suspension and runoff in every mode, Phase 4 path back after discharge
  (B p5); a department head also closes it in a run (`syndication-conditions.test.ts:75–96`). Gap: the player's rule
  does not follow a conversion to the partner desk (C-3).
- Forecast and servicing: B1/F1 sits exactly here (`month/lending.ts:69` keeps the record,
  `loan-book.ts:662–669` moves paying pieces only). B's N1 (a paying piece projected 1–2% low) is the same lines.
  Every forecast test in the stage uses a paying piece.
- Study and engine: `study` calls the engine's own `leadTerms`; the installations' led terms, fees and monthly
  costs equal the hand figures to the cent (`exactTermsAndCosts`), and servicing comes in 6.3% / 6.9% under the
  study's 60 equal steps, as README says.
- Records and A's and B's findings: C-2 and C-3 list the lines.

**(c) Tests together.** Eight syndication files 142 of 142; with `packages/config` 37 files, 275 of 275.

## Outstanding work I consider assigned to later stages
Stage 27: real participants and sellers, failure to fund, sell-down, same-borrower exposure. Stage 34: volumes of a
bank of size with a desk. Stage 35: screens. Stage 36 and Phase 12: the band misses, credit sizes against bank
size, N1–N3. Phase 10: Buy and sale closings. Coordinator: the chain, W13, discovery counts, CI.

## Could not verify
- That the 9.26.28–29 text existed before 07:15 (C-1): no copy earlier than checkpoint 45.
- The 24 inherited examples I did not re-run, except through the builders' captures.
- The default game on the final tree (captured on builder 2's end tree; the two later edits are guarded by a desk).
- A's B1/B2 and B's F1 by probe of my own; I checked their premises in config and code only.
