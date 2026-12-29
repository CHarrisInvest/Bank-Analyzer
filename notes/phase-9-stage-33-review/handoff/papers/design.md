# Stage 33 design — shared shocks

Written before any code or result. Paths are under `denovo/packages/`, `src` is `sim/src`; lines are of 7bb1b891 with Stage 31's uncommitted work in the tree. (I) marks what I infer and nobody has run.

## What there is
- Events: `strikesOf`, `strikesFor`, `eventsOf`, `lossOf` (`src/businesses/insurer-storms.ts` 35, 66, 74, 91). An event is `{hazard, damage: [county, share][]}`. `stormsOf` draws for the insurer's state alone (`insurer-catastrophe.ts` 15–17), from `disasters` 0 (`game/month/business.ts` 99, `parts.ts` 244).
- Hazards ship as events a year, loss rate and season by county in `markets/regional.bin`, read into `HazardModel` (`src/regional/model.ts` 63–73, 176–192). Odds for a screen only, no effect (`24` lines 1386–1387).
- One flag stops desks: `s.incidents.tail` last month, read on 54 lines in 24 files (`cards` in `clearing.ts` 135, `baas.ts` 240, `abl.ts` 57 …). Any incident stops them all.
- Forecasts drop counties, other banks and markets (`game/loop.ts` 629) and replay the last cleared county figures.

## Interface
```
work.storms: Event[] | null          // null: nothing is drawn (forecast, given economy)
state.shocks?: {                     // absent until something has happened, so untouched games keep their hash
  struck:    {month, county, hazard, damage, value}[]   // value: dollars of buildings then; 36 months kept
  offices:   {office, until}[]
  suppliers: {name, month, until}[]  }
```
New `src/shocks/`: `disasters.ts` (draw, building values, aid and rebuilding schedules, all pure), `damage.ts` (the bank's loans, property, offices), `suppliers.ts` (register, draw, `interrupted`), `shocks-validation.ts`, `selectors.ts`. `insurer-storms.ts` stays where it is. Config `macro/shocks.json` + `config/src/shocks.ts` +
its line in `bankConfig`. No second insured share or value of buildings: both read from `insurer.json`.
What a storm still does is worked out from `struck`, never kept: aid in month t = value × damage × shares × schedule[t − month].

## The month
| Phase | Step | Place |
|---|---|---|
| lockDecisions | Desks read what stood last month: `interrupted(s, id)` | below |
| macro | Draw the nation's events; put them in `work.storms` and `struck`; then `stepRegional(…, jolt)` | `month/economy.ts` 29–30; `regional/step.ts` 60–66 |
| macro | Suppliers drawn, one generator a name | `month/incidents.ts` |
| marketSizing | Offices closed: `syncGuest` lowers the county's condition | `premises.ts` 218–242 |
| clearing | Deposits: aid by county as its own argument | `markets/clearing.ts` 803–805 |
| clearing | Loans: rebuilding by county × market, own argument; county income growth without the jolt | `clearing.ts` 1078, 1126; `month/markets.ts` 129 |
| clearing | Insurer: `stormsOf` takes `work.storms`, filtered to where it has property (`cost?` does it today) | `business.ts` 98 |
| credit | Collateral, foreclosed pools and properties before `holdPropertyTaken`; late loans after `chargeOffLoans`, before the allowance | `month/credit.ts` |
| credit, others | Struck loans into `industry.late`, from `runOff`'s environment | `month/markets.ts` 35–45; `industry/credit.ts` |
| opex | Repairs, clean-up, supplier's cost to `operationalLosses`, with the incidents, before tax; satisfaction and finding count once | `month/incidents.ts` 20–28 |

Details that decide whether it is right:
1. **The jolt must be added to `now`** in `stepRegional`, not to the saved term before it: income's own term is a `deviation`, whose growth is the change (`step.ts` 63–65). Unemployment then fades at its shipped 0.955 a month. Deposits' growth reads the systematic income only (152), so the jolt makes no second deposit effect.
2. **Storm money never enters `DM.growth` or `LMK.growth`.** `projectGuest` compounds the last cleared growth every month (`guest.ts` 353–366): a surge month would grow for ever in a forecast. `projectGuest` takes the same two arguments, worked from `struck`; so do `contraction` and `guestDepositGain` (271, 282), or the game and forecast part.
3. **Do not use `conditions.growth` for damage.** It also moves foreclosed property everywhere and how fast property sells (`workouts.ts` 310, 365). Damage multiplies `grid.value` by itself, by product, as `growCollateral` does (`credit/losses.ts` 71); each property held by itself by its own county.
4. **Loans in trouble take the inherited path.** The struck share of paying loans, less those kept apart, moves to `LATE.missed`, a tenth to `LATE.troubled`. Nothing is charged off here. Named loans draw on a new `credit` entity 25 (0–24 taken) and move by `moveStage`.
5. The jobs channel needs no code for loans: `countyDrivers` reads the county's unemployment (`credit/conditions.ts` 121–133), and `credit.local` carries it into forecasts, fading (215).
6. A bank held in its growth: aid passes through `roomLeft` like all new money.
7. `forecastState` copies only the rows of the bank's counties.

## Suppliers
Register: `{name, uses: 'core' | 'digital' | 'origination' | caseId}[]`, built each month from signed terms: `route.counterparty` in partner mode, `cards.issuer`, `issuing.processor`, `agency.carrier`, `lease.vendor.name`, wealth's network, and Stage 32's `licensor`; the bank's platforms are "Core provider 1" and so on.
Draw: `events`, entity = a base above all small numbers + `hashString(name)` cut to 31 bits (`core/hash.ts` 18), so a new line moves nobody else's draw. Lines that draw their own (merchant, BaaS, reinsurer) are left out by a list in code with the reason.
`interrupted(s, caseId)`: last month's `incidents.tail`, or this line's supplier down, or the head office closed. The core stops all. It replaces the reads of `s.incidents.tail` one for one; with no shock it is the same value, so inherited examples cannot move. The supplier's cost is therefore **not** put in `tail`, which would stop every desk.
A shared core failing gives Stage 32's processor its outage: its own draw is overridden for the month, not added. Which of its inputs is set is read when 32 is committed.

## Who takes what
Insurer: insured part of what it covers. Reinsurer: its layer. Agency: no contingent bonus from struck counties. Loans: owners' 40%, through collateral. Offices: the bank's own 40% and clean-up. Other banks: deposits, demand, late loans. Title, mortgage and processing: through fewer or more closings and accounts only.
Leases: through the credit cycle (`equipment.ts` 354–369). Serviced and securitized loans: their own models, nothing added; stated. Community holdings and funds: nothing (M9). Trusts, wealth, treasury, derivatives: nothing.

## Save
A row is proved by drawing its month again from the seed, since events hang on seed, month and config alone; months on a given economy draw none and say so. Save version and rule raised at landing. Size: about 900 rows for the nation (299 a year × 3).

## Units
1. **The storm and its counties**: config, draw, record, insurer's hand-over, jobs, aid, rebuilding, other banks, forecast, save, off switch and its proof. Can start now (needs 29's code alone).
2. **The bank's own loans, property and offices.** Can start once 1 is handed over. Early review: it changes how losses and capital are reckoned.
3. **Suppliers, partners and the joint table (E1), example, records.** Needs 31's and 32's final tree: register, `interrupted` across the desks, processor link. The register's shape and pure tests can be written before.
Files 1 and 2 share with 31/32 are few: `parts.ts`, `business.ts`, `save.ts`, `identity.ts`, `run.ts`, `bank.ts`. Unit 3 touches most desks.

