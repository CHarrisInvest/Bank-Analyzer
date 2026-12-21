# Re-reviewer B2 — Phase 9 Stage 26 (Syndications, ID 20), corrected candidate — final report

Portion: purchases, the advising purchase rule, control modes, routes, lifecycle, reconciliation, forecasts.
Candidate: the uncommitted tree over `da1398c5356eace3a687fb0c27b8114978eab139` on `phase-9` (55 paths; unchanged by me).
Expectations were written first (`rB2/expectations.md`), before the checklist, design note, handoffs, the first reviews, the correction
handoffs or the new code. `rA2/` and `rC2/` were not read. No supplied-data game was played. Nothing was created in the repository.
All paths below are under `/tmp/claude-0/s/597193682272/scratchpad/p9/s26/rB2/` (probes `q*.ts`, outputs `q*.out`) or
`/home/user/Bank-Analyzer/denovo/` (code).

## Verdict for my portion: FAIL — one blocking finding (B2-1), small and exact

Everything the first review failed in my portion is closed, with my own evidence. The rewritten rule advises and no more: a bank with
a desk buys exactly what a bank with no desk buys. One new defect, in the purchase record this stage adds: a bank with a live desk
whose total capital as last reported is below nothing fails its month invariant, and with invariants off its save is refused on
load. The same bank with no desk plays and reloads. It is a narrow state and a one-line fix, but it is incorrect, untested, and it
breaks I1 and C11 where the base did not.

## Commands run (Node 24.22.3, pnpm 12.26.0, from `denovo/`)

| Command | Result |
|---|---|
| `pnpm exec vitest run` on 22 files: syndication-purchases, -lifecycle, -reconciliation, -conditions, -example, -held, -property, -desk, syndications, programs, business-authority, business-profit, business-service, business-catalog, forecast-closure, policies, automation, operations-policies, regulation-policies, treasury-policies, material, sales | exit 0; 22 files, 451 of 451 pass (`t1.json`); slowest test 3.4 s |
| `pnpm exec eslint` on 20 files of the portion (policy, routes, syndications, settle, selectors, lifecycle, profit, health, catalog, loop, month/lending, month/business, decisions/index, config schema, five tests, fixture) | exit 0, empty log |
| `pnpm --filter @denovo/sim typecheck`, `pnpm --filter @denovo/config typecheck` | exit 0 both |
| Nine probes of my own through the real engine (`q1`–`q9`, `pnpm exec tsx`), one of them in the base worktree (`q1base.ts`, read and run only; its tree is still clean) | below |

Unchanged against the base, by `diff`: `game/programs.ts`, `agents/assemble.ts`, `config/data/credit/programs.json`,
`game/decisions/programs.ts` (not among the 55 paths). Existing tests in my area: only `treasury-policies.test.ts` 108 → 109.

## Earlier findings re-tested

