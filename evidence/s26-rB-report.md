# Reviewer B — Phase 9 Stage 26 (Syndications, ID 20) — final report

Portion: purchases, the purchase rule, control modes, routes, lifecycle, reconciliation, forecasts.
Candidate: the uncommitted working tree over `da1398c5` on `phase-9` (51 changed or new paths, unchanged by
this review). Expectations were written first (`rB/expectations.md`), before the checklist, design note,
handoffs or new code were opened. Reviewer A's and C's directories were not read.

## Verdict: FAIL

Two blocking findings. F1 is a defect (an invariant failure in `engine.playAlong`). F2 is the default
9.26.18, which I judge not clearly permissible without the owner. Everything else assigned to me passes,
with five non-blocking notes.

## Commands run (Node 24.22.3, pnpm 12.26.0, from `denovo/`)

| Command | Result |
|---|---|
| `pnpm exec vitest run` syndication-purchases, -lifecycle, -reconciliation, -conditions, programs, business-authority, business-profit, business-service, business-catalog, forecast-closure | 10 files, 219 tests pass (36 s) |
| `pnpm exec vitest run` policies, automation, operations-policies, regulation-policies, treasury-policies, material, sales, credit-game, syndications, syndication-desk, syndication-example, syndication-study, `packages/config` | 41 files, 350 tests pass (44 s) |
| `pnpm exec eslint` on 18 files of the portion (policy, routes, syndications, selectors, lifecycle, profit, health, catalog, loop, month/lending, month/business, loan-book, config schema, four tests, fixture) | clean |
| `pnpm --filter @denovo/sim typecheck`, `pnpm --filter @denovo/config typecheck` | clean |
| Nine probes of my own, `pnpm exec tsx rB/p1.ts … p9.ts` (invented fixtures only; outputs `rB/p1.out … p9.out`) | see below |

No supplied-data game was played. No file in the repository was created or changed.

## Evidence by criterion

