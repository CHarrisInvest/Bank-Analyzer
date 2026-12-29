# Review, second half: money, capital, saves, long histories

**Verdict: FAIL, on two points that are small to mend.** The money and the capital are right. Finding 1 is one line of code and one moved check. Finding 2 is text, and the W13 the checklist asks for.

Copy read: `S/side/rev2` (untouched). Own copies: `S/work/rev2/brk` (joined version, broken and restored) and `S/work/rev2/base` (the eight engine files as at a1ee7088).
A first round of breaks overlapped on one tree when the shell moved it to the background. It is void (`void/`) and was run again one at a time.

## Findings

**1. BLOCKING. Correspondent banking: a save that opened before no longer plays on to the same bits, its page still tells a limit under nothing, and no test holds the change.**
`packages/sim/src/businesses/correspondent.ts:79`; `correspondent-view.ts:79`; `test/capital-under-nothing.test.ts`, the block "No page tells a limit under nothing".
- `interbankInputs` has `single: z.int()` and `aggregate: z.int()`, so the build before wrote negative limits here and its saves open. The mend changes what is *saved*, not only what is shown.
- Shown by `olds.ts`: a bank with this desk, total capital -$4.6M, saved by the base build in month 60 (`cor-neg.save`). Both builds open it with hash `26edba071bfd679f`. One month on, base `70430e378d0119d5`, joined `2bfddc441abc53d6`; the limits are -$459,270 and -$3.44M against 0 and 0. Capital, equity, assets, clients and loans are equal in all four months played: no cent and no decision differs.
- Opened in the joined version, that save's page still reads `single -45244690, aggregate -339335172`.
- The new test passes with the mend of this file taken out (14 of 14). It reads the page right after the loss, when the desk's last close was still reckoned on the capital before. With the block moved behind `goesOn` it fails without the mend and passes with it.
- So `record-B.md` is wrong where it says that a limit moves only where no save opened before, that both pages now say nothing, and that the test holds it.
- Ways out: put the floor in `correspondent-view.ts` and leave the lock as it was (then every save that opened plays on to the last bit, and old months read right), and move the block of the test. Or keep it and say so in the record.

**2. BLOCKING, text. The record says that no engine file changed. Eight did.**
`docs/spec/phase_9_acceptance.md:5, 26, 41, 63`; `STATUS.md:733`; the log's "Built" and W13 lines (`24_...md:14371`); `denovo/README.md:9258`. "It ran no calibration layer, since no engine file differs" and "W13: not run, no second version to time" rest on it.
S2 of the frozen checklist asks for three pairs against a1ee7088: run them, or say why not. "So every figure played on the base is a figure of the game as it stands" needs its reason: point 1 below, and the strategies and panel being played again.

**3. Not blocking. The new reckoning does not see a cent of the participants' money kept.**
`bin/own-books.ts`, `credits`. Break: `syndications.remitted` pays out a cent less and books it as fee income. All 8 tests of `parted-loans-all-shocks` pass, with the engine's invariants on or off, as cash and income both move. It is held elsewhere: `long-play.ts` says BAD from month 26, and 17 of 177 tests in the `syndication*` files fail. The test holds the others' share of the *balance* only. Compare the ledger's remittance there too, or say so.

**4. Not blocking. "Without the mend four of the 14 fail" (`record-B.md`, `handoff.md`):** on the base engine five fail. The fifth is "thirteen companies", by the swaps page.

**5. Not blocking. B3, "a save opens and goes on, each month (shocks)":** in a month whose shock is set by hand, the twin is a copy in memory and not a save (`long-play.ts`, `byHand`). The script says so, the record does not.

**6. Not blocking. B4, item 15:** the coast games' forecasts (222 and 235 ms at year 20, 276 and 288 at year 10) are over the 150 allowed. The record gives year 20's figures, but not that they are over.

**7. For information.** One older browser test changed besides the export named: `e2e/recovery.spec.ts` now looks for ", this game", as the mended label reads. It is no looser. `e2e/tour.ts` visits more pages.

## 1. The mend of B-1

- **From 10 and 12.** 10 closes a bank at tangible equity of nothing or less, or after three critical months. Total capital can be under nothing before that, as holdings in financial companies come off it. A share of it is then a limit of nothing: nobody new, nothing renewed, what is owed runs. That is what the code does.
- **Old saves of the three desks.** `ndfi`, `abl` and `warehouse` ask for a count, and any capital under nothing gives a floor of -1 cent or less, so no save with such a month opened before. By reading, the formula is the same from nothing up. By play, four groups of 38 lines formed and saved by the base engine and played 12 months by both: 13 of 13 hashes equal in each (`eighteen.test.ts`, `grp.txt`). A correspondent save at positive capital: equal for four months.
- **In a player's build** (invariants off), `negative-capital.mts` on the joined version: all four desks play on and the save opens.
- **Extremes** (`extreme.test.ts`): 42 lines in five groups, tangible equity of 1 cent, $0.6M and $3.5M, by hand, by department heads and by policy, up to five more months. Each month saved, loaded, forecast whole and from the packet, with some 40 read models and every business's page read. 15 of 15 games: no invariant, no different hash, no different packet, no NaN. In 11 the bank was closed within those months. The new reckoning found only negative cash in a bank's last month, after losses I had put in by hand.
- **Cents and signs.** `Math.max(0, -0)` is +0, and JSON writes both as 0, so `inputCheck` cannot differ. 1, 0 and -1 cents are tested.
- **Elsewhere.** I followed every use of `totalCapital`, `tier1` and `tangibleEquity` in `src`. The lending limits, affiliates' room, welfare limit, CRA, partners' oversight and growth gate have floors of their own; swaps, underwriters, syndications and leasing keep or compare a signed figure, which their checks allow. The same fault stands nowhere else.
- **Not shown:** a holding company or a company with capital of its own under nothing. A loss put into the holding company's books by hand is refused as inconsistent; I did not try one in a company's, and found no way to play to either.

