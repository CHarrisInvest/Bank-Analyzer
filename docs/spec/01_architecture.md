# 01 — Architecture

## 1. Goals

- Runs entirely in the browser (PC first, mobile later) with no runtime server dependency.
- Deterministic, testable simulation engine separate from the UI.
- Handles ~4,249 fully simulated banks, ~4,200 credit unions, 3,235 counties, 75,859 branches,
  monthly, within the performance budget in §8.
- Data-driven content (products, businesses, events, parameters) so features and tuning can be
  added without engine rewrites, and so a future editor can modify the same files.
- Save files persist across sessions; schema versioned with migrations.

**8.14.3, 18 December 2026.** The live worker supplies dated legal
records. Corporate amounts in native selectors and signed instructions
retain cents and whole shares. Application estimates use dollars.
A note purchase requires the live industry to validate an isolated draft.
Pass its compact forecast packet to the projection worker. Return terms,
matched differences, path endpoints and affected events to the page.
Only submission on the live worker can create a durable decision.
UI choices do not alter v70, rule 13 or the shipped data identity.

## 2. Technology choices

| Concern | Choice | Why |
|---|---|---|
| Language | TypeScript (strict, `noUncheckedIndexedAccess`) | One language for engine, UI, tooling |
| Monorepo | pnpm workspaces | Shared types between engine, UI, pipeline |
| Engine runtime | Web Worker + Comlink | Keeps UI at 60 fps while a month resolves |
| Forecast runtime | Second Web Worker | Impact previews run without blocking turn processing |
| Numeric storage | `Float64Array` / `Float32Array` structure-of-arrays | Cache-friendly loops over thousands of banks |
| UI | React 18 + Vite | Mature, fast HMR, worker support |
| Routing | TanStack Router | Typed routes for deep screen hierarchy |
| Tables | TanStack Table + TanStack Virtual | Sorting, filtering, column customization, 75k-row lists |
| UI primitives | Radix UI (unstyled) | Accessible menus, dialogs, tooltips, tabs |
| Styling | CSS Modules + CSS custom properties (design tokens) | Full control over a distinctive look |
| Charts | visx (custom charts), uPlot (long time series) | Bespoke look, high performance |
| Map | deck.gl `OrthographicView` + pre-projected TopoJSON | WebGL picking/zoom, smooth on large polygon sets, works on mobile |
| State (UI) | Zustand | Minimal UI-only state; sim state lives in the worker |
| Persistence | Dexie (IndexedDB) + fflate compression | Large binary saves, offline |
| Validation | zod | Config/data/save schemas, runtime checks |
| Testing | Vitest, fast-check, Playwright | Unit, property, e2e, visual regression |
| Data pipeline | Node scripts (TypeScript via tsx) + `shapefile`, `topojson-server`, `topojson-simplify`, `d3-geo`, `xlsx`, `csv-parse` | Offline transformation of user-supplied raw files |

WASM is not used initially. Hot loops are isolated in `packages/sim/src/kernels/` so they can be
ported to Rust/WASM later if profiling demands it.

## 3. Repository layout

