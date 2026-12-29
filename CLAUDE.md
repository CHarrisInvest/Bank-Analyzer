# CLAUDE.md — Working agreement for building De Novo

This file is the standing instruction set for any Claude Code session working on this repo.
Read it fully before writing code. The full design lives in `docs/spec/` (start with `README.md`).

## 1. What you are building

A browser-based, turn-based (one turn = one month) U.S. banking simulation. The player starts a
de novo bank on July 1, 2026 and manages it inside a simulated economy where all ~4,249 real
FDIC-insured institutions (renamed) operate as AI agents, credit unions act as lightweight
competitors, and the macro economy evolves stochastically from real June 2026 starting values.

Quality bar: shippable, developer-grade product. No placeholder UI, no lorem ipsum, no "TODO"
screens left reachable in a build, no visual tells of generated UI (see `19_ui_ux_spec.md` §1.7 and §10).

## 2. Ground rules

1. **Do not fetch data from the internet.** All raw inputs are supplied by the user in
   `data/raw/` (see `REQUIRED_DATA_FILES.md`). If a required file is missing, stop that task and
   report exactly which file is missing; never substitute invented data silently.
2. **Do not reuse** the old `/game` prototype or the old deposit-map code. Build fresh.
3. **Real institution names never ship.** Real names may be read at build time only to join the
   fake-name crosswalk. Shipped assets carry internal IDs and fake names only.
4. **Determinism is mandatory.** The engine uses only the seeded RNG streams in
   `packages/sim/src/core/rng.ts`. No `Math.random`, no `Date.now`, no iteration over unordered
   containers in simulation code. Same seed + same decisions = bit-identical results.
5. **Config, not constants.** Every tunable number lives in `packages/config` JSON with a zod
   schema. Engine code reads config; it does not embed magic numbers (physical constants such as
   12 months/year are fine).
6. **Invariants run every tick in dev and test builds** (see §5). A failed invariant throws.
7. **Spec is the source of truth.** If you must deviate, add an entry to
   `docs/spec/24_design_decisions_and_realism_notes.md` under "Implementation deviations" with
   the reason, in the same commit.
8. **Rules are frozen as of July 1, 2026.** Do not add random or pending regulatory changes
   (`10_capital_and_regulation.md` §15).
9. **Ask the user** (stop and report) before: changing the turn length, changing what is a hard
   regulatory gate vs a soft recommendation, removing a mechanic from the spec, or adding any
   network dependency at runtime.

## 3. Stack (see `01_architecture.md` for detail)

- pnpm workspaces monorepo, TypeScript strict everywhere, Node 20+ for tooling.
- `packages/sim`: pure TypeScript engine, no DOM, runs in a Web Worker (Comlink).
- `apps/web`: React 18 + Vite, TanStack Router, TanStack Table + Virtual, Radix UI primitives
  (unstyled) with our own styling via CSS Modules + CSS custom-property tokens, visx for charts,
  uPlot for dense time series, deck.gl (OrthographicView) for the county map.
- Persistence: IndexedDB via Dexie, saves compressed with fflate.
- Validation: zod. Tests: Vitest (+ fast-check for property tests), Playwright for e2e and
  visual regression.

## 4. Conventions

- Money: player-entity ledger amounts are **integer cents** stored in `number` (safe to
  ±$90 trillion). AI-bank state arrays are `Float64Array` in **dollars**. Display formatting is
  only in the UI layer.
- Rates: decimal annual rates in engine (`0.0525`), basis points only for display and config
  fields explicitly suffixed `_bps`.
- Time: `MonthIndex` 0 = July 2026. Helpers for quarter/year/fiscal labels in `core/time.ts`.
- IDs: branded numeric types (`InstId`, `HcId`, `CuId`, `CountyIdx`, `MsaIdx`, `StateIdx`,
  `BranchId`, `ProductId`, `BusinessId`). Never use real CERT/RSSD in shipped data.
- Arrays of AI-bank data use structure-of-arrays layout indexed by `InstId`.
- File naming: kebab-case for files, PascalCase for React components, camelCase for functions.
- Every engine module exports a pure `step(state, ctx)` for its tick phase and a `selectors.ts`
  for read models consumed by the UI.

## 5. Invariants (assert every tick, every entity)

1. Balance sheet ties: assets = liabilities + equity (player: exact in cents; AI: |diff| < $1).
2. Income statement rolls into equity: ΔRetained earnings = NI − dividends declared ± other
   direct equity entries; ΔAOCI = OCI.
3. Loan cohort balances sum to loan balances by product; ACL sums by product.
4. Market shares in every market × product sum to 1 (±1e-9) including non-bank and CU shares.
5. Deposit TAM conservation: Σ bank + CU + other deposits by county = county TAM.
6. No negative balances where impossible (cash can go negative only transiently inside the
   funding waterfall and must be ≥ 0 at phase end).
7. Regulatory ratios recomputed from raw components reconcile with stored ratios.
8. Consolidation: HC consolidated = Σ subsidiaries − eliminations (intercompany nets to zero).
9. Determinism: replay test of 24 months from a fixed seed matches a golden hash.

## 6. Definition of done (per feature, by the end of its phase)

A feature is done when its phase is. An engine stage carries the first bullet, the read-model
selectors and the feature's lines in `pnpm sim:run`; the screens, guidance, control modes on
screen and browser tests are built in the phase's screens stage (§8.11).

- Engine logic + config + zod schema + unit tests (and property tests where formulas apply).
- Read-model selectors + UI screen built to `19_ui_ux_spec.md`, keyboard accessible.
- Guidance text: every player control has a plain-language explanation, what it affects, and a
  projected impact from the forecast engine (see `19_ui_ux_spec.md` §6).
- Control modes: every recurring decision the feature adds works in Manual, Policy, and
  Delegated modes, appears in the delegation digest and month change list, and supports bulk
  edit where it is a table (`26_automation_and_delegation.md`).
- Event/log entries wired where the feature produces notable outcomes.
- Save/load round-trip includes the new state (no migration before the beta: §8.6).
- Performance budget respected (`01_architecture.md` §8).

## 7. Build order

Follow `docs/spec/23_roadmap.md`. Phase 0 (data pipeline) and Phase 1 (engine core + one bank)
must be solid before any polish. Keep each phase playable end to end.

## 8. How the work is run

Start every session by reading `docs/spec/STATUS.md`: where the build stands, what is next,
what waits on the owner, and what a cloud session left unchecked. The owner's decisions so far
are in `docs/spec/OWNER_DECISIONS.md`.

