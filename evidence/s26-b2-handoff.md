# Stage 26 builder 2 — handoff (final)

Status: **READY** for builder 2's scope (purchase side and rule, bounded recommendations and signature in every
mode, control modes, routes and lifecycle, reconciliation over spans, forecasts, save, focused tests, inactive
equivalence). A planned handoff, not a PASS. Builder 3 owes C8 (study), the CLI example and D1–D4.
All paths are under `/home/user/Bank-Analyzer/denovo/`. Builder 1's note: `../b1/handoff.md`; design: `../design.md`.

## What builder 3 must know first

1. **A defect in builder 1's work was corrected (C10).** In any month that draws nothing (a forecast, a preview,
   `engine.playAlong`) `game/month/lending.ts` dropped every loan record; the desk then found no retained piece
   and serviced every led credit as repaid in full that month (participants "paid" their whole stock, book
   emptied, administration cost gone). b1's handoff line "a forecast … services what there is by cohort runoff"
   was not true. Now such a month keeps the records of led pieces only (`packages/sim/src/game/month/lending.ts:69`)
   and they take their cohort's share of what falls behind in the credit step, never upward
   (`packages/sim/src/bank/loan-book.ts:662`). Neither line acts without a led piece, so inactive paths are unchanged.
   If your CLI example or study forecasts a desk, its projected servicing is now gradual.