## 2. New tests and tools

34 tests, 93 s with one worker (56% in tests); ESLint and types clean. 17 breaks, one at a time (`mutate.py`, `m-on.txt`):

| Break | Test | Seen |
|---|---|---|
| Floor out of ndfi; out of abl and its check; sign dropped in warehouse and its check; ndfi's check alone old; swaps page | capital-under-nothing | yes, 5 of 5 |
| Floor out of correspondent | capital-under-nothing | **no** (1) |
| Storm repairs booked twice; everyday losses and fraud twice | parted-loans | yes, also with invariants off |
| An insurer's claims booked twice | parted-loans | yes; with invariants off by the new reckoning itself |
| An owner takes up $1 more; the elimination of a company's equity dropped | parted-loans | yes, but the engine's own checks stop it first |
| A cent of the participants' money kept | parted-loans | **no** (3) |
| The insurer's commission to the group's agency not eliminated | parted-loans | no. That game signs no such appointment, so the break probably did nothing there |
| A rule hires past the player's most; closes a business; raises a desk's bounds; a desk missing from the digest | reserved-acts | yes, 4 of 4 |

`own-books.ts` calls no total or invariant of the engine; it reads `engine.statements` only to compare. Sums over both sides of an entry between two companies are outside what it can see.

## 3. Unit B

- **Raw outputs:** 15 games, 0 BAD, 14 to their end, `packets-1` closed in month 542. Every figure of the record I set beside them agrees: items 15, 21 (42 missed payments = 2+5+5+6+6+13+5), 45 (months 72, 120, 139, 143), 60 (7, 17, 21 credit years) and 94 (182, 191, 224; months 100, 79, 61), and the coast games.
- **Played again on the joined version:** `insurers-1`, `shocks-1`, `shocks-3`, `processor-2`, `economy-1` and `packets-1`, all the same as GitHub's logs to the line, times left out (`replay/sum.txt`). So the mend moves none of them. `desk`, `coast` and the rest were not played again.
- **What struck** (`struck.mts`, four seeds): 324 months, 26 storms, 18 runs, 9 recessions, 5 frauds, 11 orders, 4 banks, 5 branches, 11 suppliers, 0 faults. As recorded.
- **Year 50:** `economy-600.txt` and `kept-1.txt` show 600 months, 0 BAD, 0 and 21 credit years, and the record names them as replacements played here. Why `packets-1` closed is borne out: 1.9%, 1.6% and 1.3% of tangible equity in its last three months.
- **B-2** is told rightly: `loan-attempt.ts` copies the game and plays the month again for each round, and `hasLoanDesk` is true wherever a desk is not over. The panel's 1.1 s a month is 8,260 s over 7,200 months.
- **106:** two insurers at once are refused (`line-history.ts:49`), as told. All shocks in one month are in the test. The rest is suspended for long stretches, as told.
- **B5:** `save`, `economy-game` and `correspondent`: 49 pass, no pin moved. I read the two backtests' results and did not run them.

## 4. Units D and E, by a script of my own (`de.py`, `d2.py`, `e.py`)

- **D.** All 60 years, not ten: 1,440 checks, 0 off (net, pretax, provision, interest, expense, monthly reserve rolls, charge-offs, return, margin, efficiency). Net, provision, deposit cost, year-five return and efficiency agree with the table for all six.
- **Causes, five of five:** Growth's years nine and ten are $3.41M of $3.51M, interest -2.59 and -4.69, held 5, 7 and 5; its lending in month 92 falls from $12.95M to $1.88M. Commercial's year eight takes $1.44M more provision. Its $0.5M moves from year four to five, 1.81% to 2.25%. Manual makes no loan in month 117, against $8.5M. Consumer loses $0.73M in the last year, and storms give it and Conservative $73,000 and $62,000 of interest in year five.
- **E.** All 30 seeds: openings less closures, provision, return and margin tie in 600 years. Net income tied on seeds 1, 13 and 16, once the gain on a failed bank bought cheaply is counted in three years (seed 13 year 20, seed 16 years 12 and 13).
- **Gates:** quiet years 336, mean 1.101; 58 mild recessions, most 5; 15 moderate, most 17; largest gap 2.4 points. Severe 253, 97, 85, 65, 1. 141 years over 1.5%, 5 of them over 4.2%, none under. 1,400 closures, $29.35B. The log's hash is the one recorded.

## 5. Rules

No config, budget, pin, tolerance, timeout, schema, `SAVE_VERSION`, snapshot, lock file or built data changed. No unit test that was there is changed. The new files name only invented banks and companies, and no model or tool.