1. **One branch.** All De Novo work is committed to the long-lived `de-novo` branch. No branch
   for each stage or turn (the owner, 2026-12-05). Never commit to `main`: it deploys the live
   BankSift site. The game lives in `denovo/` and its spec in `docs/spec/`; leave the site at
   the repo root alone. The owner merges `de-novo` into `main` to deploy the game (2026-12-13):
   the site's deploy (`.github/workflows/deploy.yml`) builds it and serves it at
   `/game/de-novo/`, linked from nowhere on the site and kept out of search engines' indexes
   (`noindex` in `apps/web/index.html`, held by `apps/web/test/page.test.ts`) until it is
   launched. BankCEO, the site's simple game at `/game`, stays as it is.
2. **A stage at a time, on the owner's word.** A phase begins with a plan entry in the design
   log (scope, order of work, decisions for the owner) and proceeds once the owner has
   answered. Each stage begins when the owner says so. End a stage with a short report of what
   was built, what was measured, and the decisions it made (§8.8).
3. **Checking a stage** (the owner asked on 2026-12-06 for stages to move faster without
   dropping checks). While iterating, run only the tests a change touches
   (`pnpm exec vitest run <files>`) and typecheck one package. At the end run the whole chain
   once, `pnpm verify` from `denovo/`, then commit and push once. Never skip a check, an
   invariant or a test to save time.
   Maintenance A (P75.MA) keeps the commands and separates lint, typecheck and Vitest in
   the summary. Read `denovo/.verify/summary.json` and the step logs, compare the ten-year
   hash and report timings with the machine and data version. See `denovo/README.md`.
   **Figures are set once** (the owner, 2026-12-07). A judgment figure is written at a
   reasonable first value, marked as one, and left: it is tuned at the phase's acceptance
   stage or in Phase 12, not in the stage that adds it. The exceptions are a figure that
   breaks an invariant, fails a check or sinks the bank a new game opens with. So a stage has
   one chain run and one re-pin. On the supplied data a stage plays at most six games: what a
   bank opens with, to set beside the commit before, and up to five that show what the stage
   adds.
   **Speed is tracked at every stage and held at each phase's acceptance** (the owner,
   2026-12-12). At a stage the chain holds a month, a forecast and a preview to one and a half
   times their budgets in `game.json` (`stageAllowance`), and a stage that adds work to a month
   or a forecast times the forecast against the commit before, alone and turn about (three runs
   each of `pnpm sim:run --months 120 --budgets --strict` on one machine, §9.2): 20% slower or
   more fails the stage, and the engine is made faster in it. At a phase's acceptance
   `pnpm verify --acceptance` holds each timed figure to its budget itself, over fifteen runs.
   The save is held to its budget at every stage. A budget passed is met by a faster engine:
   never by a looser budget, nor by leaving out of a forecast what the simulation needs. No
   unit test holds a figure near its budget. The checks of the simulation's integrity
   (invariants, determinism, the pinned games, the calibrations, the browser tests) are hard
   gates at every stage, as before.
4. **A stage passes when the checks on GitHub pass for its commit**, not when the local run
   does (they run on Linux; a result that differs between machines has failed before). After
   the push, read the "De Novo checks" run for the commit: `gh run list --commit <sha>` where
   `gh` is signed in, otherwise
   `https://api.github.com/repos/CHarrisInvest/Bank-Analyzer/actions/runs?head_sha=<40-character sha>`,
   which needs no sign-in. Confirm the consolidated `check` passed. It requires the build,
   both unit shards and both browser shards, and compares actual passes with discovery.
5. **Every stage's commit carries** its entry in
   `docs/spec/24_design_decisions_and_realism_notes.md` §7 and an updated
   `docs/spec/STATUS.md`. Update `denovo/README.md` when a command changes.
   **Records are short** (the owner, 2026-12-07). A stage's entry is about 80 lines at most:
   what was built, in a line or two each; deviations and what was left out, with the reason
   and where it lands; the decisions taken (§8.8); what was measured, in one table. It names
   the config file that holds the judgment figures and does not list them, has no list of
   files (the commit has it), and does not retell the spec. `STATUS.md` says where the build
   stands, what is next and what is owed, and points to the log for the rest. A pull request's
   description is a few lines.
6. **Pinned results.** `packages/sim/test/save.test.ts` and `economy-game.test.ts` pin a
   game's hash. Re-pin (`pnpm exec vitest run <file> -u`) only for a deliberate change, with a
   dated comment saying why.
   **No save migrations before the beta** (the owner, 2026-12-07: no player has a saved
   game). A change to saved state raises `SAVE_VERSION` and nothing else: a save of an older
   version is refused with a message that it was made by an earlier build. No migration is
   written and no test opens an older version. The cleanup stage (2026-12-07) removed the
   migrations there were, and their tests. Migrations return with the beta.