| Finding | State | Evidence |
|---|---|---|
| F2 / C-3 (was BLOCKING): the rule refused the player's own signed purchase | **Closed** | `q1.out`: 3 modes × {effective, suspended, runoff, discharged, effective and not well capitalized} = 15 configurations. Seven signed orders: one inside the rule, one each outside Grade, Diligence, Amount and Concentration, two of the parts bad ones. In all 15 the desk bank's marketplace result is identical to a no-desk twin of the same seed, month and mode: the looks journal (Dr 8330 6,000,000 / Cr 1120), 1426 554,000,000 and 1458 150,000,000, every grid cell with coupon and risk add, the relationship count, the month record, parts left, the seven `participation.*` change entries, the seven loan records with health and rating, alerts. The orders' whole journal effect differs from the twin's only by 1–3 cents in asset-scaled cost lines (two banks of slightly different size); cash effect −711,117,792 against −711,117,795. `q1base.out`: the no-desk twin on the candidate equals the same bank on the BASE worktree in all 12 twin cases (core, opening capital and cash, cash effect, every journal effect). Only information differs: the desk's `purchase` record (`signed[].outside`), one business-log line per order outside the rule, one change-list line. `game/month/lending.ts:192-200` passes `chosen.participationOrders` (= `decisionsOf(state)`, `:56`) to `buyParticipations` as the base does; `ruledPurchases` is gone (no match in `src`). |
| 4.10.1, 9.P1d, 12 §1, 26 §4 | **Satisfied** | The rule proposes (`proposeTerms`) and judges (`judgeOrders`, pure); nothing in `syndication-policy.ts` or `lockPurchases` (`syndications.ts:260-277`) alters an order. No judgment figure gates a signed act. |
| "A bank that is not well capitalized can still buy by the player's own order, as before this stage" (STATUS, Waiting on the owner) | **True of the base** | `q1base.out` rows "effective, not well capitalized": the base bank with `wellCapitalized` false bought the same 704,000,000 after the same 6,000,000 of looks. Under a department head the desk then proposes nothing (`open: 'Capital'`) and the signed orders are still bought. |
| Anything left that binds the player's own purchase which the base did not? | **No rule does; one failure does** | Submission checks are unchanged. The one difference is finding B2-1 below (not a bound: a throw). |
| The player's rule carries over a partner conversion (C-3, third point) | **Closed** | `businesses/settle.ts:414` passes the converted desk's `rule`; `syndication-lifecycle.test.ts:631-690` asserts it on the partner desk and as the rule in force (read, run, passes). |
| R9 after the rewrite | **Holds** | `q2.out` A: 3 modes × 11 variants (nothing signed; styles chair, balanced, handsOn; every area to Policy; every area to Delegated; a wide rule order; a desk policy order; an empty patch; signed then withdrawn; an order forged into last month's decisions) = 33 cases, 0 failures. Forecast, packet forecast, preview and view leave the game hash unchanged; forecast and packet project bought 0 and agree; after the month 0 looks, 0 `participation.*` changes, 0 in 1426/1458, relationship list empty, the WHOLE ledger equal to the same game with nothing on offer, the parts still on offer. A part bought in M is not bought again in M+1 when put back with nothing signed; reload and replay give the same hash; a patch naming a part twice, an unknown part, more than is on offer, a fraction of a cent, zero or an unknown look is refused whole. |
| R8 after the rewrite | **Holds** | `q2.out` B: six rules (manual house / own / wide, policy inside / held to the bounds, delegated) with my own BigInt edges: a part at the cap proposed at the cap; a part one cent larger proposed AT the cap, never above; tier at the bound proposed, one weaker `Grade` 0; look = the rule's (a policy lifts "none" to standard); parts summing to ⌊capital × concentration⌋ exactly all proposed and one cent more `Concentration` 0; a part larger than the room proposed at the room. B2: capital as last reported halved → caps halve; delegated and not well capitalized or held by an order → nothing (`Capital`); manual and policy keep proposing inside the rule; capital 0 → nothing. All bounds come from `businesses/syndications.json` `purchase` through `purchaseBounds` (strict zod, `config/src/syndications.ts:24-27`); registration refuses a look or tier the game lacks and a list of looks out of order (`catalog.ts:456-460`). |
| Were this stage's tests weakened when rewritten? | **No** | `syndication-purchases.test.ts` (26 tests) read in full: edges are asserted on the proposal and on the judgment with BigInt figures, purchases with counted populations and journal lines, the twin test over 3 modes × 3 standings, 13 save corruptions. The assertions that changed are the ones the correction had to change (an order outside the rule is now bought and logged). My probes go further than the tests (discharged desk, not well capitalized, base worktree, whole-ledger equality) and agree. |
| F1 (late led piece), C10 side only | **Closed on my side** | `q5.out`, invented economy, industry and county fixtures, invariants on: a paying and a 60-days-late led credit, each with and without a signed order. Game hash unchanged by a 24-month forecast, a packet forecast and two previews; the whole forecast result is identical from the packet; no credit opened, no lead, fee 0 in every projected month; no order created (`settings.participationOrders` unchanged, no `pending`); a signed order is projected once (50,000,000 after a 600,000 look in month 1, nothing after) and the game then does the same; three `playAlong` months and two own months after pass, reload equal. The late piece is held (stock 1,408,731,936 for 24 months, loss 0), as 9.26.34 and open item 23 record. |
| N1 paying credit projected low | **Closed** | `syndication-held.test.ts:237-238` holds forecast against game within 0.1% for 12 months and 0.5% after (passes); `q5.out` paying stock falls smoothly with its cohort. |
| N2 looks compared by position | **Closed** | `catalog.ts:460` refuses a list whose `catches` falls; tested (`syndication-purchases.test.ts:80-88`); OWNER_DECISIONS 9.26.37. |
| N3 a desk with no producer leaves at no cost | **Open, recorded** | `q8.out` (c): 900,000 of platform paid in month 12, exit in month 13 at cost 0, discharged. STATUS open item 16: safe reason (the swaps desk's convention, hiring lag only), Stage 34, closure test named. Adequate. |
| N4 proposals ignore cash; a look paid on a part cut to nothing | **Open, recorded** | `q8.out` (d): ten signed parts of the legal limit, all ten looked into (18,000,000), one cut to nothing and left on offer, `loansTurnedAway` 756,945,996; the month passes its invariants and reloads. Phase 4 behaviour. STATUS open item 17: safe reason, Stages 27 and 35, closure test named. Adequate. |
| N5 the rule exists only while a desk stands | **Open, recorded** | `q1.out` discharged rows: no record, purchases as the base. Recorded in 9.26.18 and 9.26.20 (other course: a rule for the bank) and STATUS item 11 and "Waiting on the owner". It has no closure check of its own because it is a recorded default, not a defect. |

## Evidence by criterion

| ID | Verdict | Evidence |
|---|---|---|
| R6 adverse selection | PASS | `q1.out` grid cells, by hand from `credit/programs.json` (share 0.12, health 1.5): none ln(1.4178) = 0.3491, standard ln(1 + (0.06/0.94)(e^1.5 − 1)) = 0.20068, thorough ln(1 + (0.018/0.898)(e^1.5 − 1)) = 0.06746. Posted: tier 0 0.200682; tier 1 (one standard, one unlooked) 0.274895 = their mean; tier 2 (standard and thorough) 0.134071 = their mean; tier 4 0.067461. Relationship cuts the odds at offer time to 0.03 at five purchases (`relationshipWith`, unchanged; test `:196-256` counts 1,200 seeded months). |
| R7 diligence | PASS | One entry `loans.diligence` per month for the looks of every signed part and no other (60,000.00 for seven parts = 6,000 + 18,000 + 0 + 6,000 + 6,000 + 18,000 + 6,000); none the month after; none for a part nobody signed for; none in a forecast or preview of an unsigned game. Hidden share by level counted in the test (`:259-331`). |
| R8, R9 | PASS | Above. |
| A signed buy inside the rule, to the cent | PASS | `q8.out` (b), delegated, against a twin without the order: legal ⌊2,671,895,673 × 0.15⌋ = 400,784,350 (recorded the same); price Dr 1426 40,000,000; look Dr 8330 / Cr 1120 600,000 once; coupon 0.0363 + 0.03 = 0.0663; first interest 40,000,000 × 0.0663 ÷ 24 = 110,500 posted 110,500; risk add 0.200682; RWA +40,110,500 (principal and accrued at 100%); cash −40,664,026; relationship count 1. |
| C4 routes | PASS | `syndication-routes.ts:37-99`: entity, power, bars, approvals, licences (none, cost 0), delay (plan review + 3 or 6 turns), dependencies (`lock: false`), economics (fixed $300,000 a year, $60,000,000 placed to cover, against the $3B advice), KPIs, alternatives, exit basis and ways; Buy is `proposalOnly`, sale `proceeds: 0`, `buyer: null`; six unavailable combinations with reasons. Tests `syndication-lifecycle.test.ts:69-222` run all four through the runner. |
| C5 remainder | PASS | Tests `:104-114, 224-365` read and run: only `Missing approved plan` bars; refusal at the first effective turn (month 9, last blocked 8); cancellation and refiling; consent expiry and explicit renewal; finding → suspension → cure → explicit restart with last blocked and first effective turn; agreement expiry → renew → restart; funding, staffing, capacity, readiness shown apart. |
| C6 | PASS | Tests `:367-702`. My `q3.out` adds what no test has: a desk put into runoff while a workout's note outlives its piece. Led month 15 (fee 6,871,738 = round(1,374,347,615 × 0.005)); A/B note month 18, participants' claim 102,553,619; runoff signed month 19; piece gone month 25; the credit stays at balance 0 while 5,397,553 a month (7 × 771,079) is collected and remitted through month 41 and 5,397,665 in month 42, in all 102,553,619 = the claim; monthly cost 2,515,000 = 1,600,000 + 900,000 + 15,000 throughout; notice and termination once in month 43 (3,200,000 + 900,000); discharged month 44; custody 0 at every close; no lead and no fee after exit though a credit was asked; every cent placed accounted for (1,374,347,615); nothing posts after discharge; reload equal. |
| C7 | PASS | `q4.out`: my own tally of journal lines tagged `business.1`, kept month by month as the game is played (not the desk's closes), against `engine.profitability` for month, quarter, YTD and trailing under both bases: fees, direct costs and cash equal to the line row in all eight (month 26: 7187 8,373,889 + 7160 406,910 = 8,780,799; 8110 1,600,000 + 8390 930,000; cash 6,250,799; trailing 23,588,672 / 30,255,000 / −6,666,328); custody nets 0; totals = statement = Σ ledger periods (trailing −165,549,869); FTP / allocated / overhead totals 0 / 0 / 0 under both; rows add to totals on 13 fields; cash rolls. Parent and consolidated trailing tie under both bases with parent and eliminations as rows. The only untagged lines on 7187 are the month-end closing entries (`q8.out` a). |
| C9 | PASS | Tests `:712-829` read and run: per-desk switch by order, style and set-all through the staffing area (`loop.ts:737-740`), manual keeps the figures, policy clamps, delegated uses the house's; change list, digest and log carry mode, cause and effect; ten Chair months renew, restart, convert, fund and buy nothing. `q2.out` A confirms no style or set-all buys. |
| C10 | PASS | `q5.out` above; 5.9.14 and worker parity by `syndication-conditions.test.ts` (run, passes). |
| C11 remainder | PASS in ordinary states; see B2-1 | `syndication-reconciliation.test.ts:295-426` read and run; `q2.out` replay and reload. |
| I6 | PASS | Invented panel and Phase 4's invented sellers only; Buy and sale are read models; no path under `apps/web` among the 55. |
| I7 | PASS | Nothing of §2.9 decided. 9.26.18 is recorded as reconsidered to conform with 4.10.1 and 9.P1d, with its first text kept. |

## Findings

### B2-1 — BLOCKING — a desk makes a bank with negative reported total capital unplayable and its save unloadable (I1, C11, adverse conditions)
- Where: `packages/sim/src/businesses/syndications.ts:175` (`purchaseFacts` records `s.bank.capital?.totalCapital` as it is) and
  `:482-484` (`invalidPurchases` requires `p.capital` to be a whole number ≥ 0). `invalidSyndications` runs it at every tick, on
  every load and on every forecast packet.
- Reproduced (`q6.out`): the fixture's desk bank with total capital as last reported set to −1 (or −500,000,000). Invariants on:
  `1 invariant failure at month 12: [corporate.ownership] Invalid syndication close`. Invariants off: the month plays and the save
  is then refused on load, `Invalid syndication close`. At 0 both pass.
- The state is the engine's own (`q7.out`, `q9.out`): `bank/capital.ts regulatoryBase` puts no floor under CET1 or total capital, and
  a bank stays open while tangible equity is above nothing. With book equity carried as unrealized gains (AOCI is outside CET1
  under the opt-out) the engine itself reports total capital −843,251,745 with tangible equity 2,650,962,906,
  `significantlyUndercapitalized`, status active, month after month. The same bank with NO desk reloads and plays on with
  invariants on (`q9.out`, months 13–15); with a desk every save from the next month on is refused. Deducted servicing rights,
  investments in financial subsidiaries, holdings of other banks' subordinated debt and recognised carryforwards reach the same
  state. `lendingLimits` already allows for it (`Math.max(0, …)`).
- Reach, stated plainly: rare. It needs an open bank whose common equity less deductions plus Tier 2 is below nothing, and a desk
  not yet discharged. No fixture, example or pinned game reaches it today.
- Why it blocks: a tick invariant fails on a state the engine admits and the base handles (CLAUDE §2.6, I1); a current game's
  save cannot be reloaded (C11, W9); it arises exactly where capital has fallen furthest, which the contract's adverse cases and
  Stages 33 and 36 stress; no test covers reported capital below nothing. A bank with a desk is otherwise inert here.
- Shown fixed by: a test that plays a desk bank whose last reported total capital is below nothing through a month with
  invariants on, saves, reloads and continues identically, with the rule proposing nothing (no limit to lend) and a signed order
  still handled as for a bank with no desk; `q6.ts` passing at −1. Either the recorded fact is held at nothing or the check
  admits a negative figure; no other code need move.

### Non-blocking
1. N3, N4, N5 as in the table: recorded with reason, destination and closure (STATUS open items 16, 17, 11).
2. In a month the rule proposes nothing, every signed order is told as outside it with the desk's standing as the limit
   ("…lies outside the purchase rule in force: suspended"). True and harmless; the sentence reads oddly. Stage 35 (open item 13
   already carries the screen wording). Closure: its browser test of the purchase guidance.
3. Log and change-list lines print raw cents ("Bought 704000000 cents…"). Stage 35 formatting, as the first review noted.

## Outstanding work I consider assigned to later stages
Real sellers and participants, bids, partial fills, both-book settlement, a sell-down of a piece kept (Stage 27); the other banks'
use of the house rule and filed volumes (Stage 34); screens, wording and money formatting (Stage 35); Buy and sale closings
(Phase 10); a projected cure or loss for a led credit that is behind (open item 23, the owner's with 9.26.34).

## What I could not verify
- Natural reach of B2-1 by ordinary play: the negative figure in `q7`/`q9` is the engine's own report, but the equity was moved
  into AOCI by hand; `q6` sets the reported figure directly, as the stage's own tests set `wellCapitalized`.
- A profitable desk's tax line: the fixture bank loses money, so every row's tax is 0.
- Why the line's trailing row differs between bank scope (−41,350,628) and consolidated scope (−27,715,637): each ties to its own
  statement; consistent with the group existing from month 17 only; not traced further.
- Worker transport itself, `pnpm verify`, W13, the full suites, Playwright, the CLI example and the study (re-reviewer C2's), the
  held-piece books under `playAlong` (re-reviewer A2's), and any supplied-data game: not run, by instruction.
