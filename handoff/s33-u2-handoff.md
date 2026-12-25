# Stage 33, unit 2: the bank's own loans, property and offices — handoff (for the early review)

Branch `claude/phase-9-stage-33`; measured from a9a7ad6e. Read `s33-u1-handoff.md` first: the record, the draw and the off switch are there.

## Config
One block added to `macro/shocks.json`, **before any result of this unit was seen**: `offices`. File sha256 a607b42465c03b2c21c00dbb7e3c10cdade242e3f01fa0756e14933b07eff27b. Nothing in unit 1's figures changed, and nothing has been changed since.
Offices shut one month from 2% destroyed and three from 20% (the strike's own month among them); $25,000 at opening prices to clear up each that shuts. Three figures are read where they already stand: the owners' 40% (`insurer.json`), the shock to satisfaction (an outage's, `incidents.json`), prices (`opex.json`).

## How a loss is now reckoned (what the review should look at first)
Three causes, each once (checklist M4). Order within the month's credit step (`game/month/credit.ts`):
1. **Collateral**, before the loans are assessed (`shocks/damage.ts`, `damageCollateral`). A cohort's value × (1 − 40% × share destroyed where its loans are). Real property alone. Default odds and loss on default then follow from the inherited model, and the allowance from those: no overlay.
2. **Foreclosed property and collateral in foreclosure**: value down by the same rule in the same place; the inherited month (`holdProperty`) then writes it down once, and a later sale is at the lower value.
3. **Late loans**, inside the inherited pass and at its end (`credit/delinquency.ts`, `bank/material.ts`): of the loans still paying after the month's own misses, the struck share misses a payment; a tenth of those are in trouble. Nothing is charged off by the storm itself.
4. **Lost jobs** raise the odds of default through the county's unemployment, which the inherited drivers already read.

A product is struck by the share of its loans in each county (`guest.loans`; with none yet, by offices, as `playerConditions` does). A loan or a property kept one by one is struck only in its own county, and is taken out of the pool's part.

**One point to judge.** A cohort has one collateral figure, but named loans inside it may be in other counties. The cohort's figure is the true average of everything in it, so the allowance is right in total; each named loan's own `cover` is then moved so that its loss on a default is what its own collateral says (above 1 for one struck, under 1 for one that was not). Other course: leave `cover` alone and let a named loan in an untouched county lose more because its neighbors in the cohort were hit.

The storm travels as `WorkoutPlan.struck`, so the ordinary pass and the path for led and titled loans (`retained-runoff.ts`) both take it, once, and holders of parts see it as they see any other month.

## Offices (`shocks/offices.ts`, `game/premises.ts`, `game/month/incidents.ts`)
- Which offices are shut is worked out from the record; nothing is kept. `syncGuest` counts a shut office as worth nothing; where all in a county are shut the bank wins no deposits and no loans there. A test found that existing borrowers still renewed at a shut office; the engine was corrected (`officesShut`).
- Repairs: 40% × share destroyed × the bank's own building and fit-out at today's prices, expensed with the clearing up in one entry, `operations.storms`, to 8395. Book values do not move.
- One shock to satisfaction, by the struck counties' part of the bank's deposits, where offices shut.
- Alert `officesStruck`; `engine.shocks(state)` gives what is shut, until when, and the cost.

## Defaults taken, with the other course
1. Loans made in the month and loans on modified terms are not struck (they have their own rules in the inherited pass). Other course: strike them too.
2. Loans on securities (the brokerage line) are not struck: they are called when prices fall. Leases, funds, community holdings, warehouse, asset-based and correspondent lines keep books of their own and take nothing here, as the design's table says.
3. A storm too small to shut an office costs repairs but no clearing up and no satisfaction.
4. A cash machine's site is shut and repaired, with no clearing up.
5. A leased office: its fit-out is the bank's, its building the landlord's. What is still being built is not damaged.
6. The head office's fit-out is struck with the main office's county.
7. The storm's cost is not put in `incidents.tail`, which would stop every desk; it does join the year of losses examiners and the screen read.
8. An office opened in the month of the storm is struck; one closed that month is not.

## Seams for unit 3
`headOfficeShut(config, state, month)`; `work.stormLoss` (cents, the month's); credit stream entity 25 is taken (`STRUCK_LOANS`); `shutOffices` for anything that asks which offices are open.

## Which inherited tests and examples move
The same as unit 1: only `insurer-catastrophe.test.ts`, "leave the bank as it is with no storm at all", and the `storms` part of `--insurer-example`. Neither was edited.
Switched off = base to the last bit, run again on the final code of both units.

## Checks (Node 22.24, not the pinned 24)
Types: config, sim, web, clean. eslint on what changed: clean.
New tests, all passing: `shocks-draw` 8, `shocks-money` 11, `shocks-industry` 4, `shocks-forecast` 4, `shocks-save` 2, `shocks-off` 2, `shocks-credit` 13, `shocks-offices` 6, `config/test/shocks` 2.
Inherited, on both units' final engine code: 36 files, three at a time. 33 passed. `insurer-catastrophe` fails as named above. Two files each lost one test to its time limit with others running beside it, and passed when run again alone:
- `economy-game`, ten years under each setting: 24.7 s alone of the 30 allowed (the base: 23.8 s).
- `insurer-support`, "pays its last claim, then its people once": 22.1 s of the 20 allowed; alone it passes in about 14 s, the same as the base. Only that test was run again, not its whole file.

Both were near their limits before this stage. Watch them on GitHub's machine; no limit was changed.
The 36: workouts, material, credit, credit-game, premises, incidents, satisfaction, game, bank, sba, customers, operations, agent-cards, save, economy-game, franchise, markets, loan-kernels, loan-parts-live, loan-player-live, loan-led-basis, led-agent, led-loans, led-recoveries, led-settlement, retained-runoff, -service, -journal and -delivery, syndication-held and -property, title-company-beside, insurer-support, insurer-catastrophe, and config's catalog and names.
Deliberate errors: all 39 of `errors.json` were tried here and are caught. Four were not at first; each has a test now.
Probes: play seeds 0 and 1 (40 months each, 0 bad), pairs 3 of 40 and 0 of 40 (24 played, 0 bad), altered saves (45 fields, none opens).

## Not done, and said so
No supplied-data game, calibration, whole suite or comparison of record. No browser test: the web change is three texts and two alert messages, checked by types and lint only.
The probes were each tried once here, briefly; the long runs are for GitHub. The order `close` on the last office is mostly refused in the probe's pairs, so that order is thinly covered there; `shocks-offices.test.ts` plays one.

## For the supplied-data games
The default game's months in which its county is struck: late loans, provision, office cost, and the quarter that ends in month 36 (`game.json`, `profit`). If a fixed check fails, the owner's rule applies: stop and show it.

## For the records
Defaults 1 to 8 and the `cover` rule; save and rule versions not raised (no new saved field in this unit; the rules differ).
CLAUDE's "found the hard way" may want: a test of a storm by hand puts a row in `state.shocks` for the month about to be played (`bin/shocks.ts`, `strike`), and such a game can be played but not loaded, since its record is not what the seed drew.
