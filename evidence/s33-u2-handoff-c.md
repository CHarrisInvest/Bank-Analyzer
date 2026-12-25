# Stage 33, unit 2: the bank's own loans, property and offices — handoff (for the early review)

Branch `claude/phase-9-stage-33`; measured from a9a7ad6e. Read `s33-u1-handoff.md` first: the record, the draw and the off switch are there.

## Correction round, 25 December 2026 (the early review of c91cf601)
**B1. Loans of which others hold a part** (`shocks-parts.test.ts`, 6 tests). A credit the bank leads on an office building; the same with a part sold on by title, which is a titled part on real property; a part of a business loan the bank made alone; and SBA files with their covered part sold, pooled and one kept by itself. Each is struck in its month and followed to its end; what the holders are told is reckoned in the test in whole cents, once. A part of a loan made *alone* on real property could not be had: no bank of the invented county market took one, so the led credit's titled part stands for it. In the SBA bench the bank is in no county market, so the storm is handed to it by a mock of `bankDamage` alone; everything after that is the engine's.
The tenth in trouble has a test of its own (4,000 named loans). Both errors are in `errors.json` and seen caught. No code had to change for B1.

**B2. Interest missed is not all paid.** Checklist C2 says "interest missed = paid"; that is **not so**, and my first test hid it behind a wide band. A loan that has missed a payment pays one month's interest when it catches up, however many months it was behind (`curedInterest`, `back(1)`): the inherited rule, not changed here. So of all the interest struck loans miss, only the share that catches up in a month is ever paid (50% of real property loans, 55% to 60% of most others); your reckoning on the whole book gave 53%. The test is now exact on that: one month's interest for each cure, and the total missed and not paid. `shocks.json` now says so in words.

**Not blocking**
1. `given` is refused on a month whose journal holds `operations.storms`. Tested both ways. What is left of the limit in unit 1's default 1: a month in which storms struck only other banks' counties, or too lightly to cost the offices a cent.
2. A county whose offices are all shut keeps the convenience its offices had when open (`openWorth`), so the shock to satisfaction is the storm's one effect there. It moves nothing with storms off.
3. Tests and errors added for loans on securities and for a queued office's county.
4. The unreachable SBA branch in `damage.ts` is gone. The office alert speaks of clearing up only where an office shut.
5. The reason for the 3x late share no longer names a closed employer. Words only, two sentences: `shocks.json` is now sha256 e353d13d476a639715675e49cfcf00daeaab986286e20c904561a6c8214ada89. No figure changed.
6. Added to the defaults below as 9 to 11.

`errors.json` has 47 errors; one had to be reworded for the new check on `given`. The six new ones and that one were run on this code and are caught; the other 40 were caught on earlier commits and not run again.
Run on this code: all ten `shocks` files; `config/test/shocks`; and satisfaction, premises, customers, credit-game, sba, led-agent, loan-led-basis, loan-parts-live. All pass. Off = base to the last bit, again. Types and lint clean.

## Config
One block added to `macro/shocks.json`, **before any result of this unit was seen**: `offices`. File sha256 then a607b424…; now e353d13d… after the correction round's change of words. No figure has changed since either unit froze its own.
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

## One cause, once: every path, and the twin that shows it (M4; E1 as far as units 1 and 2 reach)
`shocks-once.test.ts` plays one storm (a tenth of the home county) with one part of it switched on at a time, each beside the same game without the storm. With every part off, the bank's ledger is the calm game's to the cent, then and four months on. The three that reach loans, added up one by one, come to what they are together, within the band the test names (0.9 to 1.25: they work on each other).