7. **Found the hard way.**
   - Simulation code uses `core/dmath.ts` for exp, log and powers: `Math.pow`, `**` and
     `Math.exp/log` differ in the last bit between machines, and lint forbids them in
     `packages/sim/src`.
   - The data build stops if a shipped file contains a real institution's name. A new id or
     label that happens to be some credit union's whole name ("energy", "area") trips it;
     excuse it in `tools/data-pipeline/config/shipping.json`.
   - Browser tests run on two invented data sets (`apps/web/test/fixture-data.ts`; with
     `prepare(page, { markets: true })`, three counties and four banks). A game with no county
     markets has borrowers only for the stand-in's products (`ci_term`, `auto_direct`,
     `res_1st_fixed30`).
     For screens that need only the default Balanced bank, `existingBank` in `e2e/opening.ts`
     can restore a fresh copy. Keep founding, custom setup, saves and recovery on their full flows.
   - Screenshots are compared with a small tolerance: after a change to a screen, delete the
     affected files in `apps/web/e2e/snapshots/` before `pnpm --filter @denovo/web e2e:update`,
     and look at the new images.
   - `tsx` scripts cannot use top-level `await`.
   - A setting changed before the first month is played is never in a month's change list
     (there are no earlier decisions to compare with): a test of the change list plays a
     month first.
   - `engine.forecast` takes no patch. To see what a change would do, submit it to a copy
     (`engine.load(engine.save(game))`) and forecast that.
   - The ledger has no "current" period: post to `openPeriod(ledger)`. A closed period's
     `activity` holds income and expense accounts only; read a balance-sheet account from
     `closing`.
   - Vitest shows nothing a passing test prints: write what a probe measures to a file.
   - A bank opens in the Balanced style, which hands credit administration, the loans kept
     one by one and the allowance to department heads and runs loan pricing and mortgage
     sales by policy. A test, or a `pnpm sim:run`, that sets one of their controls by hand
     must first take the area by hand (`modes: { creditAdministration: 'manual' }`), or the
     setting is kept and not used. `--program`, `--dispose` and `--sell` do so themselves.
   - The `hidden` attribute does not hide an element whose class sets `display`: render it
     conditionally.
   - A setting is declared in one place: its area's file in
     `packages/sim/src/game/decisions/` (its type, its default, its check, how the month's
     decision is made from it, its line in the change list, what taking the area back
     restores; `types.ts` says what each part is for). A new setting is saved after the ones
     there are and raises `SAVE_VERSION`; the two lists in `decisions/index.ts` freeze the
     order of version 25 and are not added to. A new file of settings joins `SETS` there, in
     the place its lines should have in the change list.
   - A step of the month is added in its area's file in `packages/sim/src/game/month/`; the
     order of the areas within a phase is in `month/index.ts` and is part of a game's result.
     A value the steps share for the month goes in `MonthWork` (`month/parts.ts`), never in
     the state.
   - A new config file is added to `bankConfig` in `packages/config/src/bank.ts`, with its
     line in `BankConfig`. Tests, the tools and the app all build from `bankConfig`: a test
     that needs another figure spreads it (`{ ...bankConfig, game: { ... } }`).
   - A decision screen is written against `apps/web/src/state/use-decision.ts` (the draft,
     who decides, the projection, applying and discarding) with `PolicyPanel`, `SetAll` and
     `NumberField` from `components/`.
   - A new decision area is added in `packages/config/src/player.ts` (the list and the modes
     schema), every style of `player/defaults.json`, `AREA_NAMES` and the Delegation screen's
     pages. It raises `SAVE_VERSION` (§8.6).
   - A deposit product names the kinds of depositor it is for (`customers/segments.json`), and
     a segment's money comes only to the products for it: a bank that offers a segment nothing
     of a kind of account gets none of that money. `applyDepositFlows` takes flows by product,
     or by product and segment. A patch is refused whole if one line of it is: a test that sets
     a rate on every deposit product must leave out those the bank does not offer.
   - A game in no county market must come out the same to the cent when a stage changes only
     how the markets' depositors behave: play the pinned game of `save.test.ts` at the commit
     before and after and compare every month's summary and the ledger. With no pricing device
     set and no money come for the rate, the deposit book's new arithmetic adds exact zeros.
   - The filings' beta on a kind of deposit is of the rate paid, lags and all. A change to how
     fast the other banks' rates follow the policy rate is checked against two replays, both in
     the chain: the beta backtest (`--layer deposits`, 2022 to 2025) and the backtest of Phase
     3 (`--layer agents`, 2024 to 2026).
   - No bank's name is written in config, made up or not: the data build's check for real
     names reads the shipped data only, so a name in config is never checked. A bank is named
     from the shipped data, or by a label and a number ("Nearby bank 4").
   - A deposit product raised in Treasury (`offered.through: 'funding'`) is named in
     `funding/wholesale-deposits.json`. Its rate and whether it is on offer are set in
     `decisions/deposits.ts` (`fundingProducts`), never by a patch of `depositRates` or
     `depositOffered`, and its month is planned by `bank/wholesale.ts` (`planWholesale`), a step
     of the treasury area that runs once both deposit planners have.
   - No pledge is kept in the state: `bank/pledging.ts` reckons what must stay pledged from the
     deposits that are secured. Whatever sells securities, or counts them as cash to be had,
     asks `collateralPosition(...).freeToSell`.
   - A bond bought at par is worth a little more or less a month on, as the curve slopes (it is
     valued with a month less to run): a test of collateral reads the market value, not par.
   - A list of plain numbers in one of the bank's books is taken by the save's layout check for
     a list that describes the layout, and must then match a new bank's: a month's figures go
     in typed arrays.
   - An option of `pnpm sim:run` that takes a number below zero needs an equals sign
     (`--bid=-0.005`).
   - What the bank borrows is in `bank.borrowings` (`bank/borrowing.ts`), but for federal funds
     bought, which stay in `bank.borrowed`; `borrowedMoney(bank)` is all of it. What is owed
     overnight is set afresh by the month's funding step (`bank/funding.ts`, `fundBank`), which
     works out what the bank would be short with all of it repaid and borrows down the
     waterfall: a new source is a step of `FUNDING_STEPS` (`config/src/liquidity.ts`) with its
     case in `fundBank` and in `fundingRoom`.
   - Collateral is reckoned from what is owed (`collateralPosition(catalog, bank, rates, owed)`),
     for every lender: whatever lends against securities or loans asks its `room`.
   - Securities held to maturity are collateral at the discount window, and brokered
     certificates are a step of the waterfall: a test that fails a bank for want of cash cuts
     the waterfall back first (`waterfall` in the patch; `LINES_ONLY` in `game.test.ts`).
   - A bank's lines, the Home Loan Bank's limit and the brokers' market are shares of its
     assets, which grow with what it borrows: a test that a source ran out reads them before
     the month. A test that runs `fundBank` without the deposit book's month clears
     `deposits.inflow`, which says what was sold through brokers in the month.
   - A product's ledger account is never one of the wholesale funding roles of
     `accounting/coa.json` (the catalog refuses it): customers' repurchase sweeps are 2215, the
     bank's own repurchase agreements 2217.
   - A class of security is named in five places: `products/securities.json`, a haircut at each
     of the three lenders (`funding/borrowing.json`), its two factors in `funding/liquidity.json`
     (the config tests refuse a class without them), and `treasury/investment.json` if the house's
     policy allows it. A pool is bought only at its full term; cell `k` of its ladder has `k + 1`
     payments left.
   - A trade names holdings by the months of the game they come due in (`dueFrom`, `dueTo`:
     `engine.securities()` gives each lot's `dueMonth`), not by months left, which change
     between the order and the month it is filled in.
   - What a holding is worth is kept between askings at the same rates (`securities-book.ts`,
     `cellValue`), and read only where the holding and every rate are what they were. Rates
     asked about once, such as a shock, are valued with `passing`: otherwise they empty what
     was kept. A forecast measures nothing for the investment policy's alert (`ctx.mode`).
   - A property test runs on a new seed every time: one that fails once in a few thousand runs
     fails the chain some day. Give the edges (a rate of nothing, two terms that cancel) a test
     of their own, and fix the arithmetic, not the tolerance.
   - How a loan is written (the months its payments are worked out over, a floor, the share at
     a floating rate, a prepayment penalty) is kept by cohort and travels by product × tier row
     from the plan through the pipeline to the closing (`LoanPlan`, `Pipeline`, `Closings`,
     `OriginationTerms`). Whatever joins loans to a month's closings, or blends two cohorts,
     carries the four (`joinAsProduct`; `blendInto`, `rollVintages` and `matureBalloons` in the
     kernels). An option of a term that changes the loan itself says so in `credit/funnel.json`
     and is read through `termEffects`.
   - Interest-rate risk is measured on positions (`bank/rate-positions.ts`): anything new that
     earns or pays interest (a hedge, a new kind of borrowing) is a position there, or the gap
     report, the simulation of income and economic value all miss it. Time counts in months from
     the month's end, and `monthsToQuarter` says when cohorts next move a quarter on.
   - `engine.rateRisk(state, { dynamic: true })` runs a forecast for every scenario: it is for a
     screen or a tool that asks, never for a step of the month. The month judges the board's
     limits on the balance sheet held as it is (`rateRiskStanding`), and only in the game itself.
   - A cohort's rate and floor are kept to seven digits: a test of what a move in rates does to
     a loan compares to the dollar, not to the cent.
   - In a forecast the banks of the bank's counties follow the policy rate by the betas of
     `customers/segments.json` (`followPolicyRate`). A change to how the other banks follow it
     in the game belongs there too, or forecasts and games part ways.
   - The other banks' rates offered are tied to the level of the policy rate (`depositAnchors`,
     from the rate each started at and `state.depositReference`): a cut leaves a lag that
     unwinds a share a month. A forecast starts with what they have left to unwind
     (`surveyLags`, set in `forecastState` into `guest.followLag`, which is empty in the game) and
     unwinds it in `followPolicyRate`. A change to the pace is checked against both backtests:
     the beta backtest's falling beta on interest-bearing deposits has the least room.
   - A hedge is a record of `bank.hedges` (`bank/hedges.ts`), and what it is worth comes from
     that file alone (`hedgeWorth`): the month's mark and the economic value of equity must be
     one figure. A new instrument is named in `HEDGE_INSTRUMENTS` (`config/src/hedges.ts`) with
     its terms in `treasury/hedges.json`, its accounting and what it is set against in
     `HEDGE_ACCOUNTING` and `HEDGE_ITEM`, its worth and settlement in `hedgeWorth` and
     `hedgeSettlement`, and its positions in `addHedges` (`bank/rate-positions.ts`).
   - A hedge's notional is no balance of the bank's: the rows `hedges.*` of `RATE_LINES` are
     left out of whatever adds the rows up to the balance sheet (`lineIsHedge`).
   - What there is to hedge is read from the books as the month opens (`MonthWork.hedgeable`):
     in the middle of a month the bank holds cash it is about to lend or invest.
   - Whatever is marked through other comprehensive income is taxed there (`bank/tax.ts`,
     `tax.onOci`): a new kind of mark joins that sum, or accumulated other comprehensive income
     is no longer after tax.
   - A stage that adds accounts moves every account's place in the ledger: a game is set beside
     the commit before by account code, not by position, and by the figures `pnpm sim:run`
     prints, never by its hash.
   - A test may take 20 seconds (`denovo/vitest.config.ts`): GitHub's machine is about half as
     fast as a cloud session's and its pace varies from run to run, and with the usual five
     seconds a test of many forecasts passed on a pull request and failed on the merge of the
     same code. How long a test takes checks nothing: the engine's speed is held to its budgets
     by the chain's ten-year game.
   - No unit test holds a forecast to its budget any longer (the owner, 2026-12-12, §8.3): the
     chain's ten-year game times it alone (`--budgets`), at a stage within its allowance and at
     acceptance strictly (`--strict`). GitHub's machine runs at half a cloud session's pace or
     less and measures no speed. Before a stage that adds work to every month of a forecast is
     pushed, time a forecast against the commit before, turn about (§9.2). What a forecast does
     not read it does not do (`ctx.mode`; `along` in `game/loop.ts` copies no past postings),
     and when a budget is passed the forecast is made faster: the budget is not changed to pass.
   - Two banks that differ by a hedge differ in cash too (a premium paid, collateral posted,
     months of settlements): a test that compares their income allows for it.
   - A bank's run score is kept in `state.runs.player` (`game/runs.ts`) and measured as the month
     is reported, after its summary is written, on capital as last reported at a quarter's end
     (`reported`). A run begins as the next month opens, on that score: a test that wants a run
     sets the score before the month; one that wants depositors to see thin capital sets
     `reported` in a month that ends no quarter.
   - A run is laid over the month's deposit plan last (`planRun`; `runSteps` follows treasury in
     `month/index.ts`): it takes nothing the plan has already moved, and a step that plans
     deposits after it would take what the run has.
   - No run begins in a forecast, nor in `engine.playAlong` unless it is passed `{ runs: true }`:
     the backtests and the severe recession replay or force an economy and must have none.
   - `createIndustryMonth(model)` without the funding parts has no runs and lets every bank
     borrow whatever it is short; the engine passes them. A tool that builds the month itself
     gets the banks as they were before runs.
   - Each bank's deposits in the county markets, times its scale, are its balance sheet's: the
     clearing sets the lines from the holdings every month. Whatever takes deposits from a bank
     takes them from its holders inside `clear`, after `before` is measured (`takeRuns`), or the
     lines never hear of it.
   - Where the bank stands with its lenders is `fundingStandingOf(catalog, state)`: it carries the
     run, the emergency facility and what the window lends in time. `collateralPosition` takes
     the facility as its last argument; a caller that leaves it out lends at market value.
   - The other banks' loans that are behind are held to what their book owes every month
     (`industry/credit.ts`): a book can shrink under them.
   - A rule of the treasury's reads `PolicySignals.funding` or `.rateRisk` (`game/policy.ts`),
     decides in `agents/funding-policy.ts` or `agents/rate-risk-policy.ts`, and what it orders is
     in the month's decisions beside the player's own (`ruledDepositOrders`, `ruledAdvance`,
     `ruledJoin`, `ruledHedgeOrders`) with its reason. The Balanced style runs funding and
     interest-rate risk by policy: a test, or a `pnpm sim:run`, that sets a hedge, a limit, the
     waterfall or what is raised in Treasury, and means only that to happen, takes the area by
     hand (`modes: { funding: 'manual', rateRisk: 'manual' }`).
   - While funding is not run by hand the bank lends no further than the board's limits on
     liquid assets and wholesale funding leave (`limitsBind`, `lendingWithinLimits`), and the
     securities rule buys nothing outside the investment policy (`mixWithinPolicy`): a test
     that wants a portfolio outside the policy widens `investmentLimits`, or orders the trade.
   - A policy prices deposits at a posture: a place in `franchise.surveyRange` (the survey's
     10th, 50th and 90th percentiles), not the survey's own figure, which counts banks by their
     balances. A bank in no county market has no range and prices off the market's rate. In a
     forecast the range moves with the policy rate (`followPolicyRate`) and, as a branch still
     to open opens, by `franchise.surveyAhead` (`surveysAhead`, set in `forecastState`).
   - A forecast reviews no interest-rate risk (`policySignals(..., reviews)`): it holds the
     hedges as they stand, since a review values the balance sheet fourteen times over (1.5 to
     2 ms). A test that a forecast is what the game then does on the same path takes
     interest-rate risk by hand. What a swap would do to the two measures is reckoned from
     `swapEffects`, in proportion to its notional, never by trying notionals.
   - A rule that asks every month reads the bank lightly: `liquidityMeasures(..., brief)` and
     `fundingMix`, with the collateral position reckoned once and passed on.
   - A bank opens selling forward every mortgage it makes for sale
     (`policies.mortgageSales.house.forwardShare`): a test of sales at the day's price sets
     `mortgageForwardShare: 0`.
   - A screen's read model says what is in force for the coming month; what the player has set
     and a department head sets aside is beside it under its own name (`DepositsView.ownTerms`
     beside `terms`; `fundingView` gives the house's waterfall when funding is delegated). A
     screen that edits a setting reads the player's own, or what it shows does not change when
     the change is applied.
   - What a draft would do that the twelve-month projection does not show (a hedge's effect on
     the board's limits, what a rule would order) is asked of the engine with
     `state/use-ask.ts` and set in the guidance panel through `DecisionPage`'s `preview`.
     `host.rateRule(patch)` reads the bank as a review would in any month.
   - A cell's `onFocus` inside a row's `onFocus` loses to the row's, which runs after it: stop
     the event in the cell where the cell has a guidance topic of its own.
   - The third column of `Figures` does not wrap, so a sentence there squeezes the labels to a
     few letters a line: a list with sentences takes `className={NOTED}` (`components/noted.ts`).
   - A browser test or the tour waits for a heading of the screen before a screenshot, not for
     a fixed time: a screen that asks the engine for three views is drawn later than one that
     asks for one. Where one panel's title contains another's, a region is named with
     `exact: true`.
   - Operating costs are built from staff, premises and vendors fitted to banks of like size, and a new bank no
     longer burns its cash: a test that needs one to borrow, sell what it holds, fail or unsettle
     its depositors builds its engine from `COSTLY` (`packages/sim/test/costly-config.ts`). The
     chain holds the default game to a profit in the quarter that ends in its 36th month
     (`game.json`, `profit`; `pnpm sim:run --profit`).
   - `pnpm verify` runs the unit tests beside the calibrations: a figure timed there measures the
     load as much as the engine. Time a forecast by itself, against the commit before, before
     taking it for a slower engine.
   - Screens import only types from `@denovo/sim`: the engine runs in a worker, and a value imported from it
     puts the engine in the main bundle too. A word or a small helper a screen needs goes in `labels.ts` or
     `regulation.ts`; a figure, in a read model.
   - A new tab is added in `sections.ts` and `router.tsx`; a new guidance topic in
     `ui/guidance.json` and the list of `policies.test.ts`; `walkSection` (`e2e/support.ts`)
     walks a section's tabs by keyboard and fails where a control has no name or no guidance.
   - The other banks' regulatory capital is reckoned from the state, never kept
     (`industry/capital.ts`): what each filed, moved by its retained earnings since. Lenders and
     the buffer read it through `industryMonth.runs.capital`; a month built without the funding
     parts holds no dividend. A test fixture's bank files its equity as its capital
     (`industry-fixture.ts`).
   - A risk-weighted item off the balance sheet (a commitment, a hedge's add-on) carries
     `offBalance`: whatever adds the items up to the balance sheet leaves it out.
   - Every bank is rated on one scale (`bank/camels.ts`). What examiners read of the player's bank
     is `playerExamFigures` (`game/supervision.ts`), of the other banks `figures` in
     `industry/supervision.ts`: a new thing they judge is a metric of `EXAM_METRICS` with its bands
     in `regulation/exams.json`, measured in both. The banks as filed must still give the problem
     banks of `22` §2: `pnpm sim:calibrate --layer industry` checks it in the chain.
   - The regulatory calendar runs early in the month and reads the books as the last month left
     them; an exam's fees are paid with the month's costs (`examCosts`, beside the bank's own lines).
   - Examiners' findings come of exams in the game alone (`game/findings.ts`): a forecast holds them
     and draws no penalty, so a test that a forecast is what the game then does gives the compliance
     programs no odds of a finding. A new kind of finding is named in `FINDING_KINDS`
     (`config/src/compliance.ts`), with its deadline in `regulation/compliance.json` and its
     condition in `conditionHolds`.
   - A compliance program is part people, part vendors: its staff share of what it calls for is
     people of risk and compliance, read into that function's work by `operationsStaff`
     (`game/operations.ts`), and `complianceCosts` buys the rest and what partners call for. A size
     threshold's yearly cost is split the same way (`staff` in `regulation/thresholds.json`).
   - A hedge is accounted for as one in its `designated` share; the rest is worth `outside` and its
     gains and losses are income. Whatever adds hedges to other comprehensive income, or to what is
     set against the hedged loans, reads `value - outside`; `hedgeTotals` gives the notional by item
     whole and, as `designated`, what is still a hedge.
   - An expense that is never deductible (a civil money penalty) reaches the month's tax as
     `nondeductible` (`TaxMonth`).
   - A generator made twice in a month for the same entity of a stream draws the same numbers: a new
     use of the regulation stream takes an entity of its own (the player's examiners 0, each other
     bank 1 + its number, the player's penalties `1 << 30` and the one after).
   - A new game is approved a business plan, its projection of 36 months (`game/plan.ts`), projected
     again as each setting changes before the first month (a patch then costs a projection), and its
     gates hold in the de novo period: a test that outgrows its plan by pricing, adds a kind of
     lending or a partner after opening, or sells wholesale funding in its first years meets them. A
     test of something else sets `state.plan = null` after `newGame`, saying so; the gates' own tests
     are in `enforcement.test.ts`.
   - What holds the bank's growth is set by the regulatory calendar each month (`MonthWork.hold`,
     `game/enforcement.ts`): anything new that raises money or lends with it spends `hold.borrowRoom`
     (and `hold.termRoom` for wholesale funding for a term), and new deposit money is held to
     `hold.room` (the clearing's `DepositVisitor.room`, `projectGuest`'s `room`, `holdInflow`), what
     it refuses going to the county's other holders so that the markets still tie.
   - A bank under a consent order is at best adequately capitalized (`CapitalInputs.directive`):
     brokered deposits close and its rates are capped, whatever its ratios.
   - A report lifts no enforcement action while a finding stands past due (`actOnReport`): a test
     that wants an action eased has its findings met first.
   - The other banks turn around under an action only where their month is built with the
     enforcement config (`IndustryFundingParts.enforcement`); their action is set as each exam's
     report calls for it (`createIndustrySupervision(..., enforcement)`).
   - The Community Reinvestment Act's record is kept in the game alone (`recordCraMonth`, at month
     end, from the month's closings and `sales.month`: what was made for sale counts, what partners
     sent lies outside the area); a test that wants a report plays to `cra.cycle.firstExamMonth` and
     its report months. Outreach and community development cost their level's share of the standard
     in full (since Phase 7 stage 5: the lines that held the standard hold nothing now).
   - The counties' incomes reach the engine as `MarketAssets.incomes` and `metros`: a host or tool
     that builds market assets passes them (`bin/income-assets.ts`), or every county stands at its
     area's median and every bank's spreads are the market's.
   - The other banks' CRA ratings start from a generator of `cra.otherBanks.recordSeed`, the same in
     every game (their ratings are public facts), not from the game's regulation stream.
   - A bank the FDIC closed keeps its slot in every per-bank array, its books empty
     (`IndustryState.closed`, `industry/resolution.ts`): whatever counts, rates, prices or lists the other
     banks skips `closed[b] >= 0`, and `capital.measure` reports it as filing nothing. Whatever reads a
     bank's holders, pools or loans in the county markets reads their owner now (`MarketState.owner`;
     a buyer holds the failed bank's) and its deposit scale from `MarketState.scale`, not the model's.
   - No bank closes in a replay of the banks' past unless `engine.playAlong` is passed `{ failures: true }`:
     the severe recession asks, the backtests do not. A forecast carries no other banks.
   - The other banks' month reuses its arrays: a value it sets for some banks and books (new lending,
     `volume`) is set for every bank and book every month, or last month's is lent again.
   - Each other bank keeps its capital by a plan of its own (`capitalPlan`, `planHolds` in
     `industry/capital.ts`): under its target, its leverage as filed, it pays out less and then grows
     more slowly. Only in a game (`decide`'s `slowing`): a test that wants a bank's dividends or growth
     as filed decides as a replay (`decide(state, rates, undefined, null, false)`). A buyer of a failed
     bank must stay well capitalized on every ratio with its premium out of its capital (`bidders`).
   - The credit model's outlook for a book is a ratio to what it expected at the start, and a book that
     starts expecting almost nothing (loans to governments and financial firms) can reach hundreds of
     times it in a mild recession: whatever reads the outlook holds it (`allowanceOutlookMost`).
   - Salaries and benefits are built from the bank's people (`game/staffing.ts`), and every other line but marketing from
     what it runs on (`game/operations.ts`, `costs/operations.json`): the lines of `costs/opex.json` hold nothing of their
     own. A test that builds a bank without a game and means it to pay a team, premises or vendors adds them (`AddedCosts`;
     `RUNS_ON` in `finance.test.ts`). Pay is scaled by the bank's size as the month opened (`state.staff.assets`),
     never read mid-month, where the month's other costs have moved it.
   - Space is priced by each county's price parity for housing (`MarketAssets.housing`): a host or tool that builds market
     assets passes it (`bin/income-assets.ts`), or every county stands at the nation's price. The head office's seats follow
     its people once the month's staff are set (`planHeadOffice`), and how crowded it was as the month opened raises its
     functions' work (`StaffAdded`).
   - Customers are counted at the month's end, once the bank's place in its counties is read back (`customerSteps` follows
     operations): what is sold to them is drawn the next month through the bank's pull (`GuestTerms.bring`, `LoanVisitor.bring`,
     `projectGuest`'s `loanBring`). Money or loans the bank's own customers bring go there, never into the flows outside the
     clearing, or the markets no longer tie. Their relationships multiply how fast a segment's money leaves and how hard a rate gap
     speeds it (`relationshipEffects`): a test of attrition against `markets/dynamics.json` alone allows for them.
   - What the bank's lenders can close bounds what closes (the pipeline), not what borrowers ask:
     `lendingCapacityOf(catalog, state)` reads the lenders on staff. A test that wants money, not lenders, to run
     short sets `staffing.lenders.closesPerMonth` high (`automation.test.ts`).
   - A bank's first month hires its opening team whole; after it, headcount follows what is needed with lags.
     A test of a staffing setting that means to see the lag sets it after the first month.
   - Satisfaction is measured at the month's end, once customers are counted (`customerSteps`), and read the next month
     (`MonthWork.satisfied`, `MonthWork.fees`, set as the markets are sized): a test that sets a score sees what it does a month
     on. A shock lands at once; what lands on the target fades.
   - The bank's counties keep their figures by the markets' segments: `guest.deposits[k * catalog.marketSegments + s]`, never
     the catalog's count of segments, which holds wholesale money besides.
   - Fees are schedules (`decisions/fees.ts`), the player's own in every mode until stage 9: `feeLevels` in a patch sets a
     preset, `feeSchedules` sets controls after it. A delegated deposit area no longer touches fees.
   - The other banks' satisfaction is a change from where each stood, and moves only in a game (`!work.driven`): a test of
     the clearing that wants every bank as it was gives `createDepositClearing` no satisfaction config, or leaves the changes at 0.
   - Marketing (`game/marketing.ts`) is planned as the markets are sized, paid with the month's costs and closed after the
     customers are counted (`marketingCloseSteps`); its settings are the player's own in every mode until stage 9. Its budget is a
     share of assets, so a game that pays for something else spends a little less on marketing and wins a little less: a test
     that compares two games' deposits to the dollar sets `marketing: { budget: 0 }` in both, or allows for it.
   - It spends where the bank has an office open and in counties named beside them (`marketing.focus`), not in a county being
     entered until its office opens; deposit accounts are won only where there is a branch. What it wins is drawn through the
     bank's pull in each county (`DepositVisitor.county`, `LoanVisitor.county`, `projectGuest`'s `marketing`), as customers'
     money is. A channel's price comes from every bank's spend in the media market in a game; a forecast reads the prices of
     the last month played (`state.marketing.prices`).
   - The other banks' marketing is a change from what each filed (`industry/marketing.ts`), stepped in a game alone: a test of
     the clearing that wants every bank as it was gives `createDepositClearing` no marketing config, or leaves `marketingRate`
     at `model.marketingRate` and `brand` at 0. What a budget spends is a line of the bank's costs (`industry/costs.ts`).
   - A platform's tier in force is `state.technology.tiers`; the settings hold the tier the player wants, which a conversion
     reaches after its months (`game/technology.ts`, opened as decisions lock). A test that sets the state's tier and not the
     settings' sees the next month begin converting it back; an upgrade is live where `technology.live` says so, and dropped
     where the settings no longer buy it. What a technology does is read through `technologyEffects`: whatever reads what a
     lender closes reads `lendingCapacityOf`, and `requiredLenders` takes the same productivity.
   - Operational losses (`game/incidents.ts`) are posted with the month's costs, after operations and before the tax. Incidents
     are drawn in the game alone: a forecast, and a game made to follow a given economy (`work.driven`), take the expected base
     losses and draw none. A test that a forecast is what the game then does gives every kind no odds and the base no noise
     (`game.test.ts`, projection). The events stream's entities: 0 the emergency facility, 1 the systemic risk exception, 2 the
     base losses, 16 and on each kind of incident, 32 and on each business line's producers.
   - Examiners read two figures of the player's bank alone (`staffing`, `controls`), set null for the other banks: a new metric
     of management that the other banks cannot be measured on is null in `industry/supervision.ts`, so the problem banks at the
     start stay as they are.
   - The bank's offices are records in `state.premises` (`game/premises.ts`), each with an id (the main office 0, the rest numbered
     as they are decided); a county's counts on the guest (`branches`, `limited`, `loanOffices`) and what its offices are worth as
     they age (`condition`) are read from them by `syncGuest`, never set by hand in a game. What reads a county's standing weighs its
     offices with `depositOffices` and `lendingOffices` (`markets/guest.ts`). A branch application approves any office of `BRANCH_KINDS`.
   - What the bank buys is capitalized, not expensed: an office's fit-out and building as it is committed to (1510), software as a
     conversion or an upgrade is ordered (1530), each depreciated from the month it is in service (`depreciationIn`). A test of what
     an office costs in the month reads `premises.month.spent` or the balance of 1510, not the expense lines; a new game opens with
     its first branch's fit-out out of its cash (`firstBranch`).
   - What closing, moving or selling an office does to the markets goes through `MonthWork.premises`: a closed office's customers leave
     in the clearing (`DepositVisitor.leaving`, `projectGuest`'s `leaving`), a sold branch's deposits are added to its buyer's holding
     inside `clear` after `before` is measured (`DepositVisitor.sold`). Nothing of it is kept in the state.
   - Income accounts close into retained earnings at the month's end: a test of a month's gain (a deposit premium) reads the closed
     period's `activity`, not the balance.
   - Staffing, fees and features, marketing, the branch network, and technology and the back office are decision areas (Phase 7
     stage 9): the Balanced style runs marketing and fees by policy and the other three by department heads. A test, or a `pnpm sim:run`,
     that sets one of their controls by hand and means only that to happen takes the area by hand (`modes: { technology: 'manual' }`), or
     a department head keeps the tier in force, the house's preset, standard postures. `--posture`, `--freeze`, `--lenders`,
     `--back-office`, `--tiers`, `--upgrades`, `--fees`, `--features`, `--budget`, `--emphasis`, `--focus`, `--marketing-lines` and
     `--head-office` do so themselves. What always asks (an office opened, closed, sold,
     moved or converted, premises bought or built, the head office's space ordered, the core's tier, a refresh named) is the player's in
     every mode, told under its area through `own` (mode manual).
   - A bank losing money over the last twelve months past its business plan's months runs every function but lending lean under a
     policy or a department head of staffing: a test of a costly bank's staff past its 36th month takes staffing by hand.
   - The marketing rule reads nothing in a forecast or outside the county markets (`policySignals`): a forecast holds the budget's share,
     the weights and the creative as they stand. A test that a forecast in the county markets is what the game then does takes marketing
     by hand, or its budget may move in the game alone.
   - A screen that previews what something does in the county markets (an office opened, closed, sold or remodelled) asks the engine host
     (`officePlan`, `officeActionPlan`), which forecasts on the game with its markets: the forecast worker's copy has none, and its preview
     of such a patch shows nothing. The new game has an opening setup step: a browser test that founds a bank by hand passes it (`foundBank` does).
   - Fees and features are set on Customers > Fees and features; Deposits > Fees shows them. A screen's own settings are read from
     `decisionsView().policies` (`marketing.own`, `branchNetwork.queued`, `technology.queuedRefresh`), not from the area's read model, which
     shows last month's decisions.
   - The other banks' costs are built in a game alone (`industry/costs.ts`, from `IndustryFundingParts.costs`), by `decide` with
     `slowing`: a replay of their past, and a month built without the costs' config, keep every bank's costs at their share of its
     assets as filed (`costs.filedRate`). A built bank's spending posture follows its efficiency over the last year, so a test that
     sets a bank's revenue and means its costs to stay as filed decides as a replay. A buyer of a failed bank takes over its costs
     (`mergeCosts`, in `resolution.ts`): whatever else moves one bank's business to another moves its costs the same way.
   - Phase 7's acceptance check (`pnpm sim:calibrate --layer operations --markets`, a step of the chain) replays the default
     game and holds what it pays to win each kind of customer, all in and in dollars of the start, to appendix B §8's anchors
     (`customers/marketing.json`, `check`), its efficiency and costs over assets to its size's quartiles as filed from $100
     million and its fifth year, and a leased branch's break-even in a county at the median price of space (`costs/operations.json`,
     `check`): a change to marketing, to costs or to what draws deposits is checked there, its tables showing each year.
   - A screen keeps its last answer until the engine has answered for the new month (`useView`, `useKept`): a browser test that reads a page right
     after a month leaves it and comes back first (`drawnAnew` in `e2e/journeys.spec.ts`). A list moves the focus a moment after each key and as
     it closes, and an outer window hears Escape a moment after the inner one has gone: a test waits for the focus before its next key.
   - What a page tells of the months ahead is played on a copy first, and claims no more than that play showed ("As things stand"): each round of
     Stage 35's corrections found its next fault in a sentence made more exact. The same judgment is asked from one place by every screen that
     tells it: `payIn` with `verdictOf` for a company's unpaid bills, `minuteText` for the board's, `limitName` for a line's limits.
   - A figure of a read model is held by a test that reckons it from the ledger, the contracts or the config (`apps/web/test/figures-*.test`,
     `record-figures*.test.ts`), never by the view's own helpers: a wrong unit or row passes every other test.
   - `apps/web`'s worker loads words and never a component: number formats come from `@denovo/ui/format` (`worker-imports.test.ts`).
   - The bank's ledger is never replaced by another object within a month: a step that works on a copy puts it
     back with `adoptLedger` (`corporate/books.ts`). The month's loan trades hold on to the ledger and the desk they locked
     (`game/loan-purchases.ts`), and a replaced one stops the game at the settlement.
   - The other banks trade loans with one another in every game (`industry/loan-market.json`). To see whether a figure moved
     because of it, set `smallestCents` above any slice: no bank then lists a loan, and Stage 26's figures return.
8. **A stage's decisions are taken as recommended, and kept for reconsidering** (the owner,
   2026-12-06 and 2026-12-07). Where a stage meets a choice, it takes the course it would
   recommend, says so in its report, and adds a row to `docs/spec/OWNER_DECISIONS.md` in the
   stage's own commit: what was decided, what the other course was, where the decision lives
   in the code or config, and that it was taken by default. The owner reads the report and
   overturns what they disagree with; a decision that is reconsidered keeps its row, marked
   with the date and what replaced it. Three things still wait for the owner's own answer:
   anything §2.9 lists, the decisions of a phase's plan (§8.2), and a choice the stage cannot
   recommend on. Those are listed in `docs/spec/STATUS.md` until answered.