## Existing tests and readers
- `insurer-catastrophe.test.ts` 32 draws its storms again from its state's counties. Its invented nation is those three counties, so it should hold (I). Five insurer tests replace `stormsOf` by mock: keep its name, file and return.
- A test on regional data with hazards may move: `credit-game`, `loan-market-room`, `primary-loans`, `regional`, insurer tests (by a search for the fixture). If one fails, report it; it is not edited without the coordinator.
- `--insurer-example`: only its cases on `stormAssets` have hazards (I).
- New alert kinds need their words in the app, by type.

## Risks
1. **The standard game changes and has fixed checks on it**: profit by month 36 (`game.json` `profit`), failures, operations. Its likely home is struck about once in three years, mostly lightly. Figures are frozen first, and a failed check stops the stage.
2. A second path for one cause: PD, collateral, late loans and allowance all rise after a storm. The twin game of E1 is the guard, with each part switched off in turn.
3. Forecasts that repeat a storm month (detail 2).
4. Replacing the one flag in 24 files: done alone, first in unit 3, and proved by unchanged examples.
5. Speed: all counties × 8 hazards × 12 seasons once an engine. Build each season's flat arrays when first met, and time the first year. The clearing gets one addition a county.

## Tests by name
`shocks-draw` (A1–A4, rates, one list, streams) · `shocks-aid` (B1–B2) · `shocks-rebuilding` (B3) · `shocks-industry` (B4) · `shocks-credit` (C1–C3, C5) · `shocks-property` (C4) · `shocks-offices` (C6) · `shocks-suppliers` (D1–D4) · `shocks-once` (E1, each row taken out) · `shocks-together` (E2–E3, 48 months) ·
`shocks-forecast` (F2, 24 months after a strike against the game with no new event) · `shocks-replay` (F3) · `shocks-save` (F5) · `shocks-off` (G2, off = base) · `config/test/shocks`. Probes: `pairs` and `random` of the kit with a storm placed in each month, and `mutate` on schedule ends, caps, the 40%, the apart share, the off switch.
