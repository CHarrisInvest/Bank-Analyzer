# Stage 26 — reviewer A (foundation and the agent desk) — report

**Verdict for this portion: FAIL** — two blocking findings (B1, B2). Everything else assigned to me passes.

Candidate: the uncommitted working tree on `phase-9` over base `da1398c5356eace3a687fb0c27b8114978eab139`
(coordinator's review tree 32e725d7). I changed nothing in the repository. Expectations were written before the
checklist, design note, handoffs or new code were opened: `rA/expectations.md`. Probes and their outputs:
`rA/probe/p1…p7.ts|.out` (run with `pnpm exec tsx` from `denovo/packages/sim`, Node 24.22.3). No supplied-data game
was played; every probe uses the builders' invented fixture bank (`test/syndication-fixture.ts`, and the invented
macro/industry/market fixtures for the driven-economy probe).

## Blocking findings

### B1. A month that draws nothing breaks the books when a led piece is behind (I1, C10/5.9.14, C11; review item 4)
- Where: `packages/sim/src/game/month/lending.ts:69` (keeps every agent record in a non-drawn month),
  `packages/sim/src/bank/loan-book.ts:662–669` (moves only PAYING records with their cohort;
  `moveWithCohorts` skips `stage !== PAYING`), against `bank/material.ts materialProblem` (:800 ff.).
- What is wrong: in a month with `drawn === false` the grid's delinquency is stepped pooled (`apart` undefined),
  so the late slots of the cohort roll on, while a led piece that is behind keeps its record frozen in the stage
  and at the balance it had. The record then claims more of that stage than the cohort holds.
- Evidence (`rA/probe/p4.out`, `p5.out`): invented bank with the fixture economy, one `ci_term` credit led, the
  borrower pushed into trouble in its own economy (stage 1), then `engine.playAlong(game, consensusPath, 1)` with
  invariants on → `1 invariant failure at month 10: [bank.books-tie-to-ledger] loans kept one by one are more of a
  stage of a ci_term cohort than the cohort has there`. With invariants off the three driven months run, the
  record stays `{stage 1, 201,247,419}` while the cell's slot 1 falls to 186,236 → 181,692 → 271,887, the desk
  services nothing (`rows [[0,0,0,1408731936]]` each month), and the resulting game **cannot be saved and
  reloaded** (`SaveError: the save does not tie out: … more of a stage … than the cohort has there`).
- Why it matters: per-tick invariants (CLAUDE §2.6, §5; I1) fail on a public engine path (`playAlong`: `bin/run-stress.ts:78`
  and `bin/industry-stress.ts:59` build their engines with `checkInvariants: true`, and `bin/run.ts:630` does unless
  `--no-check` is passed), with nothing but this stage's
  feature active; the state it leaves is refused by its own save (C11). Stage 27 ("through reload and failure"),
  33 and 34 (combined shocks on forced paths) depend on it. Before the correction (builder 2's 9.26.24) such a
  month dropped all records; the correction handles a paying piece only. The existing test
  (`syndication-lifecycle.test.ts:462–470`) drives two months with a paying piece only.
- In a forecast (the projector runs without invariants, on a copy) the same frozen record does not throw; the
  participants' stock is simply constant for the whole horizon (`p3.out`: 18 months at 962,664,205 at stages 1, 2,
  3; 529,465,315 at stage 4). No persistent damage there; noted for reviewer B (C10 accuracy).
- Fixed when: a test plays a game whose led piece is at each late stage (missed, troubled, 60, 90, liquidation)
  through `engine.playAlong` for several months with invariants on, then saves, reloads and continues identically
  in its own economy with 2377 at zero and every cent placed accounted for; and the same state forecasts with
  the participants' share moving with the cohort rather than frozen (or the freeze is a recorded default).

### B2. An A/B-note workout on a led piece does not share the loss pro rata: the participants' share of the B note is collected by no one (R2)
- Where: `bank/material.ts:688–696` (`restructure`: `back = round(written × program.recovered)` goes to
  `out.recoverable`, scheduled for the bank by `loan-book.ts:509 scheduleRecoveries`; the agent event carries
  only `written`), `businesses/syndication-book.ts:194` (`forgiven` reduces the parts with no cash) and
  `syndications.ts:383` (`loss: r.loss + r.forgiven`). `workouts.json` `abNote`: `forgiven 0.25`, `recovered 0.3`,
  `families: ["cre"]`; seven of the eight led products are family `cre`.
- Evidence (`rA/probe/p4.out`, the program made to apply to `ci_term` by an invented config; the code path is the
  same for every product): piece 192,532,841 behind at 60 days, player orders `restructure` with `abNote`.
  Bank: forgiven 48,133,210 (25%), 14,439,963 (30% of it) scheduled and then received in cash over the next 30
  months (`bank cash from entries named recover* 14439963`). Participants (5.0× the piece): `forgiven`
  240,666,050 recorded as loss, later proceeds or recoveries **0**. Pro rata of the bank's own net loss would be
  about 168.5M; their share of the B-note collections, about 72.2M, is never collected or remitted.