9. **The built data is committed** (the owner, 2026-12-06): the shipped game data in
   `denovo/apps/web/public/data/`, the backtest's inputs in `data/processed/backtest/` and
   the macro series in `data/processed/macro/`. Raw data is never committed, and
   `data/processed/private/` and `data/processed/reports/` hold real names and must never be
   added. A change to the data pipeline, or to what the seeds carry, is finished only on a
   machine with the raw data: run `pnpm verify --data` there and commit the rebuilt data in
   the same commit as the change (the build removes the older version's folder; commit that
   removal too).

10. **A fresh session for each stage** (the owner, 2026-12-07). A stage is done in a session
    of its own, started on `de-novo`; a session that has finished a stage does not begin the
    next. A long session re-reads all it has done at every step, and `STATUS.md` hands over
    everything the next one needs.
11. **Screens in one pass for each phase** (the owner, 2026-12-07). The stages that build a
    phase's engine add no screen: each ends with its config, engine, tests, selectors and its
    lines in `pnpm sim:run`. One screens stage, before the phase's acceptance, builds every
    screen the phase adds, with guidance, previews, the controls for who decides, set-all
    controls and browser tests, and looks at each. A phase's plan names that stage.

## 9. Sessions away from the owner's machine (claude.ai/code and the mobile app)

