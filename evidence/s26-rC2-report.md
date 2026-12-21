# Stage 26 — re-reviewer C2 (economics study, CLI evidence, inherited equivalence, records, integration) — report

**Verdict 1, my own portion: PASS.** C8, C1 (CLI), I2, I3, I4, I5–I7 and D1–D4 hold on evidence I produced or checked
myself. No blocking finding in the portion. Five small record additions are required before the commit (C2-1 … C2-5
below; they change no code, test or figure).

**Verdict 2, the stage from all three re-reviews: FAIL.** One blocking defect remains, re-reviewer B2's B2-1, which I
found independently by reading before opening B2's report and reproduced with my own probe. The complete list for the
last corrective round is at the end.

Candidate: the uncommitted working tree on `phase-9` over `da1398c5356eace3a687fb0c27b8114978eab139`, 55 paths. I
changed nothing in the repository. Expectations were written before the checklist, handoffs, earlier reports or new
code: `/tmp/claude-0/s/597193682272/scratchpad/p9/s26/rC2/expectations.md`. `rA2/report.md` and `rB2/report.md` were
read last, for the integration section only. No supplied-data game was played (none of the 16 examples I ran reads the
shipped data). Scratch: `/tmp/claude-0/s/597193682272/scratchpad/p9/s26/rC2/` (`ex-1.out`, `ex-2.out`, `mine/study.py`,
`mine/study-all.txt`, `rc-check/`, `i3/`, `probe/p1.ts`, `p2.ts`, `q1.ts` and outputs, `t-ten-config.json`,
`t-pins.json`, `eslint.log`, `tc-sim.log`, `tc-config.log`, `syn-c49.json`, `od-c49.md`).

## Commands run (Node 24.22.3, pnpm 12.26.0, from `denovo/`)