```
/apps/web                     React application
  /src/routes                 screen routes (mirror nav sections in 19_ui_ux_spec.md)
  /src/components             app-specific components
  /src/workers                engine.worker.ts, forecast.worker.ts (Comlink endpoints)
/packages/sim                 simulation engine (no DOM, no network)
  /src/core                   rng, time, money, ids, config access, invariants, ledger
  /src/macro                  national + regional economy, Fed, outlook
  /src/markets                geography, TAM, demand, competition clearing
  /src/customers              segments, satisfaction, fees/features
  /src/lending                products, originations, cohorts, credit, CECL, workouts, sales
  /src/deposits               products, flows, pricing, betas
  /src/securities             portfolio, pricing, AOCI
  /src/funding                wholesale funding, liquidity, contingency waterfall
  /src/alm                    repricing gap, NII/EVE, hedges
  /src/capital                RWA, ratios, PCA, CBLR
  /src/regulation             exams, CAMELS, enforcement, assessments, thresholds, applications
  /src/businesses             fee businesses and add-ons (engines per family)
  /src/costs                  staffing, opex, facilities, tech
  /src/tax                    taxes, NOL, DTA
  /src/accounting             chart of accounts, posting, statements, call report/Y-9C mapping, consolidation
  /src/corporate              capital actions, valuation, stock, ratings, analysts, board
  /src/mna                    marketplace, deals, purchase accounting, integration, FDIC resolutions
  /src/agents                 AI bank decision policies, credit unions, de novo entrants
  /src/events                 event engine, inbox, log, disasters
  /src/reports                periodic reports, walks, FTP profitability, peer groups
  /src/forecast               expectation-mode runner, impact previews
  /src/kernels                vectorized hot loops
  /src/api.ts                 public engine API (see §5)
/packages/config              default JSON config + zod schemas + migrations
/packages/data-schema         types and zod schemas for processed data assets and saves
/packages/ui                  design system (tokens, primitives, table, chart, map components)
/tools/data-pipeline          raw → processed asset builders, validation reports
/data/raw                     user-supplied raw files (gitignored)
/data/processed               generated assets (gitignored; built by pipeline)
/apps/web/public/data         versioned shipped assets copied from /data/processed
/docs/spec                    this specification
```

## 4. Engine design

### 4.1 State model

`GameState` is a plain serializable object composed of:

- `meta`: seed, RNG stream states, month index, config version, data version, settings.
- `macro`: national variables (current + history ring buffer 240 months), regime state, Fed
  state, outlook snapshots; regional state arrays per state/MSA/county.
- `markets`: per county × product TAM stocks and flows, share arrays, rate surveys.
- `industry`: structure-of-arrays for all banks (balance sheet aggregates, cohort arrays,
  deposits by segment, customers, policies, agent memory), holding companies, credit unions,
  branches.
- `player`: organization tree (HC, banks, nonbank subs), full ledger, detailed cohorts
  (quarterly vintages), businesses, staff, facilities, decisions, plans.
- `mna`: marketplace listings, active deals, integrations, FDIC resolution queue.
- `events`: inbox items, log entries (append-only, paged to IndexedDB), scheduled events.
- `reports`: stored periodic reports (monthly summaries 24 months; quarterly and annual forever).

The player bank and AI banks run through the **same engine code**. Differences are configuration:
cohort resolution (player: quarterly vintages, 40 quarters kept; AI: 6 seasoning buckets; see
`07_lending_and_credit.md` §6) and decision source (player UI vs agent policy).

### 4.2 Tick phases

A month resolves through ordered phases (`03_time_and_turn_loop.md` §2). Each module exposes
`step(state, ctx)` for its phase. `ctx` carries the RNG streams, config, the month calendar, and
a scratch allocator for temporaries. Phases mutate state in place inside the worker; the public
API returns immutable read models.

As of Phase 8 Stage 1, `ctx.phase` identifies the executing phase.
Settlement uses `corporate` before funding (03 §2.1). The phase and
tentative ledgers are transient. Stage 2 keeps the original bank chart.
The parent chart appends the group leaves, checked for prefix compatibility.
The bank and parent have separate clocks with absolute period dates (06 §4.2).
A standalone bank with no corporate actions makes no corporate entries.

### 4.3 RNG streams

One master seed; `xoshiro128**` generators derived per stream with SplitMix64:
`macro`, `regional`, `markets`, `credit`, `deposits`, `agents`, `mna`, `events`, `disasters`,
`noise_ui` (cosmetic only). Each AI bank draws from `credit`/`agents` streams using a
counter-based derivation (`hash(seed, stream, instId, month)`) so adding or removing one bank does
not perturb others.

### 4.4 Expectation mode

Any phase can run in `mode: 'expectation'`, which replaces random draws with their expected value
and disables discrete shocks. The forecast engine uses this mode (see §6).

### 4.5 Data-driven content