A cloud session starts from a fresh clone on Linux. It has what is committed and nothing
else: none of the owner's machine's notes, and none of the raw data.

1. **Setup is automatic.** `.claude/settings.json` runs `denovo/tools/session-start.sh` when
   the session starts: it installs the pinned pnpm and the workspace's dependencies, finds or
   downloads a browser for the browser tests, and prints what this machine can check. Read
   what it printed. If it could not install something, say so to the owner rather than work
   around it.
2. **Every check of a stage runs there.** The built data is committed (§8.9), so
   `pnpm verify` runs in full, as do `pnpm sim:run`, `pnpm sim:calibrate` and the game on
   the real data (`pnpm web`, `e2e/tour.ts`). A stage is checked in a cloud session exactly
   as on the owner's machine (§8.3, §8.4), and its log entry carries the figures measured.
   A speed measured in a cloud session is that machine's: to say what a stage cost, run the
   commit before on the same machine (`git worktree add <folder outside the repository> HEAD`
   before committing, `pnpm install --offline --frozen-lockfile` in its `denovo/`, then the
   same `pnpm sim:run`), and remove the worktree.
3. **The raw data is not there, and is not to be fetched** (§2.1). So `pnpm data:build`,
   `pnpm data:backtest` and `pnpm verify --data` cannot run. A stage that must change the
   data pipeline, or what the seeds carry, cannot be finished from a cloud session: do the
   rest of the stage, say plainly what is left, and list it under "Owed on the owner's
   machine" in `docs/spec/STATUS.md`. Never edit the built data by hand.