- Why it matters: row 26 / R2 requires losses and collateral proceeds to pass through pro rata exactly once;
  07 §17 makes the collectible share of an A/B write-off cash collected in months 6–24. Here the bank bears 70%
  of the write-down on its piece and the participants 100% on theirs. No cent of the bank's ledger is wrong, but
  the desk's close, log ("Participants lost …") and `loss` KPI are, and Stage 27 inherits it as the loss it must
  tie on a second book. 9.26.6's record ("every cent placed is accounted for once through payoff, write-down,
  liquidation and foreclosure") does not disclose it; no test covers a program with `recovered > 0`
  (`syndications.test.ts:296` tests forgiveness with no recovery).
- Fixed when: either the participants' share of scheduled B-note collections is collected and remitted through
  2377 as it comes in (test: participants' forgiven − recoveries = exact pro rata of the bank's, to the event's
  rounding cent, custody zero each month), or a program with a collectible share is refused on a led piece as
  `sell` and `participate` are, with the default recorded in OWNER_DECISIONS and a test of the refusal.

## Evidence by criterion

| ID | Verdict | Evidence |
|---|---|---|
| R1 | PASS | `material.ts:358–363, 417–422` (`formLoans` with `lead`), `syndication-book.ts:124–133` (`leadTerms`). Probe p1: K 2,625,243,043 → legal 393,786,456 (15%, BigInt), hold 0.5 → kept 196,893,228; asked 3×legal+123,457 = 1,181,482,825; placed 984,589,597 in parts 492,294,799 / 492,294,798; engine identical. Refused lead falls to the unchanged overline (`syndications.test.ts:174–203`, `syndication-desk.test.ts:200–217`). One funnel: `available -= asked` unchanged, `book.pending` 0. |
| R2 | **FAIL (B2)**; otherwise PASS | p1: six months of principal, interest and skim recomputed from the loan record, the grid's coupon and BigInt shares, by part; then a default over 46 months inferred from the record's stage and balance alone. Every journal line of `syndications.collected / remitted / servicing` ties to the cent; 2377 closes at 0 every month; totals principal 21,804,670 + proceeds 529,531,712 + loss 433,253,215 = 984,589,597 placed; bank piece 4,360,387 + 86,639,778 + 105,893,063 = 196,893,228 kept; participants' loss equals floor(bank loss × placed ÷ kept) exactly. |
| R3 | PASS | `syndications.ts:375–377, 430`; 7187 → RI/HI 5.l (`coa.json`). p1: fee by hand round(984,589,597 × 0.006) = 5,907,538 = journal `[cash +, 7187 −]`, once; no `agentFee` entry in the six later months. p7: led vs no-credit game differ in month-15 income only by the piece's own interest and fees, Fed-balance interest and the 7187 fee (4,922,331 = 0.5% of 984,466,140): nothing on the piece kept, no second origination fee. |
| R4 | PASS | p7, three twin games (led, old overline, no credit): grid and ledger loan account +196,893,228 (the piece kept, not the 1.18B asked); capital exposure +195,908,005 and RWA +196,448,107 at the same 0.995 ratio as the overline's; allowance +1,826,531, exactly half the overline's 3,653,062; no capital item for the participants; 2377 = 0. `retainedPieces` (`syndications.ts:441–463`) apportions, does not add. |
| R5 | PASS | Limit is `material.lendingLimit.shareOfCapital` 0.15 of total capital as last reported (`lending.ts:188`, `material.ts:151`), 05 §4.4. Through the runner (`syndication-desk.test.ts:200–217`): kept = legal at 10 × legal with hold 1; one cent more is not led (the agent's tenth would be legal + 1) and only the old overline at the limit is made, no fee. Unit and property: `syndications.test.ts:93–140`. Not a tautology: `leadTerms` rejects via `least > limit`, and `invalidSyndications:531` re-checks `retained ≤ min(legal, house)` on every close. Later fall in capital: the piece is not forced down, `use` can exceed 1 in the read model; same as every existing loan (limits bind at origination only). Same-borrower aggregation: not modeled, recorded (9.26.12, STATUS open item 12) and safe (the base engine draws a name per loan and aggregates nowhere). |
| C1 | PASS | `syndications.json` schema 1; `config/src/syndications.ts` `versioned` strict objects with refinements (extra key, wrong version, unordered fees, duplicate products refused in `syndications.test.ts:28–37`); `bankConfig.syndications` (`bank.ts:140, 252`), `index.ts:144`; `registerSyndications` (`catalog.ts:437–468`); state `EntityBooks.syndications?`, `MaterialLoan.agent?`; events in business log and change list; integer cents with BigInt shares; panel named by label and number. Nits N5, N6 below. |
| C2 | PASS | `month/business.ts:44, 63, 85, 103`: lock (order, standing, cost on prior information) → clearing (panel room) → originations (led in `formLoans`) → opex → corporate 11a, before funding and tax (`syndication-desk.test.ts:146–158`). Capital for the limit is last month's (`lending.ts:188`). An order for another month is refused at submission (`syndications.ts:121`; test `:75–96`). |
| C3 | PASS | One funnel (R1). Old skim skips agent loans (`material.ts:740`); p1: 7160 activity = old overline skim + desk skim each month, with the would-be double charge shown (about 200,580 a month) and absent. p2: payroll 8110 by source: the desk's 1,600,000 appears only under `syndications.office`; `staff.paid` and headcount are those of the twin game without a desk. |
| C5 timing | PASS (note N1) | p2: build filed 1, plan review due 3, earliest 9; still `building` and commitment refused through month 9; partner earliest 6, effective 6, commitment accepted and funded 7. p3(a): with consent renewed in month 9 the build is effective in 9, exactly six turns. |
| C11 | PASS except B1 | `SAVE_VERSION` 109, `RULE_VERSION` 52, no migration (`git diff` of `sim/src/save`: one line). `save.test.ts:217–222` refuses v108 with "made by an earlier build" (passes). `invalidSyndications` (`syndications.ts:488–548`) re-executes each close, ties credits to agent loans, 7187 to the desks' fees and 2377 to zero; corruptions refused (`syndication-desk.test.ts:406–431`). `agentEvents` is transient and a save holding it is refused (`:491`). p3(c): saved mid-default, reloaded three months on, continued five: identical hash. |
| I1 | **FAIL (B1)**; otherwise PASS | All focused files run with `checkInvariants: true`; 46-month default path in p1 clean. |
| I2 | PASS | `previous-books.ts beforeSyndications` removes the last two leaves of balances and of every period's activity and closing, throws if either is non-zero or a desk or agent loan exists; `save.test.ts` and `economy-game.test.ts` assert the Stage 25 values on it (`6d0fc3979c11bd26` / `6390585f5865f438`, `af493b8d9fe27a7f` / `4081e8d364565b8f`) and every older proof on top of it, values untouched; both pass in my run. One dated re-pin each, and `tools/verification/pins.ts`; captured `b1/default-game.out` and `b3/checkpoints.out` print the new pair and "Without syndication accounts" = `e43cf81c3f408aa1` / `16f33bb978fb6977`. Without a lead `formLoans`, `trim`, `participatedOut`, `lending.ts:69` and `loan-book.ts:662` take their old branches (read line by line). |
| I4 | PASS | Existing test files changed: `save.test.ts`, `economy-game.test.ts` (wrap with `beforeSyndications`, one new assertion of the old pin, one new inline pin each at 24 and 120), `previous-books.ts` (helper added), `treasury-policies.test.ts:136` (108 → 109). No snapshot, budget, timeout, discovery or config of the test runner touched. |
| I5 | PASS | No `Math.random/pow/exp/log`, `**` or `Date.now` in the new or changed engine files (eslint clean); Set/Map uses are insertion-ordered or membership only; figures in config. |

## Commands run
- `pnpm exec vitest run packages/sim/test/{syndications,syndication-desk,syndication-conditions,material,programs,sales,save,economy-game,treasury-policies}.test.ts packages/config` → 38 files, 307 tests passed, 0 failed.
- `pnpm exec eslint` on the 28 changed or new files of my portion → clean. `pnpm --filter @denovo/config typecheck`, `pnpm --filter @denovo/sim typecheck` → clean.
- Probes p1–p7 (above). p6 (a led CRE credit through the runner) could not be made: neither fixture bank closes a CRE loan.

## Non-blocking findings
- N1. No test shows a build effective at exactly six turns: the fixture's consent always lapses at month 9, so tests show `earliest: 9`, the last blocked turn, and effectiveness a turn or more later after renewal. The engine does it (p3a). Safe to defer: inherited lifecycle, partner route exact. Destination: the corrective round (one assertion with a renewal signed in month 9), else Stage 36's per-line evidence.
- N2. Seven of eight led products are CRE, and no test or example leads one through the month runner: foreclosure with property taken in kind and balloon renewal (`matureMaterial`) of a led piece are covered only by `service` unit tests on invented events. I checked the event chain by reading (`material.ts:531–581`, `:245–269`): consistent, and `service` throws on any path that is not. Destination: Stage 27 (both-book loss transfer), which needs a fixture bank that lends CRE; closed by a runner test through foreclosure and a balloon.
- N3. Opening month: the bank accrues half a month on its piece (p7: +540,102) while participants are paid nothing until the next month (9.26.13, recorded). Nothing of theirs is kept by the bank. Destination: Stage 27 must settle both books on one convention.
- N4. Each close keeps the whole tape, rows and book (`Close = Plan & execute()`), so a desk's history grows with months × credits and is re-executed in full at load. Fine at stage scale; to be read with long histories (reviewer B's C11, Stage 36).
- N5. The last month's doubled payroll is a literal 2 (`syndications.ts:195, 538`), as in `swaps.ts:109`. Phase 12 cleanup with the swaps desk.

## For reviewers B and C
- B: forecasts of a game whose led piece is behind freeze the participants' figures (B1). `leadingDesk` (`syndications.ts:308`) leads for the first desk with room only.
- C: 9.26.6 and 9.26.24 in OWNER_DECISIONS and the STATUS handoff state more than the code does (B1, B2).

## Could not verify
- A led CRE credit through the real runner (N2). The CLI example and study (reviewer C). W13, the chain and the supplied-data game (coordinator).