2. **`submitSyndications(catalog, state, order)`** now takes the catalog (the rule's tier and level are checked).
3. **`syndications.json` has a new block `purchase`** (W8, frozen before any result; sentence added to `source`).
   `bands` and `study` are untouched. The desk order has a third exclusive form `{ rule }`.
4. **Versions, pins, existing assertions: nothing changed by me.** Save stays 109, rule 52. The new state
   (`desk.rule?`, `plan.purchase?` in each close) exists only on a desk, so the default game has no new leaf:
   `save.test.ts` and `economy-game.test.ts` pass with builder 1's pins untouched. No existing test was edited.
5. The partner route in the engine pays one seat's payroll and gives up the partner's share (same as the swaps
   desk). The valuation's conversion block follows that (see default 9.26.25).

## What was built

- **Purchase rule** `packages/sim/src/agents/syndication-policy.ts` (new): `ruleInForce` :38, `capOf` :97,
  `concentrationLimit` :102, `proposeTerms` :109, `judgeOrders` :131. Pure, on known information only
  (`KnownOffer` has no `odds` or `lemon`).
- **Desk** `packages/sim/src/businesses/syndications.ts`: `Purchases` :49, `purchaseBounds` :146,
  `purchaseRuleInForce` :151, `partsOutstanding` :157, `purchaseFacts` :169, `governingDesk` :177,
  `purchaseProposals` :186, rule order applied at lock :208, `lockPurchases` :253 (called :242),
  `ruledPurchases` :278, `recordPurchases` :284, `invalidPurchases` :471 (re-derives proposals and judgments of
  every saved close; diligence = cost of the accepted orders; bought + declined ≤ accepted).
- **Month**: `packages/sim/src/game/month/lending.ts:193` buys only the signed orders the rule accepted, `:200`
  records the result on the desk. With no desk the Phase 4 path is byte for byte as before.
- **Config** `packages/config/src/syndications.ts` (`purchase` :24, `purchaseRule` :48, order `rule` :50),
  `packages/config/data/businesses/syndications.json`; registration refuses bounds naming an unknown look or tier
  (`packages/sim/src/businesses/catalog.ts:460`).
- **Routes and exit valuation** `packages/sim/src/businesses/syndication-routes.ts` (new): `syndicationRoutes` :37
  (entity, power, bars, approvals, licences, cost, delay, dependencies, economics, KPIs, alternatives, exit basis
  and ways; six unavailable combinations with reasons), `syndicationValuation` :109 (sale indication, adverse,
  no buyer, zero proceeds; conversion with the bank's break-even share).
- **Selectors** `packages/sim/src/businesses/selectors.ts`: `view.syndications` (routes) :142; per case
  `valuation` :344, `purchase` :346 (rule own / in force, bounds, live proposals, last month's buying); guidance extended.
- Change list, digest and log: `business.syndications.<id>.purchases` (mode of the desk, rule, proposals, signed,
  refused, "Nothing is bought without the player's order"); a business-log line for every refusal (cause) and for
  what was bought, looked into and walked away from (effect).

## Checklist coverage (tests are new files; all pass)

- `packages/sim/test/syndication-purchases.test.ts` — 25 tests. R6 (12% vs 3% bad parts within 4σ over 1,200
  months; uplift ln(1+0.12(e^1.5−1)) = 0.349108 vs 0.099348 in the bought cohort's grid risk), R7 (hidden share
  0.12 / 600⁄9,400 / 180⁄8,980 by count and by 3,000 simulated purchases a level; one `loans.diligence` entry of
  $24,000.00, none later, none for a refused order; a look that finds a bad part is paid once, buys nothing),
  R8 (pure edges and through the runner at the cent: amount, grade, diligence, concentration incl. cumulative
  and negative room), R9 (manual / policy / delegated: proposals inside the rule in force, nothing bought
  unsigned, lock = view, signed proposal bought alone, signature lapses; refused signed orders; `assembleDecisions`
  adds no order in any mode; style, set-all, rule order, policy order, stale decisions, forecast, preview grant
  nothing), capital and runoff closure, save corruption of a month's buying.
- `packages/sim/test/syndication-lifecycle.test.ts` — 26 tests. C4 (four routes declared and exercised, legal-only
  lock, unavailable combinations), C5 (refusal ×3, cancellation and refiling, consent expiry and renewal with last
  blocked / first effective turn, separate funding / staffing / capacity / readiness, finding → suspension → cure →
  explicit restart, agreement expiry → renew → restart), C6 (no activity, overload by capacity, span and step,
  adverse stress on a forced path, wind-down empty and with a credit to zero, sale proposal with no buyer and no
  proceeds, sale vs conversion, conversion reconciled once across two desks, cancelled conversion), C9 (per-line,
  style and set-all switching, manual / policy / delegated applied figures in change list, digest and log, capital
  hold-back, reserved acts never automated under Chair).
- `packages/sim/test/syndication-reconciliation.test.ts` — 13 tests. C7 (month / quarter / YTD / trailing ×
  revenue / RWA × bank / parent / consolidated under a holding company: totals = statements, FTP, allocated and
  overhead net to 0, rows add to totals field by field, Treasury `alm`, `shared`, `legacy`, `parent`,
  `eliminations` explicit, equity roll, cash; re-added from ledger periods; RI/HI 5.l and 5.f from the chart's
  mapping, RC/HC 20 at 0; product view), C10 (packet = game forecast, no payoff in projection, draft vs applied on
  common months, refused draft, no invented renewal / restart, disclosure text), C11 (interrupted orders, duplicate
  replay before and after reload, export / reload / identical continuation, older / newer / damaged / tampered /
  projection imports refused, 45-month history whole in the save and 36 in the packet with equal forecasts).

## Tests, lint, typecheck (all on Node 24.22.3, pnpm 12.26.0)

- Final focused batch (log `t3.log`): **59 files, 757 tests pass**. Command: `pnpm exec vitest run packages/config`
  plus `packages/sim/test/{material,programs,sales,syndications,syndication-desk,syndication-purchases,
  syndication-lifecycle,syndication-reconciliation,swap-corrections,customer-derivatives,business-authority,
  business-catalog,business-profit,business-service,entity-books,save,economy-game,game,corporate,
  treasury-policies,policies,operations-policies,regulation-policies,automation,forecast-closure,credit,
  credit-game,ledger,reporting,ndfi}.test.ts`.
- My three files alone: 64 tests. All five syndication files: 109.
- `pnpm exec vitest run packages/ui apps/web packages/data-schema`: 18 files, 169 pass.
- `pnpm exec eslint <every changed or new .ts in the tree>`: clean. Typecheck clean: config, sim, data-schema, web.
- Not run (coordinator only): `pnpm verify`, W13, Playwright, the whole Vitest suite.

## Inactive equivalence (I2, I3)

- `../b1/examples.sh b2/after` after all edits: 32 of 32 exit 0. 28 byte-identical to `b1/base`; the same four
  (`abl-example`, `ndfi-example`, `warehouse-example`, `correspondent-example`) differ only by inserted rows for
  accounts 2377 and 7187 with amount 0 (88 rows, checked structurally, script `b2/diffrows.py`). All 32 are
  byte-identical to `b1/after`. Still not captured at base (builder 3 or coordinator): `--business-profit`,
  `--business-demand`, `--entity-books`, `--business-authority`.
- Pinned games (`save.test.ts`, `economy-game.test.ts`) pass unchanged. The default supplied game was not replayed
  by me; nothing I added runs without a desk (`lending.ts:69` and `:193`, `loan-book.ts:662` need a led piece or a desk).

## Supplied-data games played

None. Everything used invented fixtures (`syndication-fixture.ts`; the macro, industry and market fixtures for the
strained-market test). The stage's count stays at builder 1's one (default opening game, 120 months).

## Defaults taken (for OWNER_DECISIONS, continuing builder 1's list)

- 9.26.15 A purchase is signed by the existing `participationOrders` entry of the month (the player's own in every
  mode, cleared when the month resolves). Other: a second channel of signed buys on the desk order.
  `game/decisions/programs.ts` (unchanged), `businesses/syndications.ts ruledPurchases`.
- 9.26.16 The rule has four limits: the most of one part as a share of the legal lending limit, the weakest
  credit tier, the least look, and parts bought outstanding as a share of total capital. Other: dollar caps, a
  limit by seller. `config/src/syndications.ts purchaseRule`, `agents/syndication-policy.ts`.
- 9.26.17 House figures (W8, frozen): a quarter of the legal limit a part (a policy at most half), the third of
  five tiers (a policy the fourth), the standard look at least, a quarter of total capital in all (a policy half).
  `config/data/businesses/syndications.json purchase`.
- 9.26.18 While a desk stands the rule binds what is signed: an order outside the rule in force is refused whole
  at the lock, before anything is looked into or paid, and never cut to fit. With no desk the Phase 4 marketplace
  is unchanged. Other: a rule that only advises; cutting orders to fit. `syndications.ts lockPurchases`.
- 9.26.19 By hand the player's own rule stands, a policy holds it inside the house's bounds, a department head
  uses the house's and closes buying while the bank is not well capitalized or is held by an order. In every mode
  the rule proposes and never buys. Other: automatic buys under a policy (refused by 4.10.1, 9.P1d). `ruleInForce`, `purchaseFacts`.
- 9.26.20 Buying is intake: closed unless the desk's business is effective (suspended or in runoff refuses). The
  desk with authority governs; after a conversion that is the partner desk. Other: buying through a suspension.
  `governingDesk`, `purchaseFacts`.
- 9.26.21 A rule order is one of the desk's three exclusive monthly orders (policy, renewal, rule). Other: several
  orders a month. `config/src/syndications.ts syndicationOrder`.
- 9.26.22 The rule proposes its least look and reads only the seller's file; the relationship with a seller does
  not change a proposal. Other: a harder look for a seller never dealt with. `proposeTerms`.
- 9.26.23 Parts bought, their interest, allowance and capital stay with their loan products, and the cost of
  looking with loan review and the originations pool; the desk's row has fees and costs only. Other: attribute
  them to the desk. `businesses/profit.ts` (unchanged).
- 9.26.24 In a month that draws nothing the pieces kept of led credits stay on record and move with their
  cohorts; every other loan record is dropped as before. Other: leave the desk to settle a payoff that did not
  happen, or carry credits without a record. `game/month/lending.ts:69`, `bank/loan-book.ts:662`.
- 9.26.25 Exit valuation is a read model: a sale by `indication` on the last year's fees and allocated earnings,
  quality the paying share of what is serviced, growth of the stock, the cycle discount; a conversion by the
  bank's break-even share of the fees, counting one partner seat. No proceeds either way (9.P1a). Other: a table
  of partner shares in config. `businesses/syndication-routes.ts syndicationValuation`.
- 9.26.26 Route declarations show a direct-cost break-even only (one producer and the platform for a year over
  the house's fee: $300,000 and $60,000,000 placed). The allocated figure is the study's. `syndicationRoutes`.
- 9.26.27 Concentration counts both products for parts bought, on capital as last reported; proposals use the
  room in the order offers were made, signed orders in the order signed. `partsOutstanding`, `judgeOrders`.

## Shortcuts, assumptions, limitations

- The rule binds at the lock, not at submission: an order outside it is accepted into the queue and refused when
  the month runs (logged with its reason). The view gives each part's cap and room beforehand.
- No `previewPurchases` API: a draft purchase is previewed as any decision is (submit to a copy and forecast).
- In a projection the participants' share of the cohort's expected roll into delinquency shows as principal
  repaid, not as loss; the bank's cash and income are unaffected (passes through custody).
- Lift-out's `portableClients`, `disputeRisk` and `attrition` are signed terms with no effect on this line (one
  funnel; listed among the unavailable combinations).
- Under the frozen config the panel's stress cut cannot bind: twelve members × $5M = $60M is below
  $200M ÷ 3 (the highest stress) = $66.7M. Not tuned (W8); exercised with an invented smaller `monthly`.
- Not exercised by a test: the desk's hold-back during a depositor run (`reason: 'Funding interruption'`, builder
  1's code): the stand-in bank has no county markets and begins no run. Likewise the generic forecast items of
  C10 that this line does not change (six earnings effects, capital paths, survivor bands, dismissal, final-month failure).
- `constraints.capacity` (builder 1) is the month's capacity at the lock, not what is left after leading.
- `invalidPurchases` ties diligence to the accepted orders, not to the ledger account (loan review expense also
  holds ordinary reviews); the tests tie the journal entry.
- Under a policy or a department head the player's own signed order can be refused by the rule; the remedy is to
  take the desk by hand or widen the rule first (9.26.18–19). If the owner prefers the signature to override the
  rule, it is one condition in `judgeOrders`.

## Scratch

`b2/probe/p1–p8.ts` (run from `packages/sim` with `pnpm exec tsx`), `b2/t1.log`–`t3.log`, `b2/after/` (examples),
`b2/diffrows.py`, `b2/examples.log`.