| Inherited figure | Moved by | Could count twice with | Why it does not, and the twin |
|---|---|---|---|
| Default odds (`losses.ts`, `standing` and the cycle) | lost jobs, through the county's unemployment; and less cover, through the model's shortfall term | each other | Two causes, two terms: `jobs` alone leaves collateral as it was, `collateral` alone leaves unemployment as it was |
| Loss on a default (`lossGivenCover`) | collateral alone | a named loan's `cover` | `cover` holds only how far its own collateral is from its cohort's (`shocks-credit`, C3) |
| Loans behind (`LATE`) | the struck share | the month's own misses and trouble | It is taken of what is still paying after them, and never of a loan already behind. `late` alone moves neither collateral nor charge-offs |
| Allowance | the three above, by the inherited model | an overlay | There is none. Rebuilt by hand in `shocks-credit`, C5 |
| Property in foreclosure and held | collateral, in its own place | prices (`conditions.growth`), a loss at sale | Growth is not touched by damage; written down once, nothing the month after |
| Other banks' loans behind | the struck share | their own default odds | Theirs read the nation's economy, not the county's |

Two paths remain that no twin can part, both small and inherited: the default odds, base operational losses and swings in county jobs were fitted to years that had storms in them, so a little of the average storm was in them already; and a county's lost jobs also lower its population and so its deposits (unit 1, default 5).

## A finding for the review: no reserve is held on a loan one payment behind
The inherited allowance holds nothing against a loan that has only missed a payment, since every one catches up (`chargeOffOdds`). In ordinary months that is about 1% of the allowance. After a storm it is much more, for two months:

| Destroyed at home | Not reserved, strike's month | A month later | Two months later |
|---|---|---|---|
| 1% | 3% of the allowance | 3% | 1%, as usual |
| 3% | 6% | 5% | 1%, as usual |
| 10% | 24% | 17% | 2% |

(An upper estimate, on the invented market.) The allowance still rises, but in a bad storm by less than it should. **It is left as it is in this stage**: the rule belongs to every game, and changing it here would break the proof that Stage 33 with storms off is the base to the cent.

