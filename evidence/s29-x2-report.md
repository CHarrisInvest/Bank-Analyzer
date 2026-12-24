# x2: full review after correction round 2 — authority, lifecycle, saves, premium pool, who decides, config, tests (candidate side/w29c, tree s29/tree-f)

**VERDICT: FAIL.** Two BLOCKING findings. Finding 1 stops the game in the course of an ordinary, solvent company. Finding 2 lets money past one of the owner's three blocks at settlement.
Scripts and logs: `s29/x2/` (`run.sh SECONDS SCRIPT ARGS` runs on the untouched candidate, `runx.sh` on `x2/exp`, a copy whose one change lets a script write the storms by hand, as the stage's own tests do with `vi.mock`). The candidate and the main tree were not touched.
`s29/suite-f.log` was still empty when I ended: no row below rests on GitHub's run of this tree. Paths are under `denovo/packages/sim`.

## BLOCKING
**1. The game stops, and its saves are lost, when the quarter's tax falls due while a solvent insurer's cash is out on claims.** `src/businesses/settle.ts:448` (`stage` pays a subsidiary's tax whatever cash it has); `src/bank/tax.ts:171`; `src/businesses/insurer-policies.ts` `cashFor` (claims take all the cash there is before the month's tax is known); check at `entity-validation.ts` (cash under nothing). Rows D2, E4, E8, F1; long games.
A company with cover meets a storm bigger than its cash and inside its cover. The reinsurer pays from the third month on, so for two to three closes its cash goes to nothing while premium is still earned and taxed. If a quarter's payment (month divisible by 3) falls in those months, the tax is paid with cash it has not got, cash goes below zero, and the monthly check fails: "Invalid subsidiary books, authority or settlement".
It is the same fault that round 2 found and mended at the hand-over alone ("tax grew past its cash", `estateOf`). Every company still at work, or in an ordinary runoff, has it.
Reproduce: `x2/tax-crash.test.ts`, put beside the stage's tests (log `tax-crash.log`, `tax-crash.out`). A partner's company at work, dear price, cover $0.3M to $60M, one storm of $58M in month 55, nothing else ordered:
| Month opens | Cash | Tax owed | Claims late | Over its minimum | Taken over |
|---|---|---|---|---|---|
| 56 | $3,636,074 | $33,994 | 0 | $11.5M | no |
| 57 | $33,994 | $107,351 | $6,522,241 | $11.7M | no |
| 57 closes | **-$73,357** | | | $11.7M | game stopped |
With the monthly checks off, as in a shipped build, the game plays on and the company recovers ($3.5M in month 58, $19.8M in 59), but **every save from month 57 on is refused**: 57, 58, 59 and 60 tried.
`tax3.mts partner premium .3`: storms in months 54 to 61, with and without a runoff signed: 5 of 16 games stop (54 runoff; 55 and 61 both ways). In `tax2.mts` (storms in months 40 to 52) and `tax.mts` none stops, but tax stands over cash for one to three closes running in most of them: only the calendar saves them.
Honest limit: the storm is written by hand. In some 150 games with drawn storms on my shores (`nat*.mts`) I did not meet it: there the storms came before the company had a taxable year, or took it over.
Repair: not one line. I tried leaving the tax unpaid until there is cash (one condition in `stage`): cash then stays at $33,994, but the check of the books refuses that close too, so engine and check must change together (tax carried to the next payment, or paid as far as cash goes, and set aside first from what comes in). It needs a test of a live company and one in runoff through a quarter's payment, saved each month.

**2. Support is paid in although the bank is undercapitalized by the settlement's own measure.** `src/businesses/settle.ts:276` (`safe`: `relief || (cap.wellCapitalized && ...)`). Rows A3, D2, E2; the owner's answer of 24 December ("block ... in all three cases").
At settlement the engine measures the bank on the month's books, before and after the money (`trial`), and for every other order it refuses what that finds. With `relief` it drops the measure whole, where the owner's rule drops it only down to "adequately capitalized". `restrictionsOf`, the one bar left, still shows the last close.
So a bank whose own month takes it under is let through, and **the same order with the standing intact is refused** ("Pre-action capital or supervisory restriction"). Losing the standing loosens the gate.
Reproduce: `run.sh 100 sup.mts` (`sup.log`), an order for exactly what is lacking, $257,190, and a loss at the bank in the open month, booked as `insurer-support.test.ts` books it:
| Signed while | Loss in the month | The bank closes the month | Money |
|---|---|---|---|
| standing lost by its CRA record, bank well capitalized | $22M / $23M / $27M | adequately / under- / critically undercapitalized | **settles in all three**; only the first may |
| bank adequately capitalized | $0.5M / $1M / $2M / $10M | adequately / under- / significantly / critically undercapitalized | **settles in all four**; only the first may |
| standing lost by its examiners' rating | $23M, $27M | under-, critically undercapitalized | **settles** |
| standing intact | $23M, $27M | under-, critically undercapitalized | refused |
The round's test of "signed before ... and would settle after" sets last month's capital by hand, so it never reaches this.
Repair, tried in my copy: with `relief`, ask that `cap.category` is `wellCapitalized` or `adequatelyCapitalized` (one line). All the wrong ones above are then refused, all the right ones settle, and `insurer-support` passes (52 of 52). It needs a test with the loss in the open month.

## NON-BLOCKING
3. Nothing tests that an order to restart is refused while a bill is unpaid (`lifecycle.ts:165`). Without the line the order is taken and the next lock suspends the company again, so no policy could be written: a refusal the player should see, no more. (See "Lines broken".)
4. Records: row 9.29.41 of the decisions still gives the text before the owner's last answer ("the bank's own capital included, does not stop it"). The records' agent has it.
5. `finding` in a past month of a company in runoff loads either way. The builder's probe names it and the reason is true: no save keeps the bank's compliance of a past month.

## Rows
| Row | Verdict | My evidence |
|---|---|---|
| A1, A2 | PASS | The gates read against 12 §3 row 31 and the stage's tests; not tried again by me beyond this: a license good to its last month and not one longer; formation short of its setup refused (broken lines caught) |
| A3 | **FAIL**, finding 2 | At signing the rule is right: nine causes alone and in all pairs (45 cases): refused under a consent order and for every category under adequate, whichever came first; taken for CRA, rating, formal agreement, slipped to adequate; a cent more always refused; no advance, dividend, setup, restart or launch goes through with it. Standing intact: refused under each block |
| B4 | PASS | `long.mts`, `quiet.mts`: 15 games, some 1,600 months: each county's policies and the agencies' never over its pool, one size for a county, the agency's register equals the company's cohorts to the cent in the three games where it was appointed |
| B5 | PASS | Room, waiting and price: read against the design; the broken lines on price and on a department head's level are caught |
| C4 | PASS | Cover signed by hand only, in every mode; a year and no longer; signed with an end it stands |
| E1, E3 | PASS | Build, Lift-out and Partner opened and played to their ends; Buy, schema and example by the stage's tests, read only |
| E2 | **FAIL**, finding 2 | The settlement's pro forma is not read for support. The rest passes |
| E4 | **FAIL**, finding 1 | Conversion with both companies alive and the old one hit 0 to 8 months later (`conv.mts`, 7 games): ends once, the month after the takeover, the new one unhurt |
| E6 | PASS | The three modes: a rule one step, a department head to the dearest and no lower than twice the level; mode follows staffing; none signs cover, money or an end |
| E8 | **FAIL**, finding 1: saves of a good game are refused | Otherwise: each month of every long game saved, loaded and played on identically, packets too. `altx.mts` (Partner, ended by its state and closed, 434 changes of last, middle and one but last rows, `places` absent as nobody was covered): only `finding` loads |
| F1 | **FAIL**, finding 1: an invariant fails in play | No `Math.random`, `Date.now`, `**`, `Math.pow/exp/log` in the insurer's files; figures in config with reasons; no company named |
| F2 | PASS | Nothing of the stage runs without an insurer (`business.ts` asks first at each step; saves too). The four Stage 28 hashes return without the eleven accounts, by my run on this tree: c62f3c57eb6ef05e, a6519f3edd973694, babd537e526ea01c, 53a984cba11f6664 (`hash.mts`) |
| F3 | PASS | Inherited tests changed only in the save-version lines and by wrapping old pins in `beforeInsurance`; every old pin is still asserted. The accounts stand before the capital markets desks' |
| F4 | PASS | No gate beyond 12 §3 row 31 and the owner's answers: three times surplus is a mark by hand; action levels warn |
| F5 | Not due | No timing done |

- **Two orders in one patch** (`sup2.mts`): support twice, in halves, with an advance, with the agency's money before or after it: refused when the standing is lost; with it intact the ordinary rules hold. A second patch in the month is refused.
- **The assertion rewritten in `insurer-stress.test.ts:185`**: right. The old one ("what is short stays short") asserted the fault. The new one gives the lack, $190,000, and the sum of the hand-over to the cent.

## Lines broken (eighteen of my own, none in `errors.json`; `mine.json`, `mine.log`)
Caught, 14: license a month longer, formed without its setup, dividend down to the minimum, agency told a share while the company is shut, two sizes of one county, one name for two companies, cover signed with the end lost, no severance, another market in a save, a rule going to the dearest, a department head down to the minimum, an advance's fee under the minimum, staffing's mode not followed, other insurers' policies counted free.
Three lived at first because I named the wrong test files, and are caught by the right ones (`mine2.log`): hired in a freeze and money while a license runs out (`insurer-first-months`), a bank's own agency appointed (`insurer-ends`).
One lives against seven files (authority, guards, stress, ends, support, first-months, catastrophe): restart with a bill unpaid (finding 3).

## Not done
No whole suite, no broad pairs, no timing (GitHub's and the coordinator's). `altx.mts` for Build ran out of its time and gives nothing. A company at work was not altered field by field here.
