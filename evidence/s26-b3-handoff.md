# Stage 26 builder 3 — handoff (final)

Status: **READY** for builder 3's scope (study C8, CLI example, inherited examples I3, checkpoints I2, named gaps,
records D1–D4, final focused verification). A planned handoff, not a PASS. Paths under `/home/user/Bank-Analyzer/`.
Scratch: `/tmp/claude-0/s/597193682272/scratchpad/p9/s26/b3/`.

## Files added (denovo/packages/sim)
- `src/businesses/syndication-economics.ts` — `study(c, resources, quote)` (:42), `againstBands` (:115).
- `bin/syndications-study.ts` — independent worksheet: `worksheet` (:25), `agree` (:78), `bankOf` (:91), `sweep` (:96).
- `bin/syndications.ts` — `example()` and exported sections `timing`, `lead`, `boundary`, `servicing`, `defaulted`,
  `purchases`, `windDown`, `rows`, `installation`, `unprompted`, `funnel`, `economics`.
- `test/syndication-study.test.ts` (13), `test/syndication-example.test.ts` (10), `test/syndication-conditions.test.ts` (10).

## Files changed
- `denovo/packages/sim/bin/run.ts` — `--syndications-example` (usage line, option, dispatch).
- `denovo/packages/sim/src/businesses/selectors.ts` — the line's `constraints.capacity` (see defects 1).
- `denovo/packages/sim/src/businesses/syndications.ts` — `purchaseFacts` (see defects 2) and its comment.
- `docs/spec/STATUS.md`, `docs/spec/OWNER_DECISIONS.md`, `docs/spec/24_design_decisions_and_realism_notes.md`, `denovo/README.md`.
No config figure, pin, version, existing test, snapshot, budget or timeout was touched. Save stays 109, rule 52.