| Command | Result |
|---|---|
| `pnpm sim:run --syndications-example`, twice | exit 0 both; byte-identical; 2,864,041 bytes; sha256 cb9250e8…547a, equal to `f1c/example-1.out` |
| `python3 mine/study.py ex-1.out`: my own whole-number recomputation of every study case from the config figures (written by me; all fields incl. distance, losses, capital need, cash and capital gaps, funded, both bands, crossing distances, attainable flags, and the six sweep tallies) | 2,916 cases, 0 differences of any kind; all six tallies equal |
| `python3 rc-check/all.py` (the first review's exact-rational script, copied to my directory) on my output | 2,916 cases, 0 differences (was 162 one-cent differences) |
| 16 inherited examples in the base worktree and in the tree (`i3/run.sh`): abl, ndfi, warehouse, correspondent, customer-derivatives example and corrections, business-profit, entity-books, merchant, baas, batch-a, dealer, trust, servicing, equipment, group-example | 32 of 32 exit 0; 12 byte-identical; 4 (abl, ndfi, warehouse, correspondent) differ by 24 + 24 + 24 + 16 = 88 rows of accounts 2377 / 7187 with amount 0 and are byte-equal to the base once those rows are removed (my own structural check) |
| `pnpm exec vitest run` the ten syndication files + `packages/config` | exit 0; 39 files, 311 of 311 pass; ten syndication files 178 (26, 20, 26, 26, 13, 12, 12, 10, 23, 10); config 29 files, 133; slowest test 2.2 s |
| `pnpm exec vitest run` save, economy-game, treasury-policies | exit 0; 63 of 63 |
| `pnpm exec eslint` on the 48 changed or new `.ts` files; `pnpm --filter @denovo/sim typecheck`; `@denovo/config typecheck` | exit 0, empty log; exit 0; exit 0 |
| `pnpm exec tsx probe/p1.ts`, `p2.ts` (copies of the first review's probes) | total capital at the worked credit 2,625,243,043, legal 393,786,456; one credit led unprompted in month 23: 380,058,912 / 188,841,806 / 191,217,106, fee 956,086 |
| `pnpm exec tsx probe/q1.ts` (mine: standings the base engine admits, on the example's desk bank, invariants on) | below, integration (c) |
| read-only `git show` / `git log` on `origin/phase-9-checkpoints` (no fetch, no checkout) | first candidate's config and decisions (checkpoint 49), snapshot times |

## Evidence by criterion

| ID | Verdict | Evidence |
|---|---|---|
| C8 study | PASS | **Independence and arithmetic.** `bin/syndications-study.ts` shares no helper with production and stops the example on any difference; my own script, in Python integers from the config alone, agrees with all 2,916 printed cases on every field and with all six tallies. Cells by hand (shared cost from the installations): LOW $1B / $25M / 25 bp / 6 offered / strained / by revenue ($41,250.48 a month): kept 900,000,000, placed 1,600,000,000, fee 4,000,000, servicing 9,863,315, available 3 (demand), curve −79,500,576 … −19,484,001, no break-even, nothing recovered. BASE $3B / $75M / 50 bp / 12 / 1 seat / calm: unit 53,794,970; own costs first 1 credit, $48M, payback 11; by revenue ($68,669.87) first 3, $144M (above the band), payback 25; by risk weight ($57,714.20) first 2, $96M, payback 23. HIGH $10B / $75M / 100 bp / 24 / 3 seats / hold 0.1: unit 92,381,533, panel binds at 12, by risk weight first 2, $114M, payback 7; strained on own costs unit 92,138,059, first 1, payback 5. **Contract items.** Three prices × three paces × calm and strained × three seat counts × three banks × three credits × two holds, on own costs and both allocation bases; fixed (seat, platform, shared), per-unit ($150) and step ($4,000 at 25) costs to the seat's span; every change of sign (one in each case with a break-even, none reversed), distance, sustained payback or none; misses kept with causes. **Freeze.** `syndications.json` at checkpoint 6 (05:46:51 UTC) holds `bands`, `study`, fees, costs, hold, skin and panel as they are now; against the first candidate (checkpoint 49, extracted by me) only `source` differs, and only in its last sentence. No frozen figure moved in the corrective round. **History (C-1).** `b3/ex1.out` (07:19) has four sweeps, allocated only: 54/102 and 42/102 above at hold 0.5, 60/108 and 54/114 at 0.1; `bin/syndications.ts` at checkpoint 37 (07:19:46) sweeps `METHODS` only and at 38 (07:21:49) adds `BASES`; `b3/probe/p2.ts` (07:15:02) runs shared 0 and 2,600,000; economics docstring at checkpoint 35 (07:13:39); decisions first saved at checkpoint 45 (07:36:14). README, 9.26.28–29, STATUS and the log now say exactly this and lead with the allocated miss. **12 and B.** $3B is advice only (`lockedBySize: false`, example bank $40M of assets); fees in 7187, RI/HI 5.l; the light floor beside 12 §4.6 is said; the advice is never a target. Appendix B has no figure for this line (my grep), which no record says (C2-3). |
| C1 CLI | PASS | Real runner: `bin/syndications.ts` builds `createEngine(bankConfig, { checkInvariants: true })` and plays `engine.advance`; credits are put before the lenders by `ask`, default, payoff and the office county are invented and said so. **Led credit** from the printed legal limit 393,786,456: asked 4 × legal + 7 = 1,575,145,831; kept ⌊legal ÷ 2⌋ = 196,893,228 (the tenth, 157,514,584, is inside it); placed 1,378,252,603; ⌈placed ÷ 500,000,000⌉ = 3 parts 459,417,535 / 534 / 534; fee round(placed × 0.005) = 6,891,263; four journal entries each net to zero. **Boundary:** 10 × legal at hold 1 kept = legal, fee 17,720,391; one cent more, the tenth is legal + 1: not led, overline 393,786,456 / 3,544,078,105, no fee. **Servicing:** seven months recomputed (outstanding = ⌊placed × piece ÷ kept⌋, fee = round((open + close) ÷ 24 × 0.0025), remitted = principal + interest − fee, collected − remitted − fee = 0): all equal; implied rate constant at 6.5835%. **Default:** 30,522,710 + 741,251,444 + 606,478,449 = placed; ⌊86,639,778 × placed ÷ kept⌋ = 606,478,449. **Workout (new):** legal 386,924,079, asked 4 × legal, kept 193,462,039, placed 1,354,234,277; piece 192,480,352, written off 25% = 48,120,088, back 30% = 14,436,026; came off the parts 336,840,617 = ⌊placed × piece ÷ kept⌋ − ⌊placed × (piece − off) ÷ kept⌋; claim ⌊placed × back ÷ kept⌋ = 101,052,182; forgiven 235,788,435 (pro rata of the bank's net 33,684,062 is 235,788,434); 25 months of collections recomputed from 19 equal parts of 759,790 with 759,806 last: bank and participants equal every month (5,318,530 × 18 + 5,318,642 = 101,052,182), still-to-collect equal, custody 0, accounted = placed, no note left. **Purchases:** legal ⌊2,609,221,986 × 0.15⌋ = 391,383,297; Policy cap 195,691,648, signed one cent over (`Amount`) with a tier-4 part (`Grade`): both bought, 245,691,649, look 1,800,000, two log lines; Delegated cap 97,845,824, bought 147,845,825; Manual inside its own rule, 441,383,297; unsigned: 0 signed, 0 bought, 0 looked, all offers left, in every mode. Uplifts ln(1 + b(e^1.5 − 1)) for b = 0.12, 0.03, 0.06/0.94, 0.018/0.898 = 0.3491, 0.0993, 0.2007, 0.0675. |
| I2 | PASS (from captures, honestly dated) | `b3/checkpoints.out` (exit 0): data 2026-06-30-ba8e91da0b; quarter36 8,396,734; release45 41,821,950; income 910,094,266; assets 38,332,966,781; cet1 3,760,094,266; trailing retained 342,042,550, RAROC 0.20943, cost of equity 0.10895; severe peak 2,309,768,230 in month 141, both `failure: null`; 24 / 120 hashes 5d1e9fd025c5efcc / 1eaf2d0de9a80fc6, "Without syndication accounts" e43cf81c3f408aa1 / 16f33bb978fb6977; save 25,372,829 bytes (base 25,372,781). All equal STATUS. **The default game was last played before the corrective round** (builder 3, 07:10 UTC); the records say so. Inertness of the round read line by line: `loan-book.ts chargeOffLoans` (`stepped` is every record with draws, empty without an agent loan: the old branches); `material.ts` `formLoans` (`lead` undefined: old expressions), `trim` (first sort term 0, slice at `most`), `stepMaterial` (reached without a desk only with `rng`: same two draws in the same order; `tell` does nothing without an agent loan), `actOnLoans` and `participatedOut` (agent guards); `delinquency.ts` (one added function); `month/lending.ts` (`some` false gives `[]`; `recordPurchases` and `leadingDesk` behind `state.entityBooks?.syndications`); `settle.ts` (every edit behind `b.terms.syndication` or the line id); `catalog.ts` (registration at engine creation only; result unused in `loop.ts`); `index.ts` (an export). Added cost without a desk: one `some`/`filter` over at most 500 records in a month that draws nothing. Measured on the final tree by me: 12 inherited examples through the runner byte-identical to the base, and the 63 pin tests. The supplied default game after the round is the coordinator's chain to confirm. |
| I3 | PASS | 16 examples above, the eight named among them. |
| I4 | PASS | `git diff` over the named paths: `treasury-policies.test.ts:136` 108 → 109; `save.test.ts` and `economy-game.test.ts` (old pins kept as assertions on `beforeSyndications(state)`, every older proof wrapped the same way with its value untouched, one dated new inline pin at 24 and at 120 each); `previous-books.ts` (helper: drops the last two leaves, throws if either is non-zero or a desk or agent loan exists); `tools/verification/pins.ts` (dated comment, new pair); `data-schema/src/save.ts` 108 → 109. Nothing in `apps/web`, `packages/ui`, `packages/config/test`, `vitest.config.ts`, `package.json`, `game.json`; no snapshot, budget, timeout or discovery change. None of these files changed in the corrective round. |
| I5 | PASS | No bank name in config (`"label":"Participant"`); lint clean on 48 files; no `Math.pow/exp/log/random`, `**`, `Date.now`; 55 paths all under `denovo/` or `docs/spec/`, none under `apps/web`, the shipped data, `.github`, `.claude` or the root site; no URL, TODO or placeholder in the 693 added record lines. |
| I6, I7 | PASS | Invented panel and Phase 4's invented sellers; Buy and sale are read models with `proceeds: 0`; no screen. Nothing of §2.9 decided: the size is advice; 9.26.18 is recorded as reconsidered to conform with 4.10.1 and 9.P1d. See C2-1 for one hold that is not recorded. |
| D1 STATUS | PASS, with C2-1, C2-2, C2-5 | Diff: 92 lines added, 2 edited (both keep their earlier text). Approval paragraph against `run-phase.md` "Authority and startup": all six bullets, the split instruction, the fail-safes, "only on the owner's explicit `/run-phase 9`", the scope sentence, the two runner installations (8dc0fb92: the command file only; da1398c5: the command and three files under `.claude/phase-9/`, checked with `git show --stat`), no PR, release or Phase 10: nothing overstated. Both in-run instructions recorded. Run table row 26 "local verification pending", CI PENDING. Open items 1–23: each has a safety reason, a destination and a closure check; none defers a row-26 exit test or a common-contract requirement (item 23 is a recorded default on projections with the guidance under test; item 16 is the swaps desk's convention). Interruptions: `rA-attempt1/`, `f1b/` and checkpoint 88 "takeover" (14:37:51) bear the paragraph out. Every figure equals the example or the captures (worked credit, default, note, study tallies, installations, funnel shares, +48 bytes, 178 / 1,090 / 86 / 788 / 133 / 169 from `f1c/t-batch.json`). |
| D2 log | PASS | One Stage 26 entry, 80 lines from heading to last line, one table, no file list, names the config file; every table figure checked against my output. |
| D3 OWNER_DECISIONS | PASS, with C2-1 and C2-4 | 39 rows, four cells each. Against checkpoint 49: all 33 first rows present under the same numbers; revised and reconsidered rows keep their first text (9.26.6, 15, 18, 19, 20, 24, 27, 32 as prefix; 9.26.28's last sentence quoted; three location cells moved to the end of their cells). Rows tested against code or a command: 9.26.6 (`service`: claim = ⌊placed × back ÷ kept⌋; example to the cent), 9.26.7 (`highestStress` 3: $200M ÷ 3 = $66.7M > $60M), 9.26.13 (`through`, the cure branch), 9.26.15 (`ruledPurchases` gone from `packages/`; `lending.ts` passes the orders unchanged), 9.26.19 (`ruleInForce`, `purchaseFacts`; `player/defaults.json` balanced: staffing delegated), 9.26.20 (`settle.ts:414` `b.converts`), 9.26.21 (schema refine), 9.26.26 (12 × 2,500,000 ÷ 0.005 = $60M), 9.26.27 (`partsOutstanding`, `used += wanted`), 9.26.28–29 (snapshots above), 9.26.31 (`selectors.ts:219`), 9.26.32, 9.26.34 (`material.ts` `draw = Infinity`: troubled → 60 days and collateral sold, nothing else), 9.26.35 (`recoveryDue`: 19 parts, odd cents last), 9.26.36 (`execute` keeps a credit while a note stands; `completed` only with no credit and no cost), 9.26.37 (`catalog.ts`), 9.26.38 (162 rows, one cent, 90 cents at most, measured against `b3/example-1.out`), 9.26.39 (`whole(…, 1, offered)` at submission; `Offer` not logged). No row claims more than the code does. No row is a §2.9 matter or contradicts 4.10.1, 9.P1a–f or 12 §1. |
| D4 README | PASS, with C2-2, C2-3 | Commands reproduce (the third is the supplied default game: read from captures only, by instruction). Every figure I compared equals the output: timing table, worked credit and journal, boundary, servicing table (all seven rows), default, workout table, uplifts, purchases table, leaving, the quarter's row, hand curve, base table, six-row tally table, paybacks 7–118 and 5–98, $8,576.89 / $64,822.33, installations, expected fees and servicing with 0.5% / 0.7% and 6.3% / 6.9%, funnel table. "Corrective round 1" is true: against `b3/example-1.out`, `timing`, `led`, `boundary`, `servicing`, `default`, `windDown`, `profitability`, study bands, installations, funnels and every tally are equal; `purchases` changed, `workout` is new; 162 study rows, all ($10B, $75M, hold 0.1), differ by one cent in servicing and unit and by at most 90 cents downstream, no decision field. 17 relative links added by the stage: every file and anchor resolves once. |

## Earlier findings in this portion

| Finding | State | Evidence |
|---|---|---|
| C-1 (blocking): the study's reading said to be written before it was run | **Closed** | History re-verified by me from the snapshots (above). README "How the reading came about", 9.26.28–29, STATUS and the log tell it as it happened, lead with the allocated miss, and carry the headline observations: 54 / 42 of 102 above the band; the own-costs basis added after the first results and close to a restatement; 0 led unprompted at the three installations; the line as built favours small banks; more than half the unit revenue is servicing the old overline earns; one light seat. |
| C-2 (blocking): records said more than the code | **Closed** | The three statements are now true of the code (held piece: A2's 12 driven runs; A/B note: my recomputation of `workout`; rule: B2's twins) and the counts are the measured ones. |
| C-3 (blocking pending the owner): 9.26.18–19 | **Closed by conformity** | The rule advises; 9.26.19 states the house's figures by hand where no rule was set and the mode a desk opens in; the rule follows a conversion; STATUS says no decision is pending and why. |
| N1–N3 (band a restatement; servicing the overline earns; light seat) | Open, recorded | STATUS open item 9, 9.26.28–29, README: reason, Stage 36 and Phase 12, closure. |
| N4 (float half-cent) | **Closed** | 0 of 2,916 by two independent scripts. |
| N5 (approval paragraph, stale "Starting a session") | **Closed** | All bullets present; `STATUS.md:447` and "Starting a session" point to the run. |
| N6 (closure checks of items 5, 6, 8, 14) | **Closed** | Each now names its check. |
| N7 (handoff counts) | Not in the records; the files hold 12 and 12 now. |

## Findings of my own (all non-blocking; none changes code)

- **C2-1. An unrecorded default: by hand too, the desk leads nothing while the bank is not well capitalized.**
  `businesses/syndications.ts:237–238` gives the reason `Capital` in every mode (`syndication-lifecycle.test.ts:785–796`
  asserts it for `manual`; my `q1.out` shows it), and the credit is then made the old way without a fee. 9.26.33 records
  the same hold for a run; no row, README or STATUS line records it for capital, and the `policyInForce` docstring reads
  as if only a department head held back. It is the swaps and securitization desks' line (`swaps.ts:106`,
  `securitization.ts:94`), so it is no new kind of gate, but it is a hold beyond what law requires (12 §1) and a default
  of the stage (CLAUDE §8.8). Safe to carry to the records edit: tested, inherited, and no record says the contrary.
  Destination: the last corrective round's records (extend 9.26.33 or add a row, with the other course "leave leading
  to the player by hand"; one clause in README "Authority and timing" and in STATUS "Preserve"; name it for the owner's
  information beside 9.26.18). Closure: the row matches `lockSyndications`, and Stage 35's lock-reason guidance test.
- **C2-2. README quotes a figure the command does not print.** "total capital as last reported $26,252,430.43" (README
  "The worked credit") is true (my `p1.out`: 2,625,243,043) but appears nowhere in the example's output; only the legal
  limit does. The unprompted-lead probe is marked "not printed by the example"; this one is not. Destination: the same
  edit (say it is 100 ÷ 15 of the printed limit, from a probe). Closure: the sentence.
- **C2-3. No record says appendix B is silent on this line.** 9.P1 asks for hand examples against 12 and B and for W8
  bands where they are silent. The records compare with 12 and call the bands judgment; one sentence that appendix B
  gives no syndication fee, team or break-even range is missing. Destination: README "Break-even study". Closure: the
  sentence.
- **C2-4. 9.26.10 understates the code slightly.** "Expiry or weak compliance suspends leading": an operational
  incident's tail suspends it too (`syndications.ts:224`, `!!s.incidents.tail`; the restart check in `lifecycle.ts:133–135`
  reads the same). One clause. Destination: the same edit.
- **C2-5. "Waiting on the owner" and open item 23 disagree in emphasis.** Item 23 says the hold is "for the owner to
  reconsider with 9.26.34"; "Waiting on the owner" names only 9.26.18 for information. Add 9.26.34 there (and C2-1).
- Observation, no action needed now: the `servicing` section prints no loan rate, so interest is checked only through
  its constancy (6.5835% every month); the fee, principal, split and remittance are recomputable from what is printed.

## Integration

**(a) Coverage.** 55 paths (`git status --porcelain`). A2 cites or linted the foundation, book, desk, material,
loan-book, lending, catalog, coa, schema, save and pin tests, the desk, held, property and arithmetic tests; B2 the
policy, routes, settle, selectors, lifecycle, profit, health, loop, month files, decisions and the purchases,
lifecycle, reconciliation and conditions tests; I took the four records, `bin/run.ts`, `bin/syndications.ts`,
`bin/syndications-study.ts`, `syndication-economics.ts`, `syndications.json`, the study and example tests. Files
neither report cites by name, read by me line by line against the base: `config/data/businesses/authority.json`,
`config/src/authority.ts`, `bank.ts`, `index.ts`, `data-schema/src/save.ts`, `sim/src/save/identity.ts`,
`businesses/agency-license.ts`, `books.ts`, `entity-validation.ts`, `validation.ts`, `health.ts`, `profit.ts`,
`lifecycle.ts`, `game/decisions/index.ts`, `game/month/business.ts`, `game/loop.ts`, `sim/src/index.ts`,
`credit/delinquency.ts`, the round's `selectors.ts` change. Each mirrors the customer-swaps hook beside it or is
guarded by the desk; no finding. Checklist: R1–R5 A2; R6–R9 B2; C1 A2 and me; C2, C3 A2; C4, C6, C7, C9, C10 B2;
C5 A2 and B2; C8 me; C11 A2 and B2; I1 A2 (broken in B2-1's state); I2 A2 and me; I3 me; I4 A2 and me; I5 A2 and me;
I6, I7 B2 and me; D1–D4 me. Nothing uncovered.

**(b) Boundaries.**
- Rule and lifecycle: the purchase record sits on the governing desk every month, effective or not (`open: "runoff"`
  in my probe), and on no desk once the last is discharged (B2 `q1`, discharged rows). The rule follows a conversion.
- Forecasts and servicing: A2's held-piece runs and B2's `q5` meet at `month/lending.ts:69` and `material.ts`
  `stepMaterial(rng | null)`; a note's collections are the same in a forecast and the game. Open item 23 records the
  projection gap.
- Records against A2's findings: open item 18 says what A2's NB2 read (opening month, the month a piece falls behind
  and the month it catches up; "read", not measured, as A2 says); open item 22 and 9.26.35 say what A2 measured (2,005
  cases, a cent or two in months 6–23, up to 18 cents for two notes at month 24, totals equal); open item 23 carries
  A2's figures (piece about 7.5% of capital; NII 5.5% lower over 24 months for a missed payment; 21–23% and 45–48% of
  the piece in net charge-offs; loans at 12 months half the twin's) and the three gaps (a)–(c). A2's two smaller
  figures (0.5% for a paying piece, 1.9% under the severe scenario) are left out; nothing is overstated.
- Records against B2-1: nothing in the records claims the state works, and nothing records the defect yet. When it is
  fixed these lines change: STATUS top paragraph ("one corrective round followed"), run table row 26 ("corrected in
  round 1 of at most 2"), "Review and correction" (a second round and its cause), the focused-check counts (178 / ten
  files; 1,090 / 86; 788 / 39) and "Waiting on the owner"'s range; README intro ("One corrective round followed"),
  "Stage 26 verification" counts, a "Corrective round 2" subsection; the log's corrective paragraph and "Focused
  checks" row (the entry is at 80 lines: it must stay about that, with one table); OWNER_DECISIONS header note and a new
  row for the course taken, and the range "9.26.1–39" (STATUS twice, the log once). The example's bytes do not change
  unless its output does.
- Is B2-1 reachable from A's portion? Yes: `invalidSyndications` (`syndications.ts:495`, called from
  `businesses/validation.ts` at every tick, load and packet) calls `invalidPurchases` for every close it reads: the last
  two at a tick, the whole history at a load.

**(c) Siblings of B2-1: every place the stage assumes a sign, a denominator, an optional field or a standing.**
My probe `q1.out` (the example's bank after its worked credit, real runner, `checkInvariants: true`):

| Condition | File:line | Result | Class |
|---|---|---|---|
| Total capital as last reported below nothing, a live desk | `syndications.ts:175` (`purchaseFacts`), `:482–484` (`invalidPurchases` `whole`) | −1: `1 invariant failure at month 16: [corporate.ownership] Invalid syndication close`; invariants off: plays, reload refused. **Also with the desk in runoff** (`open: "runoff"`, same failure). **Also after capital recovers:** negative for one month, then three ordinary months: the save is still refused, because a load re-reads every close (`capital` in the closes: −1, 2,603,221,241, 2,589,422,122, 2,574,271,092). By reading, a forecast packet of such a state fails the same check. | **BLOCKING** (= B2-1; can throw and leaves a save that cannot be loaded) |
| Capital exactly 0; legal limit 0 | `material.ts:155` clamps, `syndication-policy.ts:105, 109` clamp | two months, reload, same hash | fine |
| Not well capitalized | `syndications.ts:238` | plays, reason `Capital`, reload same hash | fine (C2-1 on its record) |
| Held by an order | `syndications.ts:144` (`policyInForce`), `:177–178` (`purchaseFacts`) | plays, reload same hash | fine |
| Parts bought and held (the recorded `outstanding` must be whole cents) | `:161–166`, `:483` | 33,333,333 bought and held 14 months: whole every month, no throw | fine |
| `mulDivFloor`, `mulDivCeil`, `big` throw on a zero whole or a negative amount | `syndication-book.ts:62–76`, used by `alongside`, `others`, `held`, `shared` | not reachable: `leadTerms` (`:153`) never leads with a limit of nothing, `allocate` is called only with `placed > 0`, the checks at `syndications.ts:517–524` hold balances and notes inside the piece | latent, not a defect |
| `service` throws "A retained piece grew" / "moved the wrong way" | `syndication-book.ts:229, 242` | not reachable: a kept loan's balance is only ever lowered (`material.ts:236` inside the two tight brackets `loan-book.ts:462–466, 540–545`; registration refuses products that draw later, `catalog.ts:464–467`) | latent |
| Ramp divides by the route's months | `syndications.ts:234` | a lock is always at least a month after `paid`: Infinity at worst, held to 1; never NaN | fine |
| The look paid must equal the looks of every signed part on offer | `:488–490` against `game/programs.ts:498–505` | holds: the marketplace looks into every such part before any cut, and offers change only after the month's buying (`month/lending.ts:247`) | fine |
| `agreement` throws where a case is gone; `d.paid <= b.effective`; `exit` against status `runoff` | `syndications.ts:112–116`, `:510`, `:513` | as the swaps desk; cases are never removed and a restart does not move `effective` (`lifecycle.ts`); B2's lifecycle runs with invariants on | fine |
| Read models: shares of nothing | `syndications.ts:461, 467` (`retainedPieces`), `syndication-routes.ts:115, 121, 122, 134` | every denominator guarded | fine |
| Empty panel, a retained piece of zero, month 0, no producer | config schema (`pos`), `syndication-book.ts:153` (`leadTerms`), `?? 0` at `syndications.ts:175`, reason `Hiring` | cannot arise or handled (exit before the first hire: open item 16) | fine |

One blocking sibling, B2-1 itself, wider than B2 stated in two respects: the desk need not be effective, and one bad
month spoils every later save.

**(d) Tests together.** Ten syndication files 178 of 178; with `packages/config` 39 files, 311 of 311.

## Combined state of the stage (from rA2, rB2 and this report)

**Blocking: what the last corrective round must fix.**
1. **B2-1.** A live desk (effective, suspended or in runoff) on a bank whose total capital as last reported is below
   nothing fails the tick invariant and leaves a save refused at load, for good once one such month is in the desk's
   history; the same bank with no desk plays and reloads. `businesses/syndications.ts:175` and `:482–484`. Shown fixed
   by: a committed test through the real runner with invariants on, capital as last reported below nothing, for an
   effective desk and for one in runoff: the month plays; save, reload and identical continuation; a forecast and a
   forecast packet from that state; the rule proposes nothing; a signed order is handled as for a bank with no desk;
   and a later month with capital restored still saves. `rB2/q6.ts` and my `rC2/probe/q1.ts` passing. The course taken
   (hold the recorded fact at nothing, or admit a negative figure in the check) recorded as a default with its other
   course. No other code need move.
2. **The records of that round**, in the lines listed under (b), with the first texts kept and the log entry still one
   entry of about 80 lines with one table.

**Non-blocking, each with destination and closure.**
- Required in the same records edit (no code): C2-1 (the capital hold on leading in every mode: a row or an extension
  of 9.26.33, README and STATUS clauses, for the owner's information), C2-2 (the capital figure not printed), C2-3
  (appendix B silent), C2-4 (incident tail in 9.26.10), C2-5 (9.26.34 under "Waiting on the owner"). Closure: the
  sentences match the code; a fresh review reads them.
- B2's non-blocking 2 and 3 (an order "outside the rule: suspended" reads oddly; log and change-list lines print raw
  cents): add both to STATUS open item 13. Stage 35; closed by its browser test of the purchase guidance.
- A2 NB1: STATUS open item 23, as written. Owner with 9.26.34; Stages 27, 35, 36; closed by a twin test at each late
  standing or the owner's confirmation with the three gaps written in.
- A2 NB2: open item 18. Stage 27; closed by its both-book settlement test of an opening month, a miss and a cure.
- A2 NB3: 9.26.35 and open item 22 (corrected); open item 20 stays until a committed `playAlong` test on a led
  property loan (Stage 27).
- B2 N3, N4, N5: open items 16 (Stage 34), 17 (Stages 27 and 35), 11 (recorded default).
- Open items 9 and 10 (the allocated misses; credit sizes that do not grow with the bank; no bank of $3B of lending
  played with a desk): Stages 34 and 36, Phase 12; closed when the acceptance record carries the allocated result
  against a band set for it and a supplied-data game with a desk reports its led credits.
- Open items 12–15, 19, 21 as recorded.

## Outstanding work I consider assigned to later stages
Stage 27: real participants and sellers, failure to fund, sell-down, both-book accrual convention, two notes of one
product. Stage 34: volumes of a bank of size with a desk; exit before the first hire. Stage 35: screens, wording,
money formatting, the hold of a late piece said on screen. Stage 36 and Phase 12: the band misses, credit sizes against
bank size, long desk histories. Phase 10: Buy and sale closings. Coordinator: the chain, W13, discovery counts, CI.

## Could not verify
- The supplied default game on the corrected tree (by instruction; inertness shown by reading, by 12 byte-identical
  runner examples and by the pinned fixture games).
- The 20 inherited examples I did not run, except through `f1c/after` and `b1/base`.
- The owner's two in-run instructions and the cause of the interruptions, beyond their agreement with my brief, the
  scratch directories and checkpoint 88.
- A forecast whose own projected capital falls below nothing with a desk (B2-1's reach inside projections): by reading
  only.
