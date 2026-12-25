# Stage 33, unit 1: checkpoint where the builder stopped (25 December 2026)

Stopped on the coordinator's word: units 1 and 2 are built in a new session on another machine. **No engine code exists.** Only the config was written. No test was run, no game played, no timing taken, no result seen.
"Read" means I read the code. "(I)" means I infer it and nothing has run. Paths are under `denovo/packages/sim/src` unless said. Lines are of the copy `side/s33`.

## 1. Files started, and their state
| File | State |
|---|---|
| `denovo/packages/config/data/macro/shocks.json` (new) | Complete for unit 1. sha256 `f705f9dfa73d62ae112417e5913741266a4f15b823d1a24d75edb25264dd08c4` |
| `denovo/packages/config/src/shocks.ts` (new) | Strict Zod schema, `shocksConfig`, type `ShocksConfig` |
| `denovo/packages/config/src/bank.ts` | Import, `BankConfig.shocks`, `bankConfig.shocks` |
| `denovo/packages/config/src/index.ts` | One export line |

`tsc --noEmit -p packages/config` exits 0. No config test yet, no eslint run. `packages/sim` was not typechecked after the change.
Copies in case `side/` is lost: `s33/shocks.json` and `s33/shocks.ts`. `s33/u1-handoff.md` holds only the hash line.
The file was written twice before any result: the first (sha256 52941804…) had one clumsy sentence in a source text. No figure differs.

## 2. Figures settled in shocks.json
The checklist's silent figures are taken as they stand (reasons in the file). What I had to choose beyond them:
- **Aid in equal monthly parts**: a ninth in each of months 1–9, a twenty-seventh out in each of 10–36. The strike's month is 0. No source says how it is bunched.
- **Segments**: consumerTransaction, consumerSavings, smallBusiness. Left out: consumerTime (money about to be spent), commercial, publicFunds, highBalanceWealth.
- **Rebuilding by market**: homeEquity 0.35, construction1to4 0.25, landDevelopment 0.15, ci 0.20, leases 0.05 (60% homes, 40% business). Equal parts over months 3–36.
- **Caps on jobs, income and late loans** hold for all the month's storms in a county together, not for each.
- **`late.realProperty`**: the products' `collateral` names that are land and buildings, farmland included. Meant for unit 2's collateral as well.
- **`storms.drawn`** is the proof switch. Unit 3 adds its own; the schema is strict, so units 2 and 3 change this file and its hash.
- Read from `insurer.json`, not repeated: 140, 0.6, `reach`, and `policies.mix.property` 0.45.

