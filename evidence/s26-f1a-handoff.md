# Stage 26 corrective round 1 — fixer 1a (engine and tests) — rolling handoff

Status: **READY** for fixer 1a's scope (engine and tests). A planned handoff to fixer 1b (records, final focused
verification), not a PASS. No record file was edited (`docs/spec/*.md`, `denovo/README.md` untouched by me).
Read first: brief, run-phase (builder, Corrections), checklist, design, b1–b3 handoffs, rA/rB/rC reports in full.
All repository paths below are under `/home/user/Bank-Analyzer/denovo/`. Scratch: `/tmp/claude-0/s/597193682272/scratchpad/p9/s26/f1a/`.
The steps below are in the order worked; the summary for fixer 1b is at the END of this file.

## Step 1 (done, engine): finding 1 (rA B1 = rB F1)
- Reproduced with rA's probes copied to `f1a/repro/p4.ts`, `p5.ts`: `p4-before.out` shows the throw at month 10
  (`[bank.books-tie-to-ledger] ... more of a stage of a ci_term cohort ...`) and the A/B note figures of B2.
- Root cause: a non-drawn month kept the agent record but stepped the grid pooled (no `apart`), and moved only paying records.
- Fix: `bank/loan-book.ts chargeOffLoans` — in a month without draws the pieces kept of led credits are held apart
  from their cohort exactly as in a drawn month (`loansApart` on the agent records only, `stepDelinquency(apart)`),
  then `bank/material.ts stepMaterial(..., rng: Rng | null)` steps only those pieces with no draw: nothing that takes
  a draw happens (no fall behind, cure, roll, charge-off, foreclosure completion); what takes none does (30 days
  troubled -> 60 days; collateral awaiting sale sold at the product's pace, told to the desk as `sold`).
  A paying piece is repaid with its cohort (runoff) and no longer takes the cohort's roll into delinquency (rB N1).
- `p5-after.out`: three driven months with a piece at stage 1 -> 2, reload by a checking engine, six own months OK.
- Tests: pending (next).
- Tests (new file `denovo/packages/sim/test/syndication-held.test.ts`, 23 tests, all pass): `playAlong` with and
  without `{failures:true}` × six standings of the piece (paying, missed, troubled, 60, 90, written down awaiting
  sale), three driven months each with invariants on, then reload, three own months on both copies with equal
  hashes, every cent placed accounted for; forecast and forecast packet × the six standings; determinism; guidance
  sentence; forecast vs game for a paying piece (rB N1: now within 0.1% for 12 months and 0.5% for 24; was 1.3–1.6% under);
  two loan-book tests of inactive equivalence. On the pre-fix `chargeOffLoans` 13 of the 23 fail
  (`f1a/held-before-fix.log`: the invariant throw in every late standing, liquidation, determinism, N1).
- Also changed: `businesses/selectors.ts` guidance (forecast sentence), `test/syndication-reconciliation.test.ts`
  one regexp for that sentence (a test new in this stage).
- rB N1: FIXED by the same change (cause was the code replaced).

## Step 2 (in progress): finding 2 (rA B2) — A/B note shared pro rata
Design: the `forgiven` event carries `back` (the bank's collectible share, as `actOnLoans` schedules it). The desk
keeps a note on the credit; the participants' write-down is their share of the piece's write-down less their exact
share of `back`; each later month the bank's instalment (same schedule as `scheduleRecoveries`: months 6–24 after
the write-off) is matched by the participants' share collected and remitted through 2377. A credit stays on the
desk's book until its notes are collected, even when the piece is gone.

## Step 2 (done): finding 2 (rA B2) and rA N2
- Reproduced: `f1a/repro/p4-before.out` (participants forgiven 240,666,050 in full, later recoveries 0, bank recovers 14,439,963).
- Root cause: the `forgiven` event carried only the write-off; the collectible share went to the bank's ring alone.
- Fix (no obstacle found; shared, not refused):
  - `bank/material.ts actOnLoans` restructure: the event carries `back` (the bank's collectible share of its piece).
  - `credit/delinquency.ts recoveryDue(model, amount, age)` (new, exported from `src/index.ts`): what comes due `age` months
    after a write-off; the same equal parts in months 6–24 as `scheduleRecoveries` (tested equal to the ring).
  - `businesses/syndication-book.ts`: `Note {month, back, collected}`, `Credit.notes?`, `alongside`, `claims`,
    `service(..., collections?)`. Participants' write-down = what came off their parts − `floor(placed × back ÷ retained)`
    (the claim, `noted`); each month they are paid `floor(placed × C_t ÷ retained) − floor(placed × C_{t−1} ÷ retained)`
    where C is what has come due of the bank's own share (`recovered`), split over parts by `shared`. New row fields
    `noted`, `recovered`, `claims`, `notes`.
  - `businesses/syndications.ts execute`: `collected` includes `recovered`; closes carry `recovered` and `claims`; a credit
    stays on the desk's book while its piece owes or a note is uncollected (balance 0 allowed then);
    `invalidSyndications` checks notes and allows a credit without a piece only while it has a note; a log line when a claim arises.
  - Saved layout: `Credit.notes?` (only on a desk; SAVE stays 109, RULE 52 — the stage's one raise).
- Tests: new `test/syndication-property.test.ts` (10 tests) on an invented bank whose county also asks for office loans
  (`test/syndication-fixture.ts`: `benchOf(config)`, `propertyConfig`, `OFFICE`; shipped config untouched): a led
  `cre_nonowner_office` credit through the real runner; A/B note (shipped `abNote`: 25% forgiven, 30% back, family cre)
  shared to the cent with custody 0 every month, 19 collections in months 6–24, total = claim; note outlives the piece
  (re-default, write-down, property taken in kind); forecast = game on the note's schedule; save/reload mid-note and
  five corruptions refused; `recoveryDue` = ring; unit edge cases; foreclosure in kind (rA N2); balloon renewal at
  quarter 40 (rA N2). All eight original files still pass (175 tests in ten files).
- `syndication-fixture.ts` was restructured (same exports as before plus `benchOf`, `propertyConfig`, `OFFICE`).

## Step 3 (in progress): finding 3 — the purchase rule advises, never refuses a signed order

## Step 3 (done): finding 3 (rB F2, rC C-3) — the purchase rule advises; the player's signature stands
- Conformed to OWNER_DECISIONS 4.10.1 and 9.P1d (no owner question needed; the assignment settles the course).
- Engine:
  - `agents/syndication-policy.ts judgeOrders`: now pure information. `JudgedOrder.reason` renamed `outside` (the limit of
    the rule the order lies outside; `Offer` = no such part on offer, which the marketplace passes over). Every order for a
    part on offer uses the rule's room for those signed after it, inside the rule or not (it will be bought). The
    amount read is what the marketplace fills (`min(signed, on offer)`).
  - `businesses/syndications.ts`: `ruledPurchases` REMOVED. `lockPurchases` records proposals and the judged orders, writes
    the change-list line ("The player signed N, of which K outside the rule. The rule advises: nothing is bought without
    the player’s order, and the player’s order is carried out as signed.") and one business-log line per order outside the
    rule (amber, cause and effect: "...lies outside the purchase rule in force: Grade. It is the player’s own and is
    carried out as signed."). `purchaseFacts.open` now only says why the rule PROPOSES nothing (suspended / runoff /
    delegated: run, capital, order). `invalidPurchases`: diligence must equal the looks of every signed order for a part on
    offer; bought + declined ≤ those orders; proposals and judgments re-derived. `purchaseProposals` also returns `judged`
    (the orders signed so far beside the rule) for the view.
  - `game/month/lending.ts:192`: `buyParticipations` gets `chosen.participationOrders` exactly as at the stage base (Phase 4),
    desk or no desk; `recordPurchases` still records the result on the governing desk.
  - `businesses/selectors.ts`: view `purchase.judged`, new `authority` and guidance wording.
  - `businesses/settle.ts:414` + `syndicationDesk(..., rule?)`: a desk converted from another (`b.converts`) starts with the
    player's own rule of the desk it replaces (rC C-3: it did not carry over; now it does).
  - Config text only (no figure): `syndications.json` `source` last sentence; schema comment in `config/src/syndications.ts`.
- Unsigned buys remain impossible in every mode (assemble.ts untouched; R9 tests kept).
- Tests changed (all new in this stage): `syndication-purchases.test.ts` (now 26 tests): pure judgment at each edge incl. room
  used by an outside order; R7 looks paid for every signed part and no other; R8 each bound at its edge ON THE RECOMMENDATION
  (proposal = cap to the cent; grade; least look; concentration to the cent) and on the judgment, with the order outside
  bought as signed and logged; R9 per mode: proposals inside bounds, nothing unsigned bought, a signed order outside the rule
  carried out whole and said to be outside (log, digest, view); capital / runoff / suspension: rule proposes nothing, signed
  order still bought; NEW test "treats a signed order exactly as a bank with no desk does" (3 modes × effective/suspended/
  runoff vs a bank that never had a desk: same looks journal, same purchases, same offers left, same change entries);
  save corruption incl. an order added or removed. `syndication-conditions.test.ts` (run on deposits: delegated proposes
  nothing, signed order looked into), `syndication-example.test.ts` + `bin/syndications.ts purchases()` (field `refusals`
  replaced by `told`; every mode buys what was signed), `syndication-lifecycle.test.ts` (rule carried through a conversion).

## Step 4 (done): cheap non-blocking items
- rA N1: `test/syndication-desk.test.ts` new test "is effective at exactly six turns after its review where the board’s
  consent is renewed in time, and not a turn sooner" (filed 1, review 2, earliest 9, renewed in 9, effective 9; commitment
  refused before month 9 runs; desk paid 10; a renewal in month 8 makes nothing effective).
- rB N2: `businesses/catalog.ts registerSyndications.validate` now refuses a list of looks whose `catches` falls with
  position ("Levels of looking must be listed from the lightest to the hardest"): the rule's comparison by position is
  then what it assumes. Test in `syndication-purchases.test.ts` (first test). Shipped list is 0 / 0.5 / 0.85.
- rC N4: `businesses/syndication-economics.ts` servicing schedule in whole numbers (BigInt, rates to the millionth), and
  the independent worksheet `bin/syndications-study.ts monthFee` likewise by its own fraction. No config figure changed.
- rA N5: LEFT. The doubled last payroll is the same literal in `swaps.ts:109/417/434`; there is no config figure other
  desks read for it, so a config read here would differ from them. Destination: Phase 12 cleanup with the swaps desk.

## Step 5 (done): CLI evidence for the corrected servicing
- `bin/syndications.ts`: new exported section `workout(base)` and key `workout` in `--syndications-example` (an invented
  county that also asks for office loans; shipped `abNote` and recovery months). Tested in `syndication-example.test.ts`
  (now 12 tests) by whole-number arithmetic. `purchases()` shows every mode buying what was signed (`told` replaces `refusals`).
- Example output: 2,864,041 bytes (was 2,860,155), twice byte-identical (`f1a/example-1.out`, `example-2.out`, both exit 0).
  Sections `timing`, `led`, `boundary`, `servicing`, `default`, `windDown`, `profitability`, the study's `bands`,
  `installations`, `funnels` and every band tally are EQUAL to the pre-correction output (`b3/example-1.out`).
  Changed: `purchases` (below), new `workout`, and in `study.sweeps` the 162 cases one cent apart (rC N4), now exact:
  reviewer C's own exact-rational script (`f1a/rc-check/all.py`, copied from `rC/`) gives 0 differences of any kind in 2,916 cases.

- Added to `syndication-property.test.ts` foreclosure test: a forecast of a CRE piece awaiting its foreclosure holds it (six months).

## Final verification (all on Node 24.22.3, pnpm 12.26.0; after the last edit)
- `pnpm exec eslint` on all 48 changed or new `.ts` files of the stage (`f1a/changed-ts.txt`): clean (`eslint.log` empty, exit 0).
- Typecheck `@denovo/config`, `sim`, `data-schema`, `web`: all exit 0 (`tc-*.log`).
- Focused Vitest batch (`t1.log`, exit 0): **68 files, 921 tests pass**: `packages/config`; the ten syndication files
  (`syndications` 26, `-desk` 20, `-conditions` 10, `-example` 12, `-lifecycle` 26, `-purchases` 26, `-reconciliation` 13,
  `-study` 12, `-held` 23 NEW, `-property` 10 NEW = 178); `material`, `programs`, `sales`, `credit`, `credit-game`,
  `workouts`, `bank`, `finance`, `brokerage-corrections`, `forecast-closure`, `game`, `save`, `economy-game`,
  `treasury-policies`, `swap-corrections`, `customer-derivatives`, `business-authority`, `business-catalog`,
  `business-profit`, `business-service`, `entity-books`, `ledger`, `reporting`, `ndfi`, `corporate`, `policies`,
  `operations-policies`, `regulation-policies`, `automation`. Slowest new test 2.5 s (`t-new.json`).
- `packages/ui`, `apps/web`, `packages/data-schema` unit tests (`t2.log`): 18 files, 169 pass.
- Pins: `save.test.ts`, `economy-game.test.ts`, `treasury-policies.test.ts` 63 of 63 pass with NO edit by me: the
  inactive pins did not move (`5d1e9fd025c5efcc` / `1eaf2d0de9a80fc6`, "Without syndication accounts" proof unchanged).
  SAVE_VERSION 109 and RULE_VERSION 52 untouched. No inherited test, snapshot, pin, budget, timeout or discovery setting changed.
- `pnpm sim:run --syndications-example` twice: both exit 0, byte-identical, 2,864,041 bytes (`example-1.out`, `example-2.out`).
- `b1/examples.sh f1a/after`: 32 of 32 exit 0; 28 byte-identical to `b1/base`; the same four (`abl-example`, `ndfi-example`,
  `warehouse-example`, `correspondent-example`) differ (the known zero rows of 2377 / 7187) and ALL 32 are byte-identical to `b3/after`.
- Reviewer probes re-run after the fixes: `repro/p4-after.out` (eight driven months with a late piece, invariants on; A/B
  note: participants forgiven 168,466,235 = 5.0 × the bank's net 33,693,247, was 240,666,050), `repro/p5-after.out`.
- Not run (coordinator only): `pnpm verify`, W13, Playwright, the whole Vitest suite. No supplied-data game was played by me
  (the stage's count stays at one). No fetch, no shipped data touched.

## Files
Added: `packages/sim/test/syndication-held.test.ts`, `packages/sim/test/syndication-property.test.ts`.
Changed (engine): `packages/sim/src/bank/material.ts`, `bank/loan-book.ts`, `credit/delinquency.ts`, `index.ts`,
`game/month/lending.ts`, `businesses/syndication-book.ts`, `businesses/syndications.ts`, `businesses/syndication-economics.ts`,
`businesses/selectors.ts`, `businesses/settle.ts`, `businesses/catalog.ts`, `agents/syndication-policy.ts`.
Changed (config, text only): `packages/config/data/businesses/syndications.json` (`source` last sentence),
`packages/config/src/syndications.ts` (a comment).
Changed (tools): `packages/sim/bin/syndications.ts`, `bin/syndications-study.ts`.
Changed (tests, all NEW in this stage): `syndication-fixture.ts`, `syndication-purchases.test.ts`, `syndication-desk.test.ts`,
`syndication-lifecycle.test.ts`, `syndication-conditions.test.ts`, `syndication-example.test.ts`, `syndication-reconciliation.test.ts`.

## FOR FIXER 1b — what the records must now say

### Statements now FALSE (change them)
1. OWNER_DECISIONS 9.26.18, README, STATUS (handoff, "Waiting on the owner", open item 11), log §7: "an order outside the rule
   is refused whole" / "the rule binds what is signed" / "Policy/Delegated refuse Grade, Amount". Now: the rule ADVISES.
2. 9.26.19 "closes buying while the bank is not well capitalized or is held by an order"; 9.26.20 "Buying is intake: closed
   unless the desk's business is effective"; 9.26.32 "buying is closed while depositors run". Now only the PROPOSALS stop.
3. 9.26.24, README "Limits", STATUS handoff, log: "pieces kept of led credits ... move with their cohorts" in a month that
   draws nothing. Now: held apart (below).
4. 9.26.6 / STATUS / log "every cent placed is accounted for once" was false for an A/B note; it is TRUE now, with the note.
5. 9.26.15 names `ruledPurchases` (removed). STATUS "No new decision pending" for 9.26.18: the question is closed by conformity
   to 4.10.1 and 9.P1d (say that; it is not a new owner decision).
6. Counts: 142 tests / eight files → 178 / ten files; final batch 790 / 62 files → mine 921 / 68 files (my batch adds
   credit-game, workouts, bank, finance, brokerage-corrections and the two new files); example 2,860,155 → 2,864,041 bytes.
7. rC C-1 (order of events of the study's reading) and N5–N7 are records-only and yours; I changed nothing there.

### Revised defaults (keep each old row, marked superseded 2026-12-21 corrective round 1)
- **9.26.6 (revised)** Participants share pro rata without recourse, a workout included: of what an A/B note writes off their
  parts, their share of what is still to be collected (`floor(placed × back ÷ kept)`) is a claim, not a loss, and is collected
  for them through custody 2377 as the bank's own share comes due in months 6–24; property taken is theirs in kind. Other
  course: refuse a program with a collectible share on a led piece; the agent buys them out. Lives:
  `sim/src/businesses/syndication-book.ts` `service`, `alongside`, `claims`, `Note`; `bank/material.ts actOnLoans` (`back` on the
  event); `credit/delinquency.ts recoveryDue`; `businesses/syndications.ts execute`.
- **9.26.18 (superseded, not a default any more)** Decided by OWNER_DECISIONS 4.10.1 and 9.P1d: the rule proposes bounded terms
  and says where a signed order lies outside it (`purchase.judged[].outside`, change list, business log); it never refuses,
  cuts or alters the player's own order in any mode or desk state; a signed order is carried out exactly as for a bank with
  no desk (the Phase 4 marketplace's checks: the offer of that month, the bank's limit on one borrower, its cash). Other
  course (as first built): the rule binds what is signed. Lives: `agents/syndication-policy.ts judgeOrders`,
  `businesses/syndications.ts lockPurchases`, `game/month/lending.ts`.
- **9.26.19 (revised)** The RULE by mode: by hand the player's own figures, a policy holds them inside the house's bounds, a
  department head uses the house's; where the player never set a rule the house's figures are the rule in every mode. A
  department head proposes nothing while the bank is not well capitalized, is held by an order or (9.26.32) depositors are
  running. In every mode the rule proposes, never buys and never stops a signed order. Lives: `ruleInForce`, `purchaseFacts`.
- **9.26.20 (revised)** Proposing is intake: the rule proposes nothing unless the desk's business is effective (suspended or in
  runoff: none, in every mode). The desk with authority governs; after a conversion that is the partner desk, which starts
  with the player's own rule of the desk it replaces (NEW: it was put back to the house's). Other: a rule per bank, not per
  desk. Lives: `governingDesk`, `syndicationDesk(..., rule)`, `businesses/settle.ts:414` (`b.converts`).
- **9.26.24 (superseded by the new row below)**.
- **9.26.27 (revised wording)** ...proposals use the room in the order offers were made; every signed order for a part on
  offer uses the room of those signed after it, whether it is inside the rule or not (it is bought either way).
- **9.26.32 (revised)** Under a department head the rule proposes nothing while depositors run on the bank; a signed order is
  still the player's and is carried out.

### New defaults (number them after 9.26.33; each taken by default)
- **A. Months that draw nothing.** The piece kept of a led credit stays on record and apart from its cohort, as in the game.
  While it pays it is repaid with its cohort and does not fall behind. Where it is behind, nothing that takes a draw happens
  (no cure, no further roll, no charge-off, no foreclosure completed) and what takes none does (30 days in trouble → 60 days;
  collateral awaiting sale sold at its product's pace). So a forecast or a replay projects neither the cure nor the loss of a
  led credit that is behind; the guidance says so. Other course: move the piece by its cohort's shares (needs one record
  spread over several stages; not built). Lives: `bank/loan-book.ts chargeOffLoans`, `bank/material.ts stepMaterial(rng | null)`,
  `game/month/lending.ts:69`, guidance in `businesses/selectors.ts`.
- **B. A note is collected on its own schedule.** The participants' share is reckoned from `recoveryDue(back, age)` for that
  loan (nineteen equal parts in months 6–24, odd cents last). The bank's own ring pools a product's write-offs of one month
  before dividing, so with two such workouts of one product in one month the bank's monthly receipts can differ from the
  per-loan schedule by under 19 cents in timing, never in total. Other: read the bank's ring. Lives: `credit/delinquency.ts recoveryDue`.
- **C. A credit outlives its piece while a note is uncollected.** It stays on the desk's book (administered, counted in its
  costs and span, balance 0), and a desk in runoff is discharged only after the last collection. Other: settle the claim at
  once at a discount, or the agent advances it. Lives: `businesses/syndications.ts execute`, `invalidSyndications`.
- **D. Levels of looking must be listed lightest to hardest** (rB N2): registration refuses a list whose `catches` falls,
  because the rule compares looks by position. Other: compare by `catches`. Lives: `businesses/catalog.ts registerSyndications`.
- **E. The study's servicing schedule is reckoned in whole numbers** (rC N4), rates read to the millionth; the worksheet has
  its own fraction. 162 of 2,916 cases move by one cent; no decision, band, crossing or payback month changes. Lives:
  `businesses/syndication-economics.ts`, `bin/syndications-study.ts`.
- **F. An order for a part that is not on offer** (`outside: 'Offer'`) is passed over by the marketplace as in Phase 4 and is
  not logged as outside the rule; more than is on offer cannot be signed at all (the marketplace's check at submission).

### New key figures of `pnpm sim:run --syndications-example` (2,864,041 bytes; `f1a/example-1.out`)
- Unchanged, byte for byte as JSON values: `timing`, `led`, `boundary`, `servicing`, `default`, `windDown`, `profitability`,
  `study.bands`, `study.installations`, `study.funnels`, every band tally of every sweep.
- `purchases.signed.judged[0]` now `{..., outside: ''}` (field renamed from `reason`).
- `purchases.modes[].outsideTheRule` (legal $3,913,832.97): Manual signed 903 ($500,000.00, tier 4, no look) and 904
  ($3,913,832.97, thorough), both inside its own rule, bought $4,413,832.97 after an $18,000.00 look (as before). Policy:
  `Grade` and `Amount` (904 for $1,956,916.49 = half the legal limit + 1 cent), BOUGHT $2,456,916.49, look $18,000.00, two
  `told` lines. Delegated: `Grade` and `Amount` (904 for $978,458.25), BOUGHT $1,478,458.25, look $18,000.00, two `told` lines.
  (Before: Policy and Delegated bought 0 with two `refusals`.) `purchases.authority` text changed.
- NEW `workout` (invented county that also asks for office loans; product `cre_nonowner_office`; shipped `abNote` 25% / 30%,
  recoveries months 6–24): led month 18, legal $3,869,240.79, asked $15,476,963.16, kept $1,934,620.39, placed
  $13,542,342.77. Split in month 21: piece $1,924,803.52, written off $481,200.88, expected back $144,360.26. Participants:
  $3,368,406.17 came off their parts, $1,010,521.82 still to collect, $2,357,884.35 forgiven (pro rata of the bank's net loss
  $336,840.62 is $2,357,884.34: one cent of rounding), no cash that month. Collections: bank $7,597.90 a month in ages 6–23
  and $7,598.06 at 24 (= $144,360.26); participants $53,185.30 a month and $53,186.42 at 24 (= $1,010,521.82). Custody 0
  every month, every cent placed accounted for ($13,542,342.77), note closed.
- `study`: only the $10B bank's $75M credit at hold 0.1 ($57M placed), 162 cases, by one cent: base case unit
  $638,815.33 (was …32), at offer $2,801,076.65 own costs (was …60) and $1,665,188.81 allocated (was …76).

### Open items to list (not built), with destination
1. Desk history grows by a whole close a month and is re-executed at load (rA N4) → Stage 36 long histories, Phase 12.
2. A desk with no producer yet exits at no termination cost, as the swaps desk does (rB N3) → an OWNER_DECISIONS row or Stage 34's exit reconciliation.
3. Proposals ignore cash, and a look is paid on a part then cut to zero by cash (rB N4; inherited Phase 4 marketplace) → Stage 27 (partial fills) and Stage 35 (funding beside a proposal).
4. Economics observations rC N1–N3 (band is a restatement on own costs; servicing the overline already earned; one light seat) → Stage 36 and Phase 12 (existing open item 9).
5. Opening-month accrual asymmetry (rA N3, 9.26.13) → Stage 27, one convention on both books.
6. The doubled last payroll is a literal 2 here and in `swaps.ts` (rA N5): left, no config figure other desks read → Phase 12 with the swaps desk.
7. NEW: a forecast or replay holds a led credit that is behind (default A): no projected cure or loss → Stage 35 (say it on the screen), Stage 36 (combined shocks on forced paths read it knowingly).
8. NEW: note schedule per loan against the bank's pooled ring (default B) → Stage 27 both-book settlement.
9. NEW: with advice only, a bank that is not well capitalized, suspended or in a run can still buy parts by the player's own
   order, as it always could without a desk (Phase 4 has no such gate; 12 §1 allows hard gates only where law requires).
   For the owner's information with 4.10.1, not a pending decision.
10. The rule and its proposals exist only while a desk stands (rB N5): unchanged; with no desk the marketplace is as in Phase 4.

## Shortcuts, assumptions, limitations
- Finding 1 holds a late piece rather than projecting its expected path (default A); both reviewers named a recorded hold as
  an acceptable closure. The piece's own expected loss is therefore absent from the bank's forecast of that loan (its
  allowance is still built from the grid, which includes the piece).
- `missed` (a missed payment) cannot be forced through the borrower's fortunes, so the held tests put the piece there by hand
  (stage and the cohort's slot together); every other standing is reached by playing the game.
- The CRE tests run on an invented stand-in county that also asks for office loans (`propertyConfig`); the bank is in no
  county market there, so the foreclosure pace is the default one. `playAlong` on a CRE piece is not tested (the economy
  fixture lends on no property); the held-piece logic does not depend on the product except for the collateral sale.
- The A/B note is tested where the player orders it on one loan (`loanActions`). The pooled 60-day modification path never
  touches a led piece (it is held apart in every month).
- Lint clean on changed files only; no Playwright file is affected (no screen reads the desk).