| ID | Verdict | Evidence |
|---|---|---|
| R6 adverse selection | PASS | `game/programs.ts` `purchaseRisk` (unchanged) is carried on the cohort bought through the desk path (`game/month/lending.ts:193-196`). My probe p2: a part of odds 0.12 bought at the standard look lands in the grid with risk 0.200682; by hand ln(1 + (0.06/0.94)(e^1.5 − 1)) = ln(1.222235) = 0.20068. Relationship cuts the odds at offer time only (`relationshipWith`, most 0.75): 0.12 → 0.03, uplift 0.3491 → 0.0993 unlooked-at. It is reduced, never removed (inherited Phase 4 figure). Tests `syndication-purchases.test.ts:196-256` count populations independently and use fixed seeds. |
| R7 diligence | PASS | p2: one entry `loans.diligence` Dr 8330 600,000 / Cr 1120 600,000 in the month signed, none the month after, none for an order the rule refused, the same order a month later refused at submission. Residual hidden share 0.12 / 600⁄9,400 / 180⁄8,980 checked in `:259-296` against counted outcomes of 3,000 seeded purchases a level. A second look at a part that stayed on offer is a second signed order (see N4). |
| R8 purchase rule | PASS (design subject to F2) | `agents/syndication-policy.ts:38-145`; bounds from `businesses/syndications.json` `purchase` through `purchaseBounds` (`syndications.ts:146`), strict zod (`config/src/syndications.ts:24-27,48`), the legal share from `material` config: no figure is embedded. p2 section B through the engine, each mode: one part at ⌊legal × amount⌋ bought and one cent more refused `Amount` (manual 358,661,014 / policy 199,256,119 / delegated 99,628,059 of a legal limit of 398,512,238); grade at the bound bought, one tier weaker `Grade`; least look bought, one lighter `Diligence`; seven parts summing to ⌊capital × concentration⌋ exactly all bought (1,328,374,127 and 664,187,063), the last a cent larger `Concentration`. |
| R9 bounded recommendations, unsigned buys | PASS | p1: 3 modes × 8 variants (nothing signed, three styles, every area to Policy, every area to Delegated, a wide rule order, an empty order patch), each with a forecast from the game, a forecast from the packet and a preview before the month: 0 diligence entries, 0 journal entries touching 1426/1458, 0 `participation.*` changes, relationship list empty, offers untouched, game hash unchanged by forecast and preview. Every proposal inside the rule in force (`within true` in all p2 rows). p2: the same order signed twice leaves one order; a patch naming an offer twice is refused whole; an order forged into last month's `state.decisions` buys nothing; reload and replay gives the same hash. `agents/assemble.ts` is unchanged. |
| C4 routes | PASS | `businesses/syndication-routes.ts:37-99` declares entity, power, bars, approvals, licences (none) and cost, delay (review + 3 or 6 turns), dependencies (advice, `lock:false`), economics with break-even ($60,000,000 placed, far below the $3B advice), KPIs, alternatives, exit basis and ways, and six unavailable combinations with reasons. Tests `syndication-lifecycle.test.ts:69-222` exercise all four through the runner; Buy ends at `marketplace` with no desk, cash or commit (`:175-199`). |
| C5 remainder | PASS | `:224-365`: refusal ×3 at the first effective turn, cancellation and refiling, consent expiry and renewal, finding → suspension → cure → explicit restart, agreement expiry → renew → restart, with last blocked and first effective turn; funding, staffing, capacity and readiness separate (`:285-309`). Only `Missing approved plan` bars (`:104-114`). |
| C6 lifecycle | PASS, see N3 | `:367-702`: no activity, overload (capacity, span, step), adverse, wind-down empty and with a credit to zero, notice paid once, sale proposal with a twin game equal to the cent, conversion with each cent once, refused conversion. p5: at runoff the signed purchase is refused `runoff`, nothing looked into; a part bought earlier runs off as a loan; after discharge the Phase 4 path returns. |
| C7 reconciliation | PASS | p6, my own tally from journal lines tagged `business.1` (not from the desk's closes): month 26 fees 8,780,520 (7187 8,373,615 + 7160 406,905), direct 2,530,000 (8110 1,600,000 + 8390 930,000), cash 6,250,520, equal to the line row; fee by hand round(1,674,723,069 × 0.005) = 8,373,615. Trailing 15–26: fees 23,588,238, direct 30,255,000, cash −6,666,762, equal to the line row. For 4 spans × 2 bases × 3 scopes: rows sum to totals on 14 fields, FTP / allocated / overhead totals 0 / 0 / 0 under both bases, totals.net = statement = Σ ledger periods (bank −165,637,125 trailing), cash rolls, custody 0 at every close. |
| C9 control modes | PASS for mechanics, see F2 | `syndications.ts:135-142,201-270`, `loop.ts:737-740`; tests `:704-820`. Per-desk switch by order, style and set-all through the staffing area, manual keeps figures, policy clamps, delegated uses the house's; change list, digest and log carry mode, cause and effect. Chair style for ten months renews, restarts, converts, funds and buys nothing (`:790-820`). |
| C10 forecasts | FAIL (F1) | Passing parts: no lead, order or purchase is created by a forecast or preview and the game is not mutated (p1); packet forecast equals game forecast on desk rows (p3, p4); a signed order is projected once. p9, 36 months of one paying led credit, forecast against the game: stock ratio 0.994 / 0.987 / 0.986 / 0.984 / 0.907 at months 1 / 6 / 12 / 24 / 36, servicing fees over the 36 months 6,562,305 against 6,449,814. Failing part: F1. |
| C11 remainder | PASS | `syndication-reconciliation.test.ts:295-426` read critically: interrupted orders, duplicate and replayed orders, export / reload / identical continuation, stale / newer / damaged / tampered / projection imports, 45-month history against a 36-month packet with equal forecasts. p2 confirms reload-and-replay equality independently. |
| I6 boundaries | PASS | Synthetic panel and synthetic sellers only (`leadBanks` unchanged); Buy and sale are read models with `proceeds: 0`; no screen file touched. |
| I7 owner's reservations | see F2 | 9.26.18 was decided openly (OWNER_DECISIONS row, STATUS open item 11), not silently. Whether a stage may decide it is F2. |

Existing tests: the only edits in my area are the version assertion 108 → 109 (`treasury-policies.test.ts`)
and the dated pin lines of `economy-game.test.ts` / `save.test.ts` (reviewer A's portion).

## A signed buy inside the rule, by hand (p2, section A)

Delegated desk, house rule, capital 2,671,895,673 → legal ⌊× 0.15⌋ = 400,784,350, part cap a quarter of it;
offer 100,000,000 of tier 1, order 40,000,000 at the standard look; a twin game without the order.

| Figure | By hand | Posted (with − without) |
|---|---|---|
| Purchase price, Dr 1426 / Cr 1120 | 40,000,000 | 40,000,000 |
| Look, Dr 8330 / Cr 1120, once | 600,000 | 600,000 |
| Coupon | SOFR 0.0363 + 0.03 = 0.0663 | 0.0663 |
| First month's interest (half a month) | 40,000,000 × 0.0663 ÷ 24 = 110,500 | 110,500 |
| Cohort risk add | ln(1.222235) = 0.20068 | 0.200682 |
| Allowance (Dr 6110 / Cr 1490) | — (model) | 632,479, equal to the provision posted |
| RWA | 40,000,000 + 110,500 at 100% | 40,110,500 |
| Cash | −40,000,000 − 600,000 − 61,750 interest forgone − 2,276 scaled costs | −40,664,026 |

## Findings

### F1 — BLOCKING — `engine.playAlong` fails its invariants when a led credit is behind (C10, I1)
`packages/sim/src/game/month/lending.ts:69` keeps the record of a retained piece through a month that draws
nothing. `packages/sim/src/bank/loan-book.ts:662-669` then moves only paying pieces with their cohorts
(`bank/material.ts:229`, `moveWithCohorts` skips `loan.stage !== PAYING`). A piece that is late keeps its stage
and balance on record while the cohort's late balance rolls to the next stage.
- Reproduced in `rB/p4.ts` (macro, industry and market fixtures, `checkInvariants: true`, partner desk, one
  credit led at month 8): a piece 30 days late, then one consensus-path `engine.playAlong` month →
  `1 invariant failure at month 10: [bank.books-tie-to-ledger] loans kept one by one are more of a stage of a
  ci_term cohort than the cohort has there`. The grid then holds 201,266,854 at the next stage and 186,236
  where the record still claims 201,247,419. A piece at stage 3 fails the same way at month 12.
- A paying piece is sound: four driven months, with and without `{ failures: true }`, two ordinary months and
  a save/load after.
- In a forecast the projector checks no invariant, so nothing throws, and the late piece is frozen: 36
  projected months with principal 0, interest 0, loss 0 and unchanged stock (1,408,731,936), the record no
  longer agreeing with the grid inside the projection.
- Untested: `syndication-reconciliation.test.ts:233` asserts every projected row `paying && loss === 0`;
  `syndication-lifecycle.test.ts:448,465` drive a paying credit only. The guidance sentence "service led
  credits with their cohorts" (`selectors.ts:352`) is not true of a late piece.
- Why it matters: the common contract names forecasts and forced economies; CLAUDE §2.6. Reach today is the
  engine API and the tools that call it (`bin/industry-stress.ts`, `bin/run-stress.ts`, `bin/backtest.ts`,
  `sim:run` driven months), none of which opens a desk by default; the shipped screens do not call
  `playAlong`. Stages 27, 33 and 36 run stress paths on games that may hold a desk.
- Fixed when: a driven month and a 36-month forecast with a led piece at each late stage pass with invariants
  on, the record ties to its cohort's stage every month, the participants' loss or recovery is either
  projected or explicitly held with that disclosure tested, and the game continues and saves afterwards.

### F2 — BLOCKING pending the owner — 9.26.18 (with 9.26.19–20) is not clearly a permissible default
What the candidate does, each shown by probe: under Policy and Delegated the player's own signed order
outside the rule in force is refused whole (p2 B: `Grade`, `Amount`, `Diligence`, `Concentration`; under a
department head also `Capital` when not well capitalized or held by an order); by hand with no rule ever
set, the house's W8 figures bind the player (p5.5: tier 3 at a thorough look refused `Grade`); while the
desk is suspended or running off, buying is closed in every mode, Manual included (p5.2, p5.3); a bank with
no desk, or whose desk is discharged, buys as in Phase 4 with no rule at all (p5.3, p5.4: tier 4 at no look).
Why it is not clearly permissible:
1. 4.10.1 is a standing owner decision: buying parts of other banks' loans "stay the player's own in every
   control mode (26 §4: commitments a department head may recommend and never make)". Under 9.26.18 the
   control mode decides whether the player's own signature is carried out, and a department head's figures
   override it. A power to refuse is not among "recommend and never make".
2. 9.P1d is a plan decision (CLAUDE §8.8 keeps those for the owner): "The purchase rule proposes terms and
   the player authorizes each purchase." A rule that vetoes is a third role. Row 26's exit test asks for
   bounded recommendations and the rejection of unsigned buys, not of signed ones.
3. 12 §1 allows hard gates only where law requires. Four judgment figures now stop a signed act, by default
   even by hand. That is next to CLAUDE §2.9 (hard gate against soft recommendation), though the gate is not
   a regulatory one. The codebase's own precedent runs the other way: an ordered securities trade goes
   outside the investment policy, and always-ask acts are told "through `own` (mode manual)" in every mode.
In its favour: nothing is ever bought without a signature; the refusal is protective, logged with its cause
and reversible by taking the desk by hand and signing a wider rule; it is recorded with its alternative and
flagged first in STATUS. Those make it a defensible recommendation, not one a stage can settle.
Closed by either the owner's confirmation of 9.26.18–20 as built, or the other course (the rule bounds
proposals and advises; a signed order is judged only against the legal and house limits, as in Phase 4), with
tests and the records changed to match. The code is correct for the course it took.

### N1 — NON-BLOCKING — a paying led credit is projected slightly low
In a month that draws nothing the piece takes its cohort's roll into delinquency and never a cure
(`loan-book.ts:668`, "never upward"), shown as principal repaid to participants. Measured (p9): first
projected month principal 39,211,865 against the game's 30,522,709; stock 1.3–1.6% low through month 24;
servicing fees over 36 months within 1.7%. Bank cash and income are untouched (custody pass-through). Safe to
defer: a read-model bias on one row. Destination: the fix of F1, which touches the same lines, or Stage 35's
forecast disclosure. Closure: a test that states the bound.

### N2 — NON-BLOCKING — the rule compares looks by their position in config
`syndication-policy.ts:141` (`order.diligence < rule.diligence`) and `catalog.ts:458-460` assume
`programs.json` lists levels weakest first; `config/src/programs.ts:141` does not require `catches` to rise.
Today's file is ordered. Destination: the next stage that touches `programs` or `syndications` config
(Stage 27). Closure: a schema refinement or a comparison by `catches`, with a config test.

### N3 — NON-BLOCKING — a desk with no producer yet leaves at no cost
`syndications.ts:196`: p7, a desk paying its platform (900,000 in month 12) exits in month 13 during the
hiring lag at cost 0 and is discharged the same month; with one seat the exit costs 2 × 1,600,000 + 900,000.
The swaps desk has the identical rule (`swaps.ts:110`), so this is the inherited convention, undocumented for
this line. Destination: an OWNER_DECISIONS row at the stage's correction or Stage 34's exit reconciliation.
Closure: a test of exit before the first hire.

### N4 — NON-BLOCKING — proposals ignore cash; an accepted order is still cut to cash
`syndication-policy.ts:126-127` and 9.26.18 say an order is "filled as signed or not at all". True of the
rule. `buyParticipations` (inherited) still cuts to cash and charges the look first: p8, ten accepted orders
of 398,512,238 with 2,990,998,579 of cash → eight bought whole, the ninth cut to 127,690,471, the tenth not
bought at all with its 1,800,000 look paid and the part left on offer; 18,000,000 looked in all. Inherited
Phase 4 behaviour, not a regression. Destination: Stage 27 (partial fills) for the engine, Stage 35 for
showing funding beside a proposal. Closure: a test of a proposal larger than the cash to hand, and the wording.

### N5 — NON-BLOCKING — the rule exists only while a desk stands
With no desk there are no proposals and no bounds (p5.4). 4.10.1 says buying is "to get a rule of its own
with the business lines of Phase 9"; the stage reads that as the desk's rule and records it in 9.26.18. It
belongs with the owner's answer to F2.

## Noted in other portions, not investigated
- p9: at month +36 the game's row shows `principal 0` with `paying true` for the led credit (servicing,
  reviewer A's portion).
- Each close keeps a copy of the book, tape and proposals (`Close = Plan & execute(...)`), so desk history
  grows with months × credits (save size, reviewer A's portion).

## Outstanding work I consider assigned to later stages
Real participants and sellers, bids, both-book settlement, participant failure, sell-down of a retained piece
(Stage 27); AI use of the house rule and filed volumes (Stage 34); screens, guidance wording and money
formatting of the log lines that print raw cents (Stage 35); Buy and sale closings (Phase 10).

## What I could not verify
- The desk under a real depositor run (the stand-in has no county markets); I read
  `syndication-conditions.test.ts` and ran it, no probe of my own.
- Worker transport itself (unchanged; `apps/web/test/host.test.ts` not run). Packet parity was verified.
- `pnpm verify`, W13, full suites, Playwright and supplied-data games: not run, by instruction.
- Tax on the line's row: the fixture bank is loss-making, so every row's tax is 0 and the row's net equals
  its pretax; a profitable desk's tax line was not exercised by me.
