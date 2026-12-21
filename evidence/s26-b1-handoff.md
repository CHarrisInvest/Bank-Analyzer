# Stage 26 builder 1 — handoff (final)

Status: **READY** for builder 1's scope (design, shared foundation, agent side, focused tests, inactive equivalence).
A planned handoff, not a PASS. Design note: `/tmp/claude-0/s/597193682272/scratchpad/p9/s26/design.md`.
All paths below are under `/home/user/Bank-Analyzer/denovo/`.

## What was built

- **Config** `packages/config/data/businesses/syndications.json` (schema 1; W8 figures, `bands` and `study` frozen in
  `source` before any result), `packages/config/src/syndications.ts` (strict Zod: `syndicationSchema`,
  `syndicationMandate`, `syndicationPolicy`, `syndicationOrder`, `syndicationLines`), `src/bank.ts`
  (`bankConfig.syndications`), `src/index.ts`, `src/authority.ts` (`terms.syndication`, required on the line and only
  there), `data/businesses/authority.json` (profile `syndications`: bank, ordinary, four modes, no `addonOf`),
  `data/accounting/coa.json` (2377 "Participants' funds held as agent" RC 20; 7187 "Loan syndication agent fees"
  RI 5.l; appended as the LAST two leaves).
- **Pure arithmetic** `packages/sim/src/businesses/syndication-book.ts`: `leadTerms` (:124), `allocate` (:94),
  `others` (:64), `held` (:70), `shared` (:82), `service` (:166), exact `mulDivFloor/Ceil` by BigInt.
- **Desk** `packages/sim/src/businesses/syndications.ts`: `syndicationDesk` (:75), `submitSyndications` (:90),
  `policyInForce` (:108), `lockSyndications` (:125), `clearSyndications` (:165), `leadingDesk` (:176),
  `costSyndications` (:195), `execute` (:224, pure close, re-run by validation), `settleSyndications` (:269),
  `retainedPieces` (:310), `invalidSyndications` (:338, every tick and at load).
- **Material loans** `packages/sim/src/bank/material.ts`: `MaterialLoan.agent?` (:78), `LeadDesk` (:82),
  transient `MaterialBook.agentEvents?` (:116), `formLoans(..., lead)` (:326–:421), `trim` keeps every agent
  loan (:440), events from `stepMaterial` (:488–:578) and `actOnLoans` restructure (:694), `sell`/`participate`
  refused on an agent loan (:647), `participatedOut` skips agent loans (:740).
- **Hooks mirrored from swaps**: `businesses/catalog.ts registerSyndications` (end of file), `books.ts`
  (`EntityBooks.syndications`, `compactEntities`), `settle.ts` (:66, :114, :129, :414, :434), `lifecycle.ts`
  (offer, convert, relaunch after discharge, restart check, runoff sets `desk.exit`, refusal on an unsigned or
  expired agreement), `validation.ts`, `entity-validation.ts`, `agency-license.ts discharged`, `health.ts`,
  `profit.ts capture`, `selectors.ts` (view block `syndications`, readiness, `projectedBusinesses`),
  `game/decisions/index.ts` (`DecisionPatch.syndications`), `game/loop.ts` (register :398, patch routing :754,
  mode switch :737, `previewSyndications` :881), `game/month/business.ts` (lock :44, clear :63, cost :85,
  settle :103), `game/month/lending.ts` (:205).
- **Month order**: lockDecisions (order, standing, cost) → clearing (panel room on prior information) →
  originations (credits led inside `formLoans`) → opex (`syndications.office`) → corporate 11a (`funded`,
  `advanced`, `agentFee`, `collected`, `remitted`, `servicing`). Custody 2377 closes at zero every month.

## Versions and the assertions edited (W9, I4)

- `SAVE_VERSION` 108 → 109 (`packages/data-schema/src/save.ts:14`); `RULE_VERSION` 51 → 52
  (`packages/sim/src/save/identity.ts:7`). No migration.
