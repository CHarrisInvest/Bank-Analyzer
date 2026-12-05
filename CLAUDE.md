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