4. **Screenshots.** The committed ones were taken with Edge on Windows and are compared only
   there, so a cloud session cannot regenerate them. After a change to a screen, note it under
   "regenerate screenshots" in `docs/spec/STATUS.md`; the owner regenerates them once for a
   phase, after its screens stage, and not while its engine stages run (the owner, 2026-12-07). To look at a screen in the
   cloud, which a change to a screen still requires, write this machine's own screenshots to a
   folder outside the repository and read them:
   `DENOVO_LOOK=/tmp/denovo-look pnpm --filter @denovo/web exec playwright test visual --update-snapshots`
   (add `-g "<test name>"` for one test).
5. **If something cannot run** (no browser could be installed, a step runs out of memory or
   time), the stage is not recorded as passing on that step: say which step, list it as owed,
   and never write figures that were not measured.
6. **Branch.** Start the session on `de-novo` and push to `de-novo`. If the session can push
   only to a branch of its own (`claude/...`), push that and open one pull request into
   `de-novo`, never into `main`, tell the owner it is waiting to be merged, and do not start a
   second such branch before the first is merged. The checks run on the pull request.
7. **Nothing kept in the session survives it.** What a later session must know goes into this
   file, `docs/spec/STATUS.md`, `docs/spec/OWNER_DECISIONS.md` or the design log, in the same
   commit as the work.
8. **The next session on the owner's machine** runs what `docs/spec/STATUS.md` lists as owed
   first, fixes what it finds, and clears the list.