## Study semantics, written down BEFORE any study result was computed (W8)
(As recorded at the top of this file's first version and in OWNER_DECISIONS 9.26.28–29.) Contribution = the line's own
row (agent fee + servicing fee − seats, platform, administration, step − shared costs); parts repay in `study.life` (60) equal
steps; `study.loss` of serviced stock a year stops paying; `study.stress` halves credits on offer and the panel's month
and doubles the loss; `study.capital` = capital for pieces kept (tested, not charged) and the study banks' capital over
assets; pace reached over `study.ramp`; pretax cumulative payback from setup over `study.horizon`. Bands: `annual` =
break-even dollars placed a year, `months` = sustained payback. No figure in `syndications.json` was changed.

## Study result (example-1.out; identical in two runs, 2,860,155 bytes)
- 2,916 cases (486 × 2 holds × 3 cost bases) all agree with the worksheet. Led: 162 of 486 at hold 0.5 (3 of 9 bank × credit
  pairs), 270 at hold 0.1 (5 of 9). Not led at 0.5: $1B/$75M (panel), $3B/$10M and $25M and all $10B (within the hold).
- Crossings: one sign change in every case with a break-even (108 / 102 / 102 at hold 0.5 on own costs / revenue / RWA;
  198 / 108 / 114 at 0.1), no reversals; 378–384 (0.5) and 288–378 (0.1) cases have no break-even at any pace the seats can carry.
- Frozen annual band $30–120M: own costs 108/108 within at 0.5 (0.1: 180 within, 18 below). Fully allocated: 54 (revenue) and 42
  (RWA) of 102 above at 0.5 — MISS, explained by shared costs of $41–95k a month on the desk's own $25k (the band was set on direct costs).
- Frozen months band 24–72: own costs at 0.5: 78 below, 22 within, 1 above (range 5–98) — MISS (sooner), explained by the $37,000
  setup and a span-bound pace 2–5× break-even. $1B/$25M fully allocated: no payback in 120 months (earns $8,576.89 a year by revenue).
- Funded invented installations: $120M capital 12 × $25M led: fees $958,417.77, servicing $556,673.99, costs $631,500.00; +$846,591.76
  own costs, −$143,419.71 / −$30,928.90 allocated (revenue / RWA) after two years. $360M capital 12 × $75M: +$3,805,428.65;
  +$2,157,351.81 / +$2,420,287.88. $1.2B capital: nothing above the hold, −$637,000.00; −$2,908,775.63. Terms, fees and costs exact
  to the cent vs figures by hand; servicing 6.3% / 6.9% under the study's 60 equal steps (loans repaid faster). Unprompted: 0 led in 24 months.
- Funnel shares (analytic, `material.json` sizes): at $3B and hold 0.5 at most 0.53% of a product's credits are led; $10B none.

## Example key figures
Timing build: filed 1, earliest 9, last refused commitment 10, accepted and funded 11, producer 15; partner 6 / 6 / 7 / 8.
Led (month 15): legal $3,937,864.56; asked $15,751,458.31; kept $1,968,932.28; placed $13,782,526.03 in parts 459,417,535 / 534 / 534;
fee $68,912.63; four journal entries; 2377 = 0. Boundary: 10 × legal led with kept = legal; +1 cent not led, old overline, no fee.
Servicing months 16–21 and payoff 22 to the cent (README table). Default: 46 months, participants lost $6,064,784.49 = floor(bank loss
$866,397.78 × placed ÷ kept). Purchases: $300,000.00 bought after $6,000.00 look; per mode table; Policy/Delegated refuse `Grade`, `Amount`.
Wind-down: exit 16, paid off 19, $41,000.00 at 20, discharged 21.

## Measured
- I2 checkpoints (`checkpoints.out`, exit 0): every figure equals STATUS (quarter36 8,396,734; release45 41,821,950; NI 910,094,266;
  assets 38,332,966,781; CET1 3,760,094,266; trailing net 342,042,550, RAROC 0.20943 vs 0.10895; severe peak gap 2,309,768,230 at 141,
  failure null both paths; "Without syndication accounts" e43cf81c3f408aa1 / 16f33bb978fb6977; save 25,372,829 bytes; 256.41 ms a month).
  NOTE: run on builder 2's final tree, before my two engine edits; both edits act only where a desk exists. Pinned games passed after them.
- I3: `after/` (32 from examples.sh): 32 exit 0, 28 byte-identical to `b1/base`, all 32 byte-identical to `b2/after`; the four differing
  (abl, ndfi, warehouse, correspondent examples) equal the base exactly once 24 + 24 + 24 + 16 = 88 zero rows of 2377 / 7187 are removed
  (my own structural check). `tree4/` vs `base4/` (base worktree): `--business-profit`, `--business-demand`, `--entity-books`,
  `--business-authority` byte-identical. bin/run.ts has no other business example flag (36 inherited in all + the new one).
- Tests: `pnpm exec vitest run` on my three files 33 pass; eight syndication files 142; final batch `t3.log` 62 files / 790 tests pass
  (packages/config + sim tests listed in the brief incl. the eight); `t4.log` packages/ui, apps/web, packages/data-schema 18 files / 169 pass.
- `pnpm exec eslint` on all 44 changed or new .ts files of the stage (`changed-ts.txt`): clean. Typecheck config, sim, data-schema, web: clean.
- `pnpm --filter @denovo/web exec playwright test e2e/corporate.spec.ts`: 10 passed (57.5 s) (`pw.log`).
- Not run (coordinator): `pnpm verify`, W13, full Vitest, full Playwright, discovery/partitions.

## Supplied-data games played
One: the default opening game, 120 months, with the diagnostics flags (the stage's one, already counted). Everything else invented.

## Defects found in builders 1–2 and fixed (each with a test in syndication-conditions.test.ts)
1. `constraints.capacity` (b1) read the last lock's `slots`: after a month that filled the seat it still showed room and `intake: true`.
   Now min(last lock's capacity, seats × span − credits on the book), 0 while it may not lead. selectors.ts (syndication block). 9.26.31.
2. Under a department head buying stayed open during a run on deposits (b2's `purchaseFacts`). Now 'Funding interruption' closes
   proposals and signed orders in Delegated; Manual and Policy unchanged. 9.26.32. (A design gap, not a wrong figure.)
Observed, not changed: a desk leads credits of the bank's own lending that happen to exceed its hold (seen at month 23 of the
servicing example). b1's tests that loop on `book.credits.length` assume none arises on their path; they pass deterministically.
My example and tests read rows by loan. Not reviewed line by line: lifecycle.ts, settle.ts, entity-validation hooks.

## Gaps answered
(a) Run on deposits: tested. Leading stops in every mode ('Funding interruption', capacity/slots/room 0), servicing and costs continue,
    2377 = 0; the over-limit credit is made the old way without a fee (9.26.33); leading resumes the month after the run ends; save/reload
    identical through it. (b) capacity: fixed, above. (c) 9.26.18 kept: consistent with 4.10.1 (no automation buys; a refusal is not a
    purchase), 9.P1d (rule proposes, player authorizes each purchase) and 26 §§1, 4 with 8.5.3–5's "more protective" precedent; recorded as
    a default with the other course, flagged first in STATUS "Waiting on the owner" and open item 11. (d) C10: new tests for the six earnings
    effects and capital path (runoff preview via `impactBetween`), final-month failure (capital), packet parity through the closing month,
    survivor bands (`fan`), removal by the board. Worker transport itself is unchanged and covered by apps/web/test/host.test.ts.

## Defaults recorded: OWNER_DECISIONS 9.26.1–33 (b1: 1–14; b2: 15–27; mine: 28–33)
28 study semantics · 29 study banks, three cost bases, two holds · 30 funded installations invented · 31 capacity read model ·
32 delegated buying closed in a run · 33 desk leads nothing in a run, credit made the old way.

## Shortcuts, assumptions, limitations
- The study's bank "sizes" are capital figures (12% of $1B / $3B / $10B); the installations hold that capital mostly in cash, so their
  shared costs are a small bank's. `funded` = `sustained` in the CLI sweeps for that reason (the test exercises cash and capital gaps).
- Payback is pretax. The pieces' interest, provision and capital charge are outside the line's row (9.26.23).
- The hold-0.5 house limit means the desk keeps less than the old overline would; the line's row counts servicing the old path also earned.
- CLAUDE.md §8.7 was not edited (outside the allowed paths); STATUS carries what a later session needs.
- Records omit W13, the chain, discovery counts and CI by instruction. STATUS run table: Stage 26 "local verification pending", CI PENDING.

## Open items for later stages (STATUS "Open items" 1–14)
Stage 27: real participants/sellers, failure to fund, sell-down, where same-borrower aggregation lands. Stage 34: volumes. Stage 35: screens.
Stage 36 / Phase 12: band misses, credit sizes vs bank size. Owner: 9.26.18, source checks. Phase 10: Buy and sale closings.
