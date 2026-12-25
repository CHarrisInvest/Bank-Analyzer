# Stage 33, unit 1: the storm and its counties — handoff

Branch `claude/phase-9-stage-33`; measured from a9a7ad6e. The commit is named in the message to the coordinator. Units 1 and 2 are on one branch: unit 1's code alone is commit "part 1 (work in progress)".

## Config
`packages/config/data/macro/shocks.json`, frozen before any result: sha256 f705f9dfa73d62ae112417e5913741266a4f15b823d1a24d75edb25264dd08c4 for unit 1. No figure of it has changed. Unit 2 added one block, `offices`, before any result of its own; the file's hash is now a607b42465c03b2c21c00dbb7e3c10cdade242e3f01fa0756e14933b07eff27b (`git diff` between the two shows an addition only).
Figures: as the checklist's silent figures; those chosen beyond them are in `papers/u1-checkpoint.md` §2.

## What stands where (`packages/sim/src`)
| Part | Place |
|---|---|
| The nation's law, laid flat by calendar month; the draw; building values; the record | `shocks/disasters.ts` (`buildShockModel`, `rowsOf`, `recordShocks`, `shocksIn`) |
| What a strike does, worked out from the record, never kept: dip, aid, rebuilding, other banks' late loans | `shocks/effects.ts` |
| Proof of a save | `shocks/shocks-validation.ts` |
| Alert `disasterStruck`, `engine.shocks(state)` | `shocks/selectors.ts` |
| Draw, record, dip | `game/month/economy.ts`; `regional/step.ts` (`jolt`) |
| Aid and rebuilding | `markets/clearing.ts`, `markets/guest.ts`, `markets/loan-transfers.ts`, `game/month/markets.ts` |
| Other banks' late loans | `industry/credit.ts` (`struck`) |
| The insurer reads the month's list | `businesses/insurer-catastrophe.ts`; its own draw stays for a game with the nation's off |
| Example | `pnpm sim:run --shocks-example` (`bin/shocks.ts`) |

`strikesOf` in `insurer-storms.ts` was rewritten round `eachStrike` (flat lists, one at a time) because the nation has 122,581 ways to be struck in September. Compared bit for bit with the old one on the shipped odds: the nation, one state, and 300 counties in reverse, for the year, January and September. All the same.

## Seams
- `work.storms`: the month's events, null where nothing is drawn. `state.shocks.struck`: the record.
- `damageIn(shocks, month)`: the one place to ask what struck a county. `ownersShare(config)`: the one 40%.
- `fallBehind(config, damage, realProperty)`: the late share for any owner.
- For unit 3: `state.shocks` has room for `suppliers`; `recordShocks`, `shocksIn` and `shocksProblem` each name the record's keys and must be told of it. `headOfficeShut` is in `shocks/offices.ts`.

## Defaults taken, with the other course
1. **Months on a given economy are marked** (`shocks.given`), and only where the seed held a storm for them; the seed's storms are set aside. Other course: no mark, and a save with a month's storms cut out would open. Consequence for F3: a replay's figures are the same, but the hash of its state differs where a mark is written. Limit: a save altered to drop a month's rows *and* add a mark for it opens; nothing else in a save proves the month.
2. Aid and rebuilding for two storms of one month in a county count together, never more than all its buildings.
3. A month no hazard can strike is not drawn at all (cheaper; the generator is derived, so nothing moves).
4. Lending sees neither the dip in income nor the way back from it (checkpoint trap 2). When a row expires after month 36, the last 6% of the way back still enters growth: at the cap, 0.6% of a county's lending, spread over years.
5. People who leave for want of jobs lower a county's deposit growth in the game; a projection leaves that out (`leavingSwings`), since it holds growth for its whole length.
6. A building's value grows with the nation's income, so that a save can prove it; an insurer's own pool still grows with its county's.
7. A forecast packet is held to the record's shape, not proved by drawing: a forecast worker is given no regional data.
8. The alert is amber, for counties where the bank has an office or is entering one.

## Known limits
- Rebuilding asked of a loan market with no lender in the county is lent by nobody (2 to 8 counties by market in the shipped data).
- Two counties have no deposits, and get no aid.
- Other banks' loans held by title are not struck (their titles are in no county).

## What moves, and why
- **Switched off = base, to the last bit:** a stormy coast with an insurer, 20 months: state hashes at months 5, 10, 15 and 20 of play and a 24-month forecast are the same as a9a7ad6e's.
- `save.test.ts`, `economy-game.test.ts`: unmoved (no regional data).
- `--insurer-example`: only its `storms` case moves (the one with hazards). The other 13 parts are the same.
- **One inherited test fails, deliberately:** `insurer-catastrophe.test.ts`, "leave the bank as it is with no storm at all": it holds that a storm changes nothing at the bank but its insurer. That is what the stage changes. Not edited. The checkpoint's trap 1 (the test that draws storms again from the insurer's state) did not fail.
- Expected and not run here: `failures`, `operations` calibrations, the ten-year game and its two pins.

## Speed (this machine, Node 22, one process, invented market of three counties, turn about)
| | Base | This |
|---|---|---|
| A month, median, nothing else running (two runs each, units 1 and 2 together) | 33.3, 31.9 ms | 29.6, 29.7 ms |
| A 36-month forecast, median, same runs | 445, 428 ms | 434, 400 ms |

No slower. An earlier set of three, taken while tests ran beside it, showed the forecast 7% slower (490, 449, 551 against 538, 524, 538 ms); that is the figure my first message gave, and it was the load. W13 on the real data is still yours to run.
Working out a calendar month's table for all 3,241 counties takes 80 to 170 ms, once an engine, so each of a game's first twelve months carries that; after it a draw takes 0.1 ms. **Opening a save needs all twelve: about 1.3 seconds more for the first save an engine opens.** I recommend leaving it; the other course is to prove only the last months.
Not measured: the slowest first-year month of a game on the supplied data (yours to play).

## Checks
Types (config, sim, web) and eslint on what changed: clean. Results by file are in `s33-u2-handoff.md`, run on both units together; 22 inherited files were also run on unit 1 alone, all passing.
Node was 22.24, not the pinned 24.

## For the supplied-data games (the coordinator's)
Default game: counties struck a year near 299; its slowest first-year month; months 36 profit; the twin with `storms.drawn` false against the base.

## For the records
Decisions 1 to 8 above and M1 to M14; `SAVE_VERSION` and `RULE_VERSION` were **not** raised (the state has a new optional field `shocks`, new alerts, and new rules): raise both at landing. Disasters screen: one sentence replaced. New alert words are in `labels.ts`. README: `--shocks-example`.
