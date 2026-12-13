# 27 — De Novo development assessment

**13 December 2026 · [de-novo at 5d150a91](https://github.com/CHarrisInvest/Bank-Analyzer/tree/5d150a913dc3b7ec99a34654f30ca9d7f734a358)**

## Recommendation

Keep the engine, data pipeline and interface. First address lost decisions, missed closure warnings and
inconsistent measurements. A player needs to know what was saved, whether a strategy survives and what risk it carries.
Establish comparable financial measures before changing economic parameters. Introduce the parent company and
consolidation before capital markets in Phase 8.

[Independent validation](28_assessment_validation.md) confirmed the findings at this revision. This edition
incorporates its corrections and preserves the original measurements. See [STATUS](STATUS.md#next) for the proposed planning
handoff. The [roadmap](23_roadmap.md) and [owner decisions](OWNER_DECISIONS.md) remain in force.
The assessment authorizes no implementation, balancing change or new acceptance threshold.

**Evidence.** Reproductions used a temporary copy of the unmodified branch. Other findings follow from tracing the
code or from earlier project measurements identified below. Pull request #398 completed Phase 7 on `de-novo`.
The game, spec and processed inputs at the subsequent merge into `main` (#399, `5873b5ec`) match the reviewed revision.
Live deployment was outside the review.

**Path key.** S = `denovo/packages/sim/src`, W = `denovo/apps/web/src`, C = `denovo/packages/config/data`, UI =
`denovo/packages/ui/src`, B = `denovo/packages/sim/bin`. Design references are in `docs/spec/`. Use the named
functions as anchors when the files change.

### Recommended approval order

| Order | Scope | Evidence for moving on |
|---|---|---|
| 1 | C1–C2 · Saves and failure warnings | Both reproductions become regression tests. Every accepted action remains recoverable and the chart agrees with the failure record. |
| 2 | H1, H3 · Reports and tax | A player can reconcile a KPI to the accounts, the period and the rule that produced it. |
| 3 | H2, H5 · Economic baselines | Compare matched banks and strategies across seeds before approving any change to parameters. |
| 4 | H4 and Phase 8 · Corporate structure | A parent and its bank tie independently and as a group before stock, valuation or acquisitions depend on them. |

### What to keep

The most valuable existing features are reproducible monthly outcomes, a ledger that can explain a financial
result, distinct live and forecasting workers, and a choice of who runs each department. Build player guidance
around these. Every important decision should answer three questions. What is likely to change? What could go
wrong? How will I know what actually happened?

## Critical issues

### C1 · Applied decisions can disappear while the banner says “Saved” — reproduced in Chromium

**Affected** W/state/game.ts · W/screens/{Saves,Shell}.tsx · W/persist/db.ts · W/engine/host.ts

1. Start a Balanced bank on the existing three-county market fixture, play July, wait for Saved and download the
   August file.
2. Switch deposit pricing from Policy to Manual and apply 4.50% to the money market account. Its previous
   displayed rate was 1.78%. The banner still says Saved.
3. Open the downloaded file from Settings. Load the original game's August autosave. It is back on Policy. The
   original game's new manual setting has no recovery point.

The imported game should reflect its file. The defect is that switching games loses the original game's accepted
work. A successful submit advances the revision without marking it unsaved. Import drains prior autosaves but
does not save the current revision before replacement. Reloading the page or starting another game can also lose
the latest applied decisions. Ordinary load preserves them when the write succeeds, but proceeds even if the
write fails. See `submit`, `importFile`, `start` and `open` in W/state/game.ts. There is also a timing risk if
an in-flight save schedules another timer as the queue is being drained.

**Proposed fix and test.** Track the last durable revision per game. Mark accepted changes dirty immediately,
coalesce writes, and ensure a completed write can only acknowledge its own game and revision. Require a
successful checkpoint or an explicit discard before replacement. Offer export and retry on storage failure. Keep
unapplied form drafts separate. Extend `denovo/apps/web/e2e/game.spec.ts` with the exact sequence above plus
quota failure, cancelled import, rapid advances, reload, starting a new bank and switching games during a write.
Pass when the original game reopens at Manual 4.50%, the import has its own identity, and Saved always means the
displayed revision is recoverable.

### C2 · Failure in the final projected month is missed by two decision aids — reproduced in the engine

**Affected** S/game/loop.ts · S/game/views.ts · W/engine/host.ts · W/components/DecisionPage.tsx ·
W/screens/Forecast.tsx

I used the ECON-1 macro fixture, advanced 30 months, then applied a controlled loss equal to book equity plus
$5M in memory, following the capital-failure test pattern. The baseline survived. The changed forecast
explicitly returned a capital failure at month index 30. The one-month impact result said `closesBank = false`.
The fan reported 0% closed over one month and 100% over two. I separately reproduced it at the actual 12-month
horizon using the existing COSTLY test configuration in `denovo/packages/sim/test/game.test.ts`. Start OAK-7
hands-on in a $50M deposit county, allow only fed funds and security sales, and order a 120-month
held-to-maturity purchase of class index 1. At $27.0M the forecast failed in month 11 and warned. At $26.9M it
failed in month 12 and gave no warning. Both baselines survived. This deliberately expensive test bank isolates
the boundary.

The `along` loop records the failed month's summary before stopping. Both `impactBetween` and `fan` infer
failure from a shorter array. The main scenario view already uses the explicit failure. The fan also includes a
closed bank in its closure-month band, then substitutes zero when there are no observations left. Players can
read those zeros as economic outcomes.

**Proposed fix and test.** Pass the existing failure month and reason through projections and both preview
callers. Show survival of each path, including when both close, and say whether a change accelerates or
postpones failure. Compute survivor counts separately, mark empty bands unavailable and retain the final
statement for inspection. In `denovo/packages/sim/test/game.test.ts`, `denovo/packages/sim/test/economy-game.test.ts` and
`denovo/apps/web/test/host.test.ts` test first, middle and final month closures, a surviving baseline, both
failing, zero survivors, and no mutation of live state. Verify at the actual 12-month decision horizon and on
the branch planner.

## High-priority improvements

### H1 · Make the player's credit and margin comparisons reconcilable — reproduced and code-traced

**Affected** W/engine/host.ts · W/screens/Kpis.tsx · W/screens/Industry.tsx · S/game/views.ts ·
S/game/month/bank.ts · S/game/credit-views.ts · S/game/supervision.ts · S/industry/selectors.ts

For the player, `ownFigures` in the web host annualizes gross charge-offs from the last month on both the KPI
and peer screens. Competitor rows use twelve months of losses. Bank > KPIs describes a trailing period and
labels the result net. Industry mentions the one-month period but also says net. Credit Quality deducts
recoveries. The supervisory model already sums monthly net losses. Use the existing summary data.

| OAK-7 consumer bank, macro test fixture | Displayed by the KPI host | Independent calculation |
|---|---:|---:|
| Month 12 loss rate | 0.0685% | 0.0178% trailing net losses / ending loans |
| Month 24 loss rate | 0.1335% | 0.0762% on the same trailing basis |
| Month 24 net interest margin | 4.5367% | 4.4487% using total annual net interest income / mean month-end earning balances |

Recoveries were zero throughout this fixture. Annualizing one month instead of using the trailing year explains
the observed loss-rate gap. Ignoring recoveries is a separate defect in a measure labeled net.

**How to interpret the comparison.** The calculations above isolate differences between existing formulas.
[Reporting spec §2](20_reports_metrics_analytics.md) defines annualized net charge-offs over **average loans**
and margin as annualized **tax-equivalent** net interest income over average earning assets. The comparison uses
ending loans and unadjusted income. Treat it as a diagnostic, not an acceptance target. No deviation was
recorded for these definitions.

An uneven loss history or rapid balance growth makes the comparison especially misleading. The player margin is
an arithmetic mean of monthly ratios, the peer margin is a ratio of sums, and the preview uses month-end
balances. A monthly trend and a period margin can legitimately differ when labeled.

**Proposed fix and test.** Put period calculations in simulation selectors. Specify each numerator, balance
convention, partial-year annualization, units and missing denominator. Retain a labeled monthly run rate where
useful. Reconcile Home, KPIs, Industry, Credit, Forecast and supervision to the same underlying months. Test a
recovery-only month, one large loss followed by quiet months, rapid growth, zero balances and 1/6/12/13-month
windows. Show gross, recoveries and net on drill-down. Apply the same discipline to efficiency including or
excluding securities gains.

### H2 · Separate deposit pricing responsiveness from volume won

**Affected** S/markets/clearing.ts · S/game/franchise.ts · S/agents/deposit-policy.ts · S/game/growth-gate.ts ·
C/markets/dynamics.json · C/industry/deposit-backtest.json · B/deposit-backtest.ts

The local replay passed aggregate betas. The player at market pricing had interest-checking betas of 0.53 rising
and 0.43 falling versus 0.11 and 0.02 in filings. These individual player comparisons are printed diagnostics. A
beta measures repricing, not how much money a small branch can attract. STATUS.md §“Left for later phases”
records a policy one step above market drawing six times the deposits the bank lends and manual pricing drawing
most local CD money. Those are previous project observations.

**Proposed work.** Establish a paired-seed baseline before changing any coefficients. Vary offers by 25/50/100
basis points in rural, suburban and dense counties. Measure marginal balances, share, mix, retention after
repricing, funding cost, idle securities, leverage and failure. Hold staffing, tenure, marketing and competitor
mix fixed, then vary them separately. Test diminishing capacity at the office and channel level if supported by
the results. Preserve total county balances and legitimate high-rate strategies. Require the historical replay
and new volume tests to pass together.

### H3 · Reconcile multistate tax and the profitability milestone before group reporting

**Affected** S/game/month/bank.ts · S/bank/tax.ts · S/game/franchise.ts · S/bank/capital.ts · C/tax/rates.json ·
`denovo/packages/sim/test/finance.test.ts` · 17_tax.md · 24_design_decisions_and_realism_notes.md, Phase 1 tax
decision · OWNER_DECISIONS.md 5.6.9

The helper supports weighted state additions but the monthly call supplies only the home state. For a California
bank with 75% of deposits in California and 25% in Wyoming, the deposit-weighted rate is 24.0%. The home-only
rate is 25.5%. On $1M of taxable profit that difference is $15,000 before other effects. The owner-supplied
table and Phase 1 design log use a simplified 19.5% federal rate and deposit weights. [Tax spec §1](17_tax.md)
specifies 21% and the average of deposit and loan shares. The 19.5% assumption has no corresponding row in
OWNER_DECISIONS.md. Later rules also explicitly adjust municipal interest and civil penalties. Reconcile what is
already in that base before adding more adjustments.

**Proposed work.** Define how to assign branch, digital and wholesale deposits, with a fallback at opening.
Trace YTD current payments, negative payables, valuation allowance release and OCI tax to capital. The existing
recent-profit proxy can use fewer than the configured months early in life. Document the intended minimum
history and decide whether forward profitability now belongs in that test. Test a second state opening and
closing, a loss after a quarterly payment, a municipal sale, and the one-time benefit. Preserve the simplified
rate until the policy is explicitly revised.

### H4 · Establish the boundary between the bank and its future parent

**Affected** S/core/tick.ts · S/game/month/index.ts · S/game/month/bank.ts · S/game/state.ts ·
S/accounting/{ledger,invariants,selectors}.ts · S/bank/{capital,tax}.ts · S/game/decisions/corporate.ts ·
S/game/plan.ts

The current player has a single bank. The corporate decisions file contains the leverage election and capital
targets. The corporate tick slot comes after posting, capital and risk checks. Simply posting a dividend or
equity injection there risks a closed period, stale regulatory ratios or a rescue that arrives after failure.
Phase 7's documented growth example reached $845M with 5.1% leverage, with no fresh capital channel.

**Proposed work.** Before Phase 8 implementation, agree which approvals, settlements and cash transfers are
effective at each close. Build a test schedule for bank-only, parent-only and consolidated positions. Test bank
dividends eliminated on consolidation, parent cash constraints, payout restrictions, parent debt funding a
downstream investment, issuance expenses, dilution, double leverage and a proposed rescue after the deadline.
Each entity must balance independently. An unchanged standalone bank must retain its existing behavior.

### H5 · Treat long-run profitability and credit realism as separate acceptance questions

**Affected** S/industry/{month,credit,costs,capital}.ts · S/credit/{model,delinquency,allowance}.ts ·
S/bank/loan-book.ts · C/industry/books.json · C/credit ·
B/{backtest,failures,credit-calibration,industry-stress}.ts · 22_calibration_and_validation.md §§3–5

The local three-seed failure suite passed yet showed five of 30 industry years above the 1.5% ROA reference,
reaching 1.63%. In the historical replay 31.6% of banks were within 15 basis points of filed margin versus 15.8%
for unchanged results. Leverage was within 50 basis points for 37.8% versus 38.6% for unchanged results. The
pass criterion allows the latter difference. These are useful benchmarks with substantial individual-bank
uncertainty, particularly before Phase 8 uses earnings and capital in valuation.

The status log separately records small-bank early delinquencies four to five times the community benchmark,
extreme stress multipliers on low-loss government/financial credits, and a 30× cap on the AI allowance response.
Do not force a single multiplier to fit all three. Compare vintage delinquency, cures, migration, recoveries,
allowance and loss by segment across matched player and AI books. Decompose margin changes by assets, funding,
rate resetting and mix. Run the 30-seed × 20-year stability exercise as an acceptance check and publish misses
separately from mandatory failures. Set tolerance changes only with evidence.

## Architecture and implementation map

| Area | Current design and delivered behavior | Limits or next dependency |
|---|---|---|
| 0 · Assets and parameters | `denovo/tools/data-pipeline/src` ingests geography, deposits, institution seeds, regional factors and macro history. `packages/data-schema` and `packages/config` validate inputs. W/data/assets.ts reads the shipped manifest and typed columns. | Processed data are present. Raw source files are outside this checkout. A successful run on shipped data does not certify a fresh source rebuild. |
| 1 · Game and books | S/core/{time,tick,rng,money}.ts, S/game/{state,loop,advance}.ts and S/accounting use a monthly calendar, named random streams, integer cents for player postings, double-entry close and statement selectors. | The player has one ledger. AI bank balances use floating-point dollars and different tolerances. Keep conversions explicit at every interface. |
| 2 · Economy and planning | S/macro, S/regional, S/game/month/economy.ts and S/game/loop.ts produce regimes, rates, shocks, outlook, scenario paths and decision previews. | Expectation projections keep local survey information, omit the live competitor and county simulation, and suppress discrete incidents. They express conditional outcomes. |
| 3 · Competition | S/markets, S/industry, S/kernels, S/game/franchise.ts and W/screens/Markets.tsx and W/screens/MarketsMap.tsx clear market demand using competitor books, local presence, credit unions and other channels. Player branches and loan production offices are supported. | Competitor strategies are lighter than player strategies. Organic network changes, hiring plans, entry and voluntary consolidation need explicit future ownership. |
| 4 · Lending | S/bank/{loan-book,material,sales,workouts}.ts, S/credit and S/game/{credit,programs}.ts handle applications, tiers, cohorts, expected losses, commitments, delinquencies, material loans, workouts, participations and sales. | Individual cohort balloon/fixed periods and product comparisons need refinement. A lending program or loan sale is only part of the corresponding Phase 9 business. |
| 5 · Deposits and treasury | S/bank/{deposit-book,deposit-behavior,fees,wholesale,borrowing,funding,pledging,securities-book,rate-risk,hedges}.ts and S/game/month/{runs,treasury}.ts implement segmentation, deposit insurance exposure, funding waterfalls, securities marks, duration, income and equity sensitivity, hedges and runs. | Rate sensitivity, volume, collateral availability and unrealized losses interact. Preserve these ties when sub debt, ratings and new assets arrive. |
| 6 · Regulation | S/bank/{capital,camels,assessment}.ts, S/game/{supervision,enforcement,applications,cra,thresholds,plan}.ts and S/industry/resolution.ts cover ratios, exams, findings, de novo restrictions, applications, insurance assessments, failure and resolution. | AI failed-bank resolution exists. Holding-company requirements, large-bank extensions, player auctions and bridge-bank cases remain. |
| 7 · Franchise and operations | S/game/{customers,satisfaction,marketing,staffing,operations,premises,network,technology,incidents}.ts and S/industry/{costs,marketing}.ts implement relationships, fees, acquisitions, brand, labor, outsourcing, facilities, branch contribution and operational risk. | Branch contribution uses transfer pricing before corporate overhead. Label its scope when comparing it with fully allocated business results. |
| Control and experience | S/game/decisions, S/agents, S/game/month/decide.ts, W/components/{DecisionPage,ChangeList}.tsx and W/screens/Delegation.tsx support Manual, Policy and Delegated settings, reasoned changes, selected product takeover and auto-advance stops. | The after-the-fact change list and local drafts do not yet deliver the proposed multi-area review, standing orders, advisors and scorecard. |
| Delivery and persistence | W/router.tsx, W/sections.ts, W/state, W/engine, W/workers and UI separate React screens and shared tables from the simulation through worker APIs. S/save and W/persist/db.ts handle compressed saves, three rolling autosaves, named games and files. | Current pre-beta policy rejects incompatible saves. Game identity, durable revisions and baseline data compatibility need explicit tests before longer careers. |

## Remaining roadmap and suggested sequencing

Use [the roadmap](23_roadmap.md) for phase order and check [owner decisions](OWNER_DECISIONS.md) and
[status](STATUS.md) for exceptions. Phases 0–7 have implementations and acceptance records. That does not imply
every aspiration in their individual design chapters is finished. No completion percentage is justified by the
phase count.

| Phase and priority | Remaining delivery and affected systems | Acceptance and reason |
|---|---|---|
| **8 · Next, after C1–C2 and reporting baselines** | Start with bank holding company formation, financial holding company election, ownership, consolidation and parent-only statements. Follow with dividends, issuance, buybacks, preferred and subordinated debt, capital rules, ratings, listings, registration costs, valuation, stock, analysts, indices and board approvals. Extend S/accounting, S/bank/{capital,tax}, S/game/decisions/corporate.ts, S/industry/capital.ts, S/game/month, W/engine and W/sections.ts. | Establish entity and cash constraints before stock rewards. Demonstrate a safe capital raise, a dilutive one, a prohibited distribution and a board refusal. Apply ratings to funding/run risk and give AI banks a credible recapitalization path. |
| **9A · First businesses** | Mortgage banking, servicing rights, SBA sales, treasury services, agent and own cards, trust, wealth, brokerage, insurance agency and equipment leasing. Extend S/game/{programs,sales,customers,operations}, S/bank/{fees,sales,hedges}, C/products, W/screens and spec 12. | First prove a full mortgage origination, sale, retained servicing and exit. Each business needs launch and exit, eligibility, staff, risk, funding, costs, revenue, capital, customer effects, KPIs and all appropriate control modes. Tie line profit to consolidated profit. |
| **9B · Specialized businesses** | Broker-dealer, warehouse and asset-based lending, nonbank financial lending, sponsored banking, merchant acquiring, securitization, customer derivatives, syndications, advisory, insurance underwriting, community development/tax credits, title and processing. Extend the Phase 9A business framework, S/game/compliance.ts, S/game/incidents.ts and S/bank/{capital,tax}.ts. | Require licenses and entity restrictions, correlated losses and partner failure, servicing obligations and exit costs. Test break-even and downside paths before adding each group. |
| **10 · Transactions** | Voluntary deals, hidden diligence risks, valuation and pro formas, antitrust review, purchase accounting, branch purchases/sales, integration, divestitures, AI matching, player sale and failed-bank invitations. Extend S/industry/resolution.ts, S/game/month/failures.ts, S/game/network.ts, S/markets, S/accounting and specs 16–17. | Prove cash, equity, loan marks, allowance, goodwill, intangibles and deferred tax tie at close. Test deposit conservation, least-cost auctions, bridge-bank cases, rejected deals and integration attrition. |
| **11 · Reports, decisions and career** | Events, disasters, rumors, partner/vendor shocks, inbox, log, quarterly and annual reports, net income and EPS drivers, forecast versus actual, profitability allocation, history, retirement, removal, sale, legacy and practice mode. Extend S/game/{advance,views,incidents}, W/screens/{Home,Forecast,Delegation}.tsx, W/components/ChangeList.tsx and specs 18, 20, 21, 26. | Every material event should lead to an explanation and an action or deliberate dismissal. Demonstrate all end states. Start capturing small historical facts in earlier phases so later reports can explain past decisions. |
| **12 · Release gates** | Cross-layer calibration, strategies, performance, WCAG AA, visual regression, migration tests and release candidate. Use `denovo/tools/verify.ts`, B, C/game.json, `denovo/apps/web/e2e` and specs 19, 22, 26. | Require the roadmap's 1,000 simulated years without known invariant failures, strategy diversity, acceptance budgets, accessibility audit, and reliable recovery of supported saves. Track results by revision, data version and seed. |
| **13 · Later mobile work** | Responsive navigation, touch controls, map detail and mid-range device budgets. Extend UI/{table,charts,tokens}, W/screens/Shell.module.css, W/components/CountyMap.tsx and W/screens/MarketsMap.tsx. | Preserve desktop information density and test complete touch journeys, including editing, importing and confirming a month. Touch density alone does not certify mobile support. |

## Medium-priority improvements

| ID | Evidence and affected files | Recommended change and test |
|---|---|---|
| M1 · Save compatibility | S/save/{save,codec}.ts, S/{industry,regional,markets}/state.ts, W/data/assets.ts, `denovo/packages/data-schema`. Version 55 validates product and account IDs, series, layouts and book ties. The header lacks an explicit gameplay configuration and data-release identity. Shape alone cannot establish that an index still means the same bank or county. | Record a stable identifier for gameplay-relevant data, ordered external IDs and rule versions. Test reordered equal-size fixtures, compatible wording changes and an actual prior save. Keep the agreed pre-beta refusal policy, display compatibility before loading and provide export. Begin migrations when the beta contract starts. |
| M2 · Save-list responsiveness | W/persist/db.ts (`listSaves`, `writeSave`), W/state/use-saves.ts, W/screens/Saves.tsx. Listing all saves materializes complete records before discarding bytes. Autosave rotation also reads large records. | Profile opening and rotating 3, 10 and 30 full games. Fetch metadata separately or page it, preserving atomic writes and the existing database through a tested upgrade. At roughly 25 MB each, ten saves can involve roughly 250 MB of payload to show a short list. This is an estimate, not a measured heap peak. |
| M3 · End-to-end latency and recovery | B/run.ts, W/engine/{host,client,forecast-client}.ts, W/state/use-impact.ts, W/screens/Forecast.tsx. The headless preview budget excludes the 200 ms edit delay, initial worker handoff, rendering and real save contention. Forecast calls have no equivalent worker-level error notification to the main engine. | Measure cold and warm input-to-result and Continue-to-interactive times at median and p95. Include map entry, many saves, and a 50-path forecast. Discard obsolete results by revision, show a retry on worker failure and test simultaneous edits, failure and reload. Profile before changing the worker architecture. |
| M4 · History and simulation scale | S/accounting/ledger.ts (`closePeriod`, `trimJournal`), S/game/month/bank.ts, C/player/defaults.json, S/game/loop.ts. Journal and summaries have 24-month limits. Period snapshots remain in the ledger and are copied into projections. | Measure memory, save size and forecast copy time at 10, 30 and 50 years and with several entities. Keep the reporting archive distinct from the history each calculation needs. Verify that any optimization preserves statements, lookback periods, hashes and replay. |
| M5 · Reduce duplicated rules | S/game/views.ts, S/markets/clearing.ts, S/bank/loan-book.ts, S/game/decisions/index.ts, W/engine/host.ts. The first three of those five files exceed 1,000 lines. The more significant problem is competing definitions of the same financial figures. | Start with pure shared period selectors and explicit cents, dollars, decimal rates and basis points. Keep registration order and named random streams stable. Use characterization tests and intentional golden changes for behavior changes. Split by responsibility while adding features. |
| M6 · Explain the source of forecast changes | S/game/views.ts (`impactBetween`), W/components/DecisionPage.tsx, W/screens/Forecast.tsx. The catch-all after interest and provision includes fees and realized gains as well as expenses and tax. The UI assigns it to “expenses and taxes.” | Show a reconciled earnings bridge, including other revenue, operating costs and tax. For a fee-only change the guidance should not blame costs. Test a fee increase, securities sale, deferred-tax release and offsetting drivers. Mark projections with the limits of frozen competition and excluded tail events. |
| M7 · Make verification repeatable | `.github/workflows/denovo-checks.yml`, `denovo/tools/verify.ts`, B/run.ts, STATUS.md, OWNER_DECISIONS.md. The normal workflow runs lint, type checks, tests, build and a fixture browser suite. The larger calibration chain is separate. The CLI prints a hash. Its month budget uses elapsed time divided by months, while the forecast and preview use repeated medians. | Add a scheduled or release run on committed inputs with a pinned seed, hash comparison, per-layer results and a portable correctness gate. Keep timing acceptance on comparable hardware. Label the timing statistics accurately and record reported misses alongside passes. The accompanying STATUS.md update corrects the pending merges. Keep rule exceptions and data provenance current. |

## Turn flow, test coverage and missing checks

**What happens when the player presses Continue.** W/screens/Shell.tsx checks the draft and invokes
W/state/game.ts. The worker host operates on the live game. S/core/tick.ts supplies the phase order, and
S/game/month/index.ts orders the registered handlers within each phase. Decisions lock before the macro update.
Market sizing and clearing precede origination and runoff. Credit, accruals, expenses and funding feed tax,
closing, capital and risk. Resolution and reporting complete the month. Invariant checks are enabled in
development and configured tests. The host returns a revision and recap, screens request their views, then the
browser queues an autosave. The separate forecast worker operates on a reduced snapshot. Preserve this
separation and the deterministic order.

**Strengths.** The checkout contains 131 Vitest test files spanning 64 simulation, 29 configuration, 25 data
pipeline, six UI, four web and three data-schema files. Examples include ledger posting and close, capital hand
examples, loan kernels, deterministic saves, forecast isolation, policy transitions, macro calibration over 30
seeds × 40 years and randomized stop-condition checks. Browser tests cover founding, keyboard travel, controls,
saves and selected recovery paths. Counts describe breadth. No line or branch coverage percentage was measured.

**Existing strengths worth preserving.** S/accounting/invariants.ts checks balanced postings, zeroed income
accounts, balance sheet equality and roll-forwards of retained earnings and accumulated other comprehensive
income. S/bank/bank.ts reconciles subledgers. These checks defend bookkeeping integrity. A plausible balanced
set of entries can still reflect the wrong economic assumptions or feed a mislabeled report.

**Next test investments, in order**

1. **Reproduce C1 and C2 before implementation.** Browser persistence and host-level outcome tests prevent a
   green ledger suite from hiding lost decisions or incorrect advice. Include editor drafts, delayed writes,
   worker failure and a failed final forecast month.
2. **Financial reconciliation.** In
   `denovo/packages/sim/test/{ledger,finance,credit-game,capital,securities,hedges}.test.ts` and
   `denovo/apps/web/test/host.test.ts`, tie displayed values to the exact same periods. Roll allowance from
   opening through provision, gross losses, recoveries and any transfers. Trace security gains through OCI
   release, taxes and capital. Include threshold crossings in December and the first month of the next quarter.
3. **Cross-system stress.** Extend
   `denovo/packages/sim/test/{runs,funding,supervision,resolution,automation}.test.ts` with paired cases
   covering pledged collateral, deposit flight, loss-making sales, restricted raising of funds, regulator
   intervention and recoverable versus terminal outcomes. Compare uninterrupted and save/reload continuations at
   the shock and across year-end.
4. **Economic balance.** Use B/{operations,failures,deposit-backtest,run}.ts and the strategy targets in 22
   §§4–5. Compare conservative consumer, aggressive commercial, fee-driven and branch-heavy styles using the
   same economies. Track profit timing, year-5 ROA, failures, capital, concentration and risk-adjusted returns.
   Add mortgage and acquisition strategies as they become playable. Compare Chair, Balanced and a scripted
   Hands-on expert as specified in 26 §11. Separate skill advantage from extra risk.
5. **Future gates.** Introduce group eliminations, regulatory schedules, tax walks, transfer pricing that nets
   across Treasury and lines, and acquisition accounting tests with their features. Test recommendation
   acceptance and rejection, reversible changes, every end state and save migration on the versions actually
   supported.

## Final polish and educational value

The compact rail, persistent month and financial indicators, themed tables, named management styles and
contextual guidance give the game a coherent desktop identity. At 1280 × 800 the tested pages fit the viewport
horizontally. The sampled Lending pricing table needed another 15 pixels internally. A first-month dashboard
displayed 96.3% leverage, a total capital ratio over 1,000%, 177.4% efficiency and one-point sparklines. The
early bank has little lending and significant startup expenses. Those numbers need context more than decoration.

| Priority | System | Player benefit and proposal |
|---|---|---|
| First quarter | W/screens/{Home,Shell}.tsx, W/screens/new-game, W/screens/PlanStanding.tsx | Explain why opening capital makes ratios unusual. Replace one-point trends with “First month.” Show one pressing decision, the main reason earnings moved and the next commitment. Provide optional guided first-quarter tasks and an easy exit to normal play. |
| Learn by deciding | W/components/DecisionPage.tsx, W/screens/{Kpis,Forecast,CreditQuality}.tsx, C/ui | Each important number should reveal formula, units, period, peer range, what changed and which lever can alter it. Let the player compare a 25 bp rate rise with holding steady, then revisit the realized balance, interest cost and margin after three months. |
| Reduce routine work | W/components/ChangeList.tsx, W/screens/Delegation.tsx, S/game/{advance,decisions}, S/agents | Bring forward a small pre-Continue review and revert option for pending changes, with explicit treatment of one-time orders. Then add templates, standing orders, watchlists, notes, command palette, budget wizard and quarterly scorecards in Phase 11. Keep strategic approvals in the player's hands. |
| Navigation and copy | W/sections.ts, W/screens/{LoanPricing,Workouts,Industry}.tsx, W/screens/operations, UI/table | Prioritize key columns, freeze row names and give overflow an obvious cue. Check pricing, workouts, deposit policies, repricing gaps and closures at 1280 and 1440. Use “Full-time equivalents” for fractional staff and show a plain-language definition for mode badges. |
| Release QA | UI/{charts,table,theme}, W/screens/Shell.module.css, `denovo/apps/web/e2e/{visual.spec.ts,snapshots}`, `denovo/apps/web/playwright.config.ts` | Refresh the overdue Phase 5–7 Windows Edge baselines under the project's W12 process. Verify both themes, densities, keyboard focus, dialogs, non-color alerts, chart alternatives, high zoom, reduced motion and realistic long names. A passing Linux workflow skips the reference-image comparison. |

## Verification record

The read-only review used an archive of the requested branch in a temporary directory, Node 24.22.3 and the
frozen lockfile. The available pnpm was 11.25.0, while the repository pins 12.26.0. No dependency was added to
the project. The figures below describe the original review.

| Existing simulation check | Local result and interpretation |
|---|---|
| Agent backtest, county markets | Passed. 3,973 banks compared over July 2024–June 2026. Banks without both filings and acquirers were excluded. Passing totals do not imply accurate predictions for each individual institution. |
| Industry opening | Passed the first simulated quarter for 4,249 banks. All-bank NIM 3.26%, community NIM 3.74%, ROA 1.28%. Initial as-filed diagnostics flagged community NIM and adjusted ROA before the simulated quarter. |
| Severe recession | Passed. Peak annualized net charge-offs 3.16%. Worst year closed 101 banks, 2.38% of that year's starting population. Small loan classes below the test threshold are diagnostic. |
| Credit | Passed product and portfolio bands. Validate delinquency stocks and migration separately from charge-off flows. |
| Deposit beta | Passed. Middle-bank interest-bearing beta 0.39 versus 0.36 rising and 0.24 versus 0.20 falling. See H2 for player-level differences. |
| Forced runs | Passed. The long-duration, uninsured example lost $123.9M and closed for liquidity in May 2032. The ordinary bank survived the same rate shock. |
| Failures | Passed across three ten-year seeds. 53 failures, 2.2 per quiet year. Five annual ROA readings exceeded 1.5%. |
| Operations | Passed. Default efficiency and operating costs were inside peer quartiles in 7/7 measured years, the growth case in 5/7 with its median inside. Median-cost leased branch break-even was $44.8M–$48.7M. |

**Local validation.** Lint, type checks, 1,660 tests in 131 files and the eight checks above passed. The
ten-year DE-NOVO Balanced run with invariants ended at $383.5M assets, $206.5M loans, $345.1M deposits, $37.3M
equity and 9.9% leverage. The quarter ending in month 36 earned about $70,000. Two runs matched the prior hash
`f45c599913f8170e`.

**Isolated performance.** The review ran B/run.ts with a temporary save file and the strict budgets.
The options were `--months 120 --industry --budgets --profit --strict --save <temporary-file>`.
All four measures passed. Average month 241 ms / 1,500 ms. Median of 15 runs for the 24-month
forecast 105 ms / 150 ms and preview 104 ms / 300 ms. Save 24.9 MB / 40 MB. One save took 1.63 seconds to write
and 0.98 seconds to reopen. Independent validation measured one forecast at 159 ms against the same 150 ms
budget. See [the timing caveat](28_assessment_validation.md#performance). These are local engine timings.
Browser persistence warrants its own target.

**Browser scope.** Targeted headless Chromium checks used the project’s invented market fixture, Ledger theme
and a 1280 × 800 desktop. I founded a bank, advanced, visited Home, Lending, Operations, Plan, Delegation and
Settings, changed deposit pricing, exported, imported and reopened the original game. The Plan screenshot
captured its loading state. Forecast conclusions above come from the engine probes.

**Limits.** I did not rebuild the project, regenerate raw assets or visual baselines, run the production-build
Playwright suite, audit live deployment, validate current regulations externally, or complete Phase 12's
multi-strategy, migration, accessibility and 1,000-year release checks. The assessment samples critical paths.
It is not certification of every product or financial rule.
