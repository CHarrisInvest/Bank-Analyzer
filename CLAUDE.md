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

## 6. Definition of done (per feature)

- Engine logic + config + zod schema + unit tests (and property tests where formulas apply).
- Read-model selectors + UI screen built to `19_ui_ux_spec.md`, keyboard accessible.
- Guidance text: every player control has a plain-language explanation, what it affects, and a
  projected impact from the forecast engine (see `19_ui_ux_spec.md` §6).
- Control modes: every recurring decision the feature adds works in Manual, Policy, and
  Delegated modes, appears in the delegation digest and month change list, and supports bulk
  edit where it is a table (`26_automation_and_delegation.md`).
- Event/log entries wired where the feature produces notable outcomes.
- Save/load round-trip includes the new state (migration added if schema changed).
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
   the repo root alone.
2. **A stage at a time, on the owner's word.** A phase begins with a plan entry in the design
   log (scope, order of work, decisions for the owner) and proceeds once the owner has
   answered. Each stage begins when the owner says so. End a stage with a report of what was
   built, what was measured, and the decisions it leaves for the owner, each with a
   recommendation; record the owner's answers in the log when they come.
3. **Checking a stage** (the owner asked on 2026-12-06 for stages to move faster without
   dropping checks). While iterating, run only the tests a change touches
   (`pnpm exec vitest run <files>`) and typecheck one package. At the end run the whole chain
   once, `pnpm verify` from `denovo/`, then commit and push once. Never skip a check, an
   invariant, a migration or a test to save time.
4. **A stage passes when the checks on GitHub pass for its commit**, not when the local run
   does (they run on Linux; a result that differs between machines has failed before). After
   the push, read the "De Novo checks" run for the commit: `gh run list --commit <sha>` where
   `gh` is signed in, otherwise
   `https://api.github.com/repos/CHarrisInvest/Bank-Analyzer/actions/runs?head_sha=<40-character sha>`,
   which needs no sign-in.
5. **Every stage's commit carries** its entry in
   `docs/spec/24_design_decisions_and_realism_notes.md` §7 (what was built, deviations and what
   was left out with the reason and where it lands, judgment figures for the owner, results on
   the supplied data) and an updated `docs/spec/STATUS.md`. Update `denovo/README.md` when a
   command changes.
6. **Pinned results.** `packages/sim/test/save.test.ts` and `economy-game.test.ts` pin a
   game's hash. Re-pin (`pnpm exec vitest run <file> -u`) only for a deliberate change, with a
   dated comment saying why. A new state field is appended last, in creators and in save
   migrations, since key order is part of the hash; every change to saved state raises
   `SAVE_VERSION` and adds a migration with a test that opens the older version.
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
   - A new decision area is added in `packages/config/src/player.ts` (the list and the modes
     schema), every style of `player/defaults.json`, `AREA_NAMES` and the Delegation screen's
     pages, and a save migration that gives older games a mode for it.
   - No bank's name is written in config, made up or not: the data build's check for real
     names reads the shipped data only, so a name in config is never checked. A bank is named
     from the shipped data, or by a label and a number ("Nearby bank 4").
8. **The owner's decisions are kept for reconsidering** (the owner, 2026-12-06). When the
   owner answers a decision, record the answer in the design log and add a row to
   `docs/spec/OWNER_DECISIONS.md` in the same commit: what was decided, what the other course
   was, and where the decision lives in the code or config. A decision that is reconsidered
   keeps its row, marked with the date and what replaced it. Decisions not yet answered stay
   listed in `docs/spec/STATUS.md`.
9. **The built data is committed** (the owner, 2026-12-06): the shipped game data in
   `denovo/apps/web/public/data/`, the backtest's inputs in `data/processed/backtest/` and
   the macro series in `data/processed/macro/`. Raw data is never committed, and
   `data/processed/private/` and `data/processed/reports/` hold real names and must never be
   added. A change to the data pipeline, or to what the seeds carry, is finished only on a
   machine with the raw data: run `pnpm verify --data` there and commit the rebuilt data in
   the same commit as the change (the build removes the older version's folder; commit that
   removal too).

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
   there, so a cloud session cannot regenerate them. After a change to a screen, list
   "regenerate screenshots" as owed in `docs/spec/STATUS.md`. To look at a screen in the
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