- The one version assertion: `packages/sim/test/treasury-policies.test.ts:136` (108 → 109, dated comment).
- Pins, re-pinned once with dated comments after proving the old pins by removing the two new zero leaves
  (`packages/sim/test/previous-books.ts beforeSyndications`, which also throws if any desk or agent loan exists):
  - `packages/sim/test/save.test.ts`: `beforeSyndications(state)` = `6d0fc3979c11bd26` (24) / `6390585f5865f438`
    (120), the Stage 25 values; new inline `0276bf8ed27ce625` / `577a22e89655d60d`. Every earlier leaf-removal
    assertion in the chain now runs on `beforeSwaps(beforeSyndications(state))` and still passes unchanged.
  - `packages/sim/test/economy-game.test.ts`: old `af493b8d9fe27a7f` / `4081e8d364565b8f` reproduced; new
    `fc170f0174f421b5` / `cd4a03b81043b99f`.
  - `tools/verification/pins.ts`: `e43cf81c3f408aa1` / `16f33bb978fb6977` → `5d1e9fd025c5efcc` /
    `1eaf2d0de9a80fc6`. `packages/sim/bin/run.ts` prints "Without syndication accounts" (= the old pair) and the
    older lines on top of it ("Without swap accounts" = `7452c2fef6fe42fe` / `db257385cb492268`).
- No other existing test, snapshot, budget, timeout or discovery setting was touched.

## Inactive equivalence (I2, I3)

- Default supplied game, once: `pnpm sim:run --months 120 --checkpoints` → `b1/default-game.out`. Data
  `2026-06-30-ba8e91da0b`; quarter36 8,396,734; release45 41,821,950; NI 910,094,266; assets 38,332,966,781;
  CET1 3,760,094,266 cents (all equal to the checklist). Compressed save 25,372,829 bytes (+48). Measured before
  the last edits to selectors, profit rows and `trim`, none of which runs without a desk; the coordinator's
  chain re-measures.