`packages/config` holds: macro model parameters, product definitions, business-line definitions,
marketing channels and fit matrix, cost tables, regulatory thresholds and rules, event
definitions, AI archetypes, UI guidance strings (help text keyed by control ID). Each file has a
zod schema and a `schemaVersion`. Adding a new product or business line should require only
config plus (at most) a new revenue engine module registered by key.

## 5. Public engine API (Comlink surface)

```ts
interface EngineApi {
  loadAssets(manifestUrl: string): Promise<AssetSummary>;
  newGame(setup: NewGameSetup): Promise<GameHandle>;
  loadGame(save: Uint8Array): Promise<GameHandle>;
  saveGame(): Promise<Uint8Array>;                 // compressed snapshot
  submitDecisions(d: PlayerDecisions): Promise<ValidationResult>;
  advanceMonth(): Promise<TurnResult>;             // events, summary, warnings
  query<K extends SelectorKey>(key: K, args: SelectorArgs[K]): Promise<SelectorResult[K]>;
  forecast(req: ForecastRequest): Promise<Projection>;      // via forecast worker
  previewImpact(change: DecisionDelta): Promise<ImpactPreview>;
}
```

The UI never reads raw engine state. It calls typed selectors that return compact view models
(already aggregated, formatted-ready numbers, sparkline arrays). Selectors are memoized per month.

## 6. Forecast worker