**The owner's decision, 25 December 2026** (asked in this session's chat; “Handle as recommended”): loans one payment behind are to be reserved like paying ones, in every game, as a separate change with its own before and after comparison. The owner also asked whether now or later is better. The builder's advice: not in Stage 33, but directly after it lands and before Stage 34, whose long games with combined shocks should be measured on the corrected reserve. It moves every game with loans, so it needs its own re-pins, `RULE_VERSION`, and the fixed checks and calibrations run again. Which stage or commit carries it is the coordinator's to place. For OWNER_DECISIONS and STATUS at landing.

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
9. A named loan's `cover` is fixed on the day of the storm and drifts as prices move (the review: at 20% destroyed and prices then down 25%, a struck home loan loses 65.8% where 64.1% is right). Other course: keep the damage with the loan and reckon it each month.
10. A named loan's *odds* of default still follow its cohort's collateral, so one in an untouched county has odds 3% to 8% higher at 20% destroyed (the review's figures). This departs from M3; only its loss on a default is put right.
11. Named loans have their county by the number of the bank's offices when made, while the pool is struck by each county's share of the market's loans: the two need not agree.

## Seams for unit 3
`headOfficeShut(config, state, month)`; `work.stormLoss` (cents, the month's); credit stream entity 25 is taken (`STRUCK_LOANS`); `shutOffices` for anything that asks which offices are open.

## Which inherited tests and examples move
The same as unit 1: only `insurer-catastrophe.test.ts`, "leave the bank as it is with no storm at all", and the `storms` part of `--insurer-example`. Neither was edited.
Switched off = base to the last bit, run again on the final code of both units.

## Checks (Node 22.24, not the pinned 24)
Types: config, sim, web, clean. eslint on what changed: clean.
`shocks-once` (6) was added after the first handing-in, and `shocks-money` has 11.
New tests, all passing: `shocks-draw` 8, `shocks-money` 11, `shocks-industry` 4, `shocks-forecast` 4, `shocks-save` 2, `shocks-off` 2, `shocks-credit` 13, `shocks-offices` 6, `config/test/shocks` 2.
Inherited, on both units' final engine code: 36 files, three at a time. 33 passed. `insurer-catastrophe` fails as named above. Two files each lost one test to its time limit with others running beside it, and passed when run again alone:
- `economy-game`, ten years under each setting: 24.7 s alone of the 30 allowed (the base: 23.8 s).
- `insurer-support`, "pays its last claim, then its people once": 22.1 s of the 20 allowed; alone it passes in about 14 s, the same as the base. Only that test was run again, not its whole file.

Both were near their limits before this stage. Watch them on GitHub's machine; no limit was changed.
The 36: workouts, material, credit, credit-game, premises, incidents, satisfaction, game, bank, sba, customers, operations, agent-cards, save, economy-game, franchise, markets, loan-kernels, loan-parts-live, loan-player-live, loan-led-basis, led-agent, led-loans, led-recoveries, led-settlement, retained-runoff, -service, -journal and -delivery, syndication-held and -property, title-company-beside, insurer-support, insurer-catastrophe, and config's catalog and names.
Deliberate errors: the first 39 of `errors.json` were tried here and are caught. Four were not at first; each has a test now.
Probes: play seeds 0 and 1 (40 months each, 0 bad), pairs 3 of 40 and 0 of 40 (24 played, 0 bad), altered saves (45 fields, none opens).

## Answers to the coordinator's early look (run 51823161337, on 3c01af1c)
1. **`shocks-forecast`, "the money that is to leave leaves, once".** Unit 2 moved it, and the code is right. Its storm destroyed 5%, which now shuts the bank's one office for a month: the bank loses customers, stands under its business plan's cap, and so has room to grow that its twin, held at the cap, has not. The projection's first month showed that room (5.6 against 3.9 million in the game), not repeated storm money. Checked by putting the plan aside: the gap then rises once with the last month of aid (1.77 to 2.09 million) and falls every month after. The test now does so, with a storm just under what shuts an office, and is **stricter**: at most 1.3 times (it was 1.5), and falling in each of ten months.
2. **The three errors not caught**: each has a test, and all three were seen caught. "A held bank refuses aid" was misnamed: that line is a drawdown larger than what moves in a month. It has its own test, and a true B2 error (the room ignored) is added.
3. Listed above, unedited.
4. **Opening a save.** What had to be worked out took 1.88 s in all for the shipped odds; it now takes about 0.98 s, and proves the same (the draw is bit for bit what it was). It is already lazy: only the calendar months the record covers are built, so a game of three months pays for three, at about 80 ms each, and none is built again in play. What more could be had:
   | Course | Time | Proves |
   |---|---|---|
   | As it is | about 0.98 s once an engine, from the twelfth month of a game | everything |
   | Build one table a month in quiet moments before a load is asked for | the same work, unseen | everything; needs the host's help |
   | Only the months the record names | 0 to 0.98 s | less: a month cut out whole would open |
   | Only the bank's counties | little saved, since the draw needs every rate | less |

   I recommend leaving it. **The forecast:** with nothing on record its storm steps take 1 microsecond a month. In processor time, three runs each turn about: base 440, 499, 504 ms; this 512, 461, 520. The base's own runs differ by 15%, so this machine cannot tell them apart; there was nothing to take out.
5. The table above.

## Not done, and said so
No supplied-data game, calibration, whole suite or comparison of record. No browser test: the web change is three texts and two alert messages, checked by types and lint only.
The probes were each tried once here, briefly; the long runs are for GitHub. The order `close` on the last office is mostly refused in the probe's pairs, so that order is thinly covered there; `shocks-offices.test.ts` plays one.

## For the supplied-data games
The default game's months in which its county is struck: late loans, provision, office cost, and the quarter that ends in month 36 (`game.json`, `profit`). If a fixed check fails, the owner's rule applies: stop and show it.

## For the records
Defaults 1 to 8 and the `cover` rule; save and rule versions not raised (no new saved field in this unit; the rules differ).
CLAUDE's "found the hard way" may want: a test of a storm by hand puts a row in `state.shocks` for the month about to be played (`bin/shocks.ts`, `strike`), and such a game can be played but not loaded, since its record is not what the seed drew.