## 3. Found, and not in the design or the checklist
1. **An inherited test will fail (I, strongly).** `test/insurer-catastrophe.test.ts` (about lines 28–40) draws again from the insurer's own counties and expects the same storms. Design says its nation is those three counties. It is not: `test/markets-fixture.ts` puts counties 0 and 1 in CA and 2 in NV, so the insurer has two counties and the nation three. The draw then differs. Report it, do not edit it. A2's "nation is its state" needs a fixture with all three counties in one state.
2. **Leaving the jolt out of loan growth in the storm month alone is wrong.** Income's county term is a `deviation` (`regional/step.ts` own term, 12 × (now − before)), so its fade gives positive growth every later month. If the dip is excluded and the rebound is not, lending gains what was never lost. Take the storm's part out of every month: for a strike of size j, k months ago, −12·j·(p^k − p^(k−1)), and −12·j at k = 0, with p the shipped 0.9258. The same filter is needed where `game/loop.ts` 600–606 (`countyGrowth`) feeds `scoutCounty`. When the row expires after month 36, 0.9258^36 ≈ 6% of j is still to come back and enters growth; note it.
3. **Unemployment moves population**, 0.3 points a year for each point of excess (`regional/step.ts`, population loop), and population moves `growth.deposits` by half. So the jolt does reach `DM.growth` a little (at the 5-point cap about −0.75% a year), and a forecast holds it still. I meant to leave it and say so.
4. **The insurer's law does not change** when the nation is drawn (I, by reading `strikesOf`): its wide strikes are nested by level around a center, so what falls on a state's counties has the same rates with or without the counties outside. `expectedOf` and `worstAt` can stay on the state's counties. Worth a test. Only the draw changes.
5. **Memory.** `strikesFor` for 3,241 counties × 8 hazards × 12 months would keep very many small objects, and its key joins the county list each call. My plan: flat arrays for each calendar month (cumulative rates, start and size into one list of counties, hazard; least damage by hazard × county), built when first met. Keep `strikesOf`'s order (a hazard's single strikes in county order, then its joint ones by center, then size) so that the draw is bit for bit `eventsOf(strikesOf(all))`; test that equality.
6. **The proof on load costs table builds.** Redrawing up to 37 months needs all 12 calendar months' tables, also in the worker that opens a forecast packet. Time one build first; then decide whether packets are proved by drawing or by shape alone.
7. **Months on a given economy must be marked.** `playAlong` draws none, and a save after it is loaded by existing tests. Without a mark the proof would refuse a good save. Plan: `state.shocks.given: number[]`, written only where the month's law has some strike. Limit: a save altered to drop rows and add marks would pass; nothing else in the state proves the month. The mark also changes the state hash of a replay on data with hazards, though not its figures (F3 needs that said).
8. **`value` can be proved exactly** if it grows with a national series: `macro.history` holds 240 months. Plan: `round(140 × 0.45 × poolInsurance × disposableIncome(month) / disposableIncome(start))`. The start comes from `assets.macro.values.disposableIncome`; the catalog does not hold it, so `decodeSave` needs it passed in (only `game/loop.ts` calls it, twice). The county's own income would match the insurer's pool better but cannot be proved after 12 months. An insurer's own pool still grows by its county's income: a small difference in growth, not in the 140.
9. **Aid is large against deposits.** From the shipped inputs, buildings come to 3.95 times deposits in the median county (p10 2.5, p90 6.4, p99 12.7), and aid is 0.6 × 0.5 + 0.1 = 40% of damage. A wholly destroyed county therefore takes in about 1.6 times its deposits and then loses about 6% of the original a month. Contraction (`markets/guest.ts`) will be used in earnest. Cap a month's outflow at what the segments hold. Two counties have no deposits and get none.
10. **Growth applies to aid while it is there** (05 §3.1's own formula), so flows in equal flows out, but the balance does not end at exactly nothing.
11. **Rebuilding is lost where a market has no lender** (2–8 counties by market in the shipped data). In `marketsFixture` only mortgage, ci, auto, card, creOffice and multifamily have stock, so of the five rebuilding markets only `ci` moves unless the fixture's stock is changed in the test.
12. **Service pools** (`businesses/clearing.ts` 358) and the insurer's pool (`insurer-policies.ts` 236) also read income growth. They see dip and rebound alike, and a forecast has growth 0, so no trap; I meant to leave them.
13. **A loan month may run twice** (`game/loan-attempt.ts`, retry on a copy). The generator is derived, so the draw repeats exactly, but a counter may read 2 and nothing may be appended to a shared array in place.
14. `loan-transfers.ts` 492 wraps `LoanClearing.clear`: a new argument must go through it too. The other banks' traded titles are outside `industry.late`, so they are not struck by M8's shares.

## 4. How I meant to build it
- `shocks/disasters.ts`: a model on `EngineParts` (optional field; null when the switch is off or there is no regional data, which keeps the base's path), with buildings by county, the monthly tables, the draw and pure schedules. `state.shocks = {struck, given?}`, deleted when empty.
- Draw in `month/economy.ts` after `stepNational` and before `stepRegional`, when `ctx.mode === 'stochastic' && !work.driven`, into `work.storms`. A row stays through offset 36, so a save holds at most 37 months.
- Insurer: pass `work.storms` beside the existing `events` thunk (`month/business.ts` 99); `stormsOf` uses it when present and otherwise draws as today. Counties outside its state give `exposed[-1] ?? 0`, cost nothing, and take no estimate draw.
- `stepRegional(…, jolt)`: skip the addition where there is none, so that untouched counties keep their bits.
- Clearing: sparse maps by county for aid by segment and rebuilding by market, as own arguments. In the deposit clearing the aid joins `grown`, `inMotion`, `contraction`, `guestDepositGain` and the `inMotion` inside `guestDepositPull`. Rebuilding is added after `* season`. `projectGuest` takes the same two and also moves the other holders' fields by their part.
- Aid splits by `state.markets.segments` in the game and by `DM.total` plus the bank's own balance in a forecast.
- Other banks: `IndustryCreditEnv.struck` (bank × book share of paying loans), worked from local loans and `remoteShare × loanRemote` as the month opens, applied in `industry/credit.ts` to what is left of `performing` after the month's ordinary late loans: a tenth to `troubled`, the rest to `missed`.
- `forecastState`: filter rows to the bank's counties and those of queued offices before `structuredClone`.
- Alert `disasterStruck` for the bank's counties; it needs its words in `apps/web/src/labels.ts` `alertText`.
- Save version 115 and rule 58 in this copy (now 114 and 57; 116 and 59 stand reserved for landing).

## 5. Seams for units 2 and 3
Meant names: `work.storms`; `state.shocks.struck`; `ownersShare(config)` = 1 − `insurer.catastrophe.insured`, the one figure for owners; `damageIn(shocks, month)` by county, the one place to ask what struck a county; the late shares by county and by real property or other. None is written.

## 6. Not done
All of steps 2 to 6 of the orders except this config: engine, save, selectors, `--shocks-example`, tests, probes, timing, the sentence in `Disasters.tsx` 162, and the comment "Nothing strikes yet" above `disasterTable` in `regional/selectors.ts`. Nothing met so far is the owner's to decide.