- Receives a snapshot of the player organization plus the minimal market context (local
  competitor aggregates for the player's markets), not the whole industry.
- Runs N months (default 24, max 60) in expectation mode using the consensus macro path, or a
  player-selected scenario (baseline, consensus, adverse, severely adverse, custom shocks).
- The current `previewImpact` compares two 12-month consensus forecasts. Keep the complete
  applied path for the installed revision. Return both outcomes and compare only their
  common operating months (03 §5.5). The fan runs independently of the scenario selection.
- The game worker checks the requested revision when capturing a snapshot. Only the
  current handover may install it, send a request or return its answer. Replacing the
  game clears the snapshot and cached baseline. Screens bind each answer to the game,
  revision and request inputs, and hide superseded answers during debounce and loading.
- A worker handover carries opening capital and the longest of three years for statutory earnings (8.6), summary
  retention and tax lookback. It preserves absolute period numbers and drops past journal
  detail. Stage 2 includes the register, Fed history and last parent close,
  enough to continue equity pickup and tax remittance. Stage 3 also carries the parent's tax
  evidence and first unpaid month. Omit the supplemental close archive from the packet and
  discard journal detail once each private projected month is closed. Retain the ledger lookbacks. Private copies may share immutable closed periods only within a synchronous call.
  Governance packets need the current plan, four quarters, latest evaluation,
  current mandates, partial quarter and last comparable observations. Keep
  projections isolated from actual votes, dismissal and regulatory clocks.
  Keep dividend mandates, outstanding rights, pending decisions and
  declaration and payment history from the four preceding quarters
  through the current month. Drop prior distribution events and expired
  minutes unless still needed for authority. v63, rule 6, no migration.
  At v64, rule 7 (8.7), preserve both rating mandates, the last two
  events, latest opinion, deferred quarter, downgrade and eligibility
  dates and twelve core earnings observations. A forecast can cross
  publication and renewal dates. Never bill the live issuer from it.
  Retain the complete quarterly industry panels in the authoritative
  game only. Validate dates, invoices and public transitions on load.

  **8.10.8, 17 December 2026.** Carry the ownership window with
  the position at its left edge, active mandate, recent settlements and
  continuing limitation pools for each legal return. Preserve every
  trial and register in authoritative history. Validate authority, dates,
  whole shares and equity movements on recovery. W9 v67, rule 10.

  **8.9.7, 17 December 2026.** Retain every valuation, quarterly
  comparison and annual appraisal in authoritative saves. Forecast
  packets keep only the latest of each, the twelve-month input window,
  prior annual dividend and streak. Reuse the projected balance sheet
  and published information. No recursive forecasts or AI valuations.
  See 15 §8 and Appendix A.

  **8.8.7, 17 December 2026.** Keep pending tickets and authority, active
  contracts and holdings, last known grades, terms, unpaid amounts,
  next reset dates and the previous four complete quarters of financing
  movements plus this quarter. Omit retired issues, prior events and
  completed tickets in projections. Honor known failures. Hold external
  issuer credit constant where there is no industry path. Reprice against
  the projected curve. Report conditional approvals and service only.

  Public snapshots and saved games retain their full archives. Never open a forecast packet
  as a player's save. The projection has no simulated AI industry.
- On worker error or message deserialization failure reject all pending calls. On game
  replacement reject outstanding projections. A forecast retry installs a fresh snapshot
  if needed. A lost live engine is started again
  with the same data and the last checked position (9.R.20); after a second stop the page offers the file.
- Headless limits are 150 ms for the 24-month forecast and 300 ms for a decision preview.
  Report the user-visible wait, including debounce, handover and rendering, separately.

## 7. Persistence

- Saves: snapshot of `GameState` serialized as a binary container: JSON header (versions, seed,
  month, settings, checksum) + typed array blobs, compressed with fflate (level 3 since Phase 3, see 24 §7).
- Check the header before decompressing. Require the current layout (70), rule revision (13),
  gameplay configuration, ordered catalogs, data release and content fingerprints including
  the ordered external keys (appendix A §3). Share the layout version through
  data-schema. Include the group configuration in identity even before exchange.
  Cross-check Fed decisions, effective dates, holder totals, parent calendar,
  carrying value and equity pickup against the original bank on load.
  Check entity schedules, balances, cash, returns and unpaid fees (06 §4.3).
  Preserve the complete close archive in authoritative saves, even after the journals roll off.
  Return histories and supported principal belong to the save. Refuse mismatches under W9. Let the player
  export the original bytes of any slot. No migration or automatic deletion on refusal.
- On load match the bank name in the header, setup and books and match the stored
  status, seed and month to the header. An active bank has a null failure record.
  The CEO's final `removed` state requires a matching board decision and
  a null failure record. Preserve votes and refusals on committed recovery.
  A failed bank must have closed for capital or liquidity in the last completed
  month. The stored calendar advances once even on that close (P75.10.11–12).
- Capture the live revision, header and state bytes together. Regroup into the hashed
  buffer and compress it in the engine's worker, in pieces
  between which it answers others: the browser's own compressor, else fflate (Phase 9 review, 4.2). Preserve the same
  synchronous codec for CLI use. A newer revision cannot claim an older write.
- Autosave applied decisions and completed turns (rolling 3 distinct points for the line of play in hand,
  and the newest of every other line of the game: 9.R.17), plus
  named manual slots. Rapid turns may share a checkpoint. An unapplied draft stays on its
  screen. “Saved” means the displayed revision has a committed local slot. Keep the current
  game before switching or require explicit discard. An import starts an independent game.
  IndexedDB indexes list metadata separately in the same transaction as the file. See
  P75.1.1–P75.1.4. Optional single-save mode (ironman) remains a design goal.
- Event log older than 24 months is paged into a separate IndexedDB store keyed by game ID.
- Export/import `.denovo` files for moving between devices (until accounts exist).
- Migrations: `packages/data-schema/migrations/*` transform old save versions forward; a save
  newer than the app refuses to load with a clear message. (Until the beta there are none, and
  an older save is refused as well: `24_design_decisions_and_realism_notes.md`, "How the work
  is run: seven changes", item 5.)

## 8. Performance budget (mid-range laptop, Chrome)

| Operation | Budget |
|---|---|
| Initial asset load (compressed transfer) | ≤ 15 MB; first screen interactive ≤ 4 s |
| Month resolution, full industry | ≤ 1.5 s (target 0.8 s) |
| Quarter-end month (reports, call reports for all banks, stock updates) | ≤ 3 s |
| Map pan/zoom | 60 fps; county hover pick ≤ 16 ms |
| Table of 75k branches: sort/filter | ≤ 150 ms |
| Save size | ≤ 40 MB compressed after 10 years of play |
| Memory (worker) | ≤ 600 MB |

Measure full-industry mean month and maximum quarter-end, then repeated medians
of the forecast and preview. W13 uses five samples at a stage, fifteen at strict
acceptance. Apply the configured stage allowance only to timed engine budgets. The
save size cap is unconditional. Use alternating isolated comparisons for regression
decisions. For browser medians and p95, count completed interactions separately
from engine calls. See the [Stage 8 measurements](phase_75_stage_8.md) and
[Stage 10 verification](phase_75_stage_10.md). With `--checkpoints`, record
the exact length of the same compressed byte array the budget checks.
Keep software rendering observations separate from accelerated laptop results.
Under 8.15.11, complete the outstanding hardware check, reference-machine
forecast investigation and W12 refresh in Phase 12 before release-candidate
sign-off and launch. All intervening W13 and strict phase checks still apply.
For [laptop verification](../../denovo/README.md#accelerated-laptop-evidence-01-8)
record the actual map renderer. Check presented frames for drag and zoom
separately and include completion of the county pick. Distinguish delivered
bytes from compression estimates and sampled worker heap plus backing storage
from peak memory during loading, projection and persistence.

**8.15.5–9, 18 December 2026.** For the current-rate path, share runoff
work within one book and horizon only. Keep position order, signed interest
and separate rounding of the deposit and exempt subtotals. Price shocks,
cash flows and the separate entities still use their own inputs. No cache
of loan balances or rates crosses a close, draft or worker. Use one row
for current income, the original two exact binary scale steps for exp
and an ordered list of occupied cells rebuilt for each allowance product.
The strict CLI prints each timed sample.
The 24-month forecast median must be at most 150 ms and the decision preview
median at most 300 ms. See [Phase 8 acceptance](phase_8_acceptance.md)
for W13, version 70, rule 13 and the two missing reference exercises.
The latest figures are in [Phase 9's record](phase_9_acceptance.md#speed).

The tick runner has a clock hook. A dev overlay remains a design goal.

## 9. Determinism and testing infrastructure

- Golden-run tests: fixed seed, scripted player decisions, 24 and 120 months; hash of key state
  checked in. Any intentional change updates the golden hashes in the same commit with a note.
- Invariant checks (`CLAUDE.md` §5) run in dev and CI on every tick.
- Property tests for formulas (amortization, accrual, CECL, beta math, purchase accounting).
- Calibration test suite (see `22_calibration_and_validation.md`) runs headless from the CLI:
  `pnpm sim:calibrate`.
- On committed data, `pnpm verify` and `pnpm verify --release` compare ordered 24-
  and 120-month checkpoints, seed, data version and final hash. Review changes in the
  same commit as any justified re-pin. See 22 and the workspace README.

## 10. Mobile readiness

- Engine is platform-neutral; only the UI adapts.
- Design tokens include density scales (`compact`, `comfortable`, `touch`).
- Every screen is built from layout primitives that collapse (left rail → bottom bar + drawer;
  multi-pane → stacked; tables → row cards with chosen key columns).
- Map supports touch gestures and a lower level-of-detail geometry set.

**§§4.3 and 6–7, 8.12.8, 17 December 2026.** W9 adds the trading
archive to GameState. Include trading rules in catalog identity. Reserve
monthly markets keys 1 and 2 for participation and idiosyncratic risk.
Keep key 0 for marketing. Do not step shared RNG state for a quote.
Retain 13 observations, two releases, two years of instructions and
the latest meeting and campaign for projection. Keep the preceding
quote in that window to recheck access evidence. Full import checks
dated status, price arithmetic, shares, weighted releases, prior estimates,
voting and board mandates. No pre-beta migration.

**8.13.9, 17 December 2026.** W9 layout 70 and rules 13 retain public
programs, scaled register units and sparse AI placement decisions.
Validate orders, minutes, conditioned books, settlement evidence, prior
depth, stock and surplus, tax and register continuity. Catalog identity
includes the new rules. Keep only the rolling ownership window and
needed split evidence in projection packets. A projection worker
provides capitalPlanning and previewCommon. No other banks in packets.