- Not measured by me (coordinator's diagnostics): trailing NI $3,420,425.50 and the severe plan gap.
- CLI examples: 32 captured before any edit (`b1/base/`) and after (`b1/after/`), script `b1/examples.sh`.
  28 byte-identical. Four (`abl-example`, `ndfi-example`, `warehouse-example`, `correspondent-example`) differ
  only by the two empty statement rows for 2377 and 7187 (structural JSON diff: only added zero rows, no value
  change). NOT captured at base, so not compared by me: `--business-profit`, `--business-demand`,
  `--entity-books`, `--business-authority` (they are not example flags in my list; builder 3 or the coordinator
  compares them against the base worktree).
- Function level: `formLoans` with an idle desk equals `formLoans` with none (`syndications.test.ts`).

## Tests (all pass)

- `pnpm exec vitest run packages/sim/test/syndications.test.ts` — 26 (config, registration, `leadTerms`
  boundaries and property, `formLoans` with a lead, hand examples of servicing to the cent, three fast-check
  properties with explicit edge cases).
- `pnpm exec vitest run packages/sim/test/syndication-desk.test.ts` — 19 through the real month runner with
  invariants on (timing 6/3 turns, last blocked turn, orders, leading, fee once, custody journal, phase order,
  retained piece ACL/RWA/limit, legal-limit and panel boundaries at the cent, partner share, six months of
  servicing against BigInt recomputation, payoff, default through write-down and liquidation, modes, expiry,
  save/reload/corruption, profitability tie in four spans × two methods, forecast and preview).
- Final focused batch (log `b1/t5.log`): 49 files, 568 tests pass: all `packages/config` tests, `material`,
  `programs`, `sales`, `swap-corrections`, `customer-derivatives`, `business-{authority,catalog,profit,service}`,
  `entity-books`, `ledger`, `reporting`, `ndfi`, `treasury-policies`, `save`, `economy-game`, `game`,
  `corporate`, both new files. `apps/web`, `packages/ui`, `packages/data-schema` unit tests: 18 files, 169 pass.
- `pnpm exec eslint <every changed .ts>`: clean. Typecheck clean: sim, config, data-schema, web.
- Not run (coordinator only): `pnpm verify`, W13, Playwright, the full Vitest suite.

## Supplied-data games played (W8)

One: the default opening game, 120 months, once. Everything else used the invented stand-in bank
(`packages/sim/test/syndication-fixture.ts`, `bin/servicing.ts setup`).

## Defaults taken (builder 3 records as 9.26.x; full text in the design note)

1 standalone bank line, six turns (three as partner), swaps link is advice not a lock · 2 retained piece stays in
the loan grid · 3 keep exactly `min(house, legal × hold)` and at least `skin` of the credit · 4 one agent fee at
closing on parts placed, recognized at once · 5 servicing skim at the existing 7160 rate, posted by the desk,
old product skim skips agent loans · 6 pro rata, no recourse, property taken in kind · 7 synthetic panel, room cut
by market stress, always funds · 8 `sell`/`participate` refused on a led credit · 9 accounts 2377 and 7187, one
re-pin · 10 mandate `{panel, expires, accepted, approved}` · 11 (builder 2) purchases signed by the player each
month · 12 no same-borrower aggregation across credits.
Added while building: 13 participants' interest is on the average of what they held at the open and close of a
month paid through, at the rate known at the open; none in the opening month, none in a month a payment is
missed; a cure pays the months missed. 14 `ci_line` and other drawing or pooled-collection products cannot be
led (registration refuses them): a revolver's later draws would lift the piece kept over the limit.

## Shortcuts, assumptions, limitations

- Control modes: `policyInForce` is implemented and unit-tested (manual keeps, policy clamps to `hold.least..1`
  and `fees[0]..fees[2]`, delegated uses `hold.standard` and `fees[1]` and stops leading when not well
  capitalized or held by an order). Digest, change-list and set-all coverage (C9) is builder 2's.
- Lifecycle paths are wired (refusal, runoff, discharge, offer, convert, restart) but only launch timing,
  commit, expiry → suspension and servicing in suspension are tested. C4, the rest of C5, and C6 are builder 2's.
- Lift-out brings producers on the usual lag; no portable book is admitted (one funnel, no second demand).
- A led credit's legal-limit check is on the piece kept at closing; the limit later moves with capital while
  the piece only amortizes.
- Participants never fail to fund (Stage 27). No later sell-down of the piece kept.
- `queue` and `unpaid` on a close are always 0 (a bank desk pays in cash and services everything); they exist
  because `lifecycle.ts` offers read them.
- A forecast leads nothing (`formLoans` runs only where loans are drawn) and services what there is by cohort
  runoff; `previewSyndications` is covered by one smoke test.

## What builder 2 must know first

1. The purchase side ALREADY EXISTS and is untouched: `packages/sim/src/game/programs.ts`
   (`offerParticipations`, `buyParticipations`, `purchaseRisk`, `relationshipWith`, lemons = the `u_channel`
   uplift, diligence levels and cost), decisions `participationOrders` (`game/decisions/programs.ts`,
   `agents/assemble.ts` passes them through unchanged in every mode), config
   `packages/config/data/credit/programs.json participations`. R6 and R7 are tests on that machinery; R8/R9 add
   the rule (amount, grade, diligence, concentration) that proposes, with the player's order as the signature.
2. `syndicationOrder` is `{month, id, policy | renew}` (exactly one). Add purchase proposals or signed buys
   there or keep `participationOrders`; add purchase bounds to `syndications.json` (schema is strict; `study`
   and `bands` are frozen, do not edit them). Save and rule versions are already raised for this stage.
3. The desk's mode comes from `settings.modes.staffing` (as swaps): `game/loop.ts:737`.
4. `material.agentEvents` exists only between lock and 11a; a saved game holding it is invalid.
5. Fixture: `packages/sim/test/syndication-fixture.ts` (`openDesk`, `launch`, `ask` to put an exact credit
   before the lenders; the stand-in bank lends only `ci_term` among the led products). The producer joins at
   month 15 on the build route; a partner leads in its first month.
6. Probes and logs: `b1/probe/*.ts` (run with `pnpm exec tsx <file>` from `packages/sim`), `b1/t*.log`,
   `b1/pins-run*.log`.
