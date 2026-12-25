# t1: Stage 31 (Title), money, tax, capital and what every reader says — candidate side/w31c, tree 984e4259

**VERDICT: FAIL.** One BLOCKING finding, in the break-even study (C5). The books, the tax and the reports are right to the cent in everything I played.
Neither the candidate nor the main tree was touched. Scripts and logs: `s31/t1/` (`run.sh SCRIPT ARGS`). One process at a time from the coordinator's order on.

## BLOCKING
**F1. The study's "bank's common costs" are a guess of $5,000 a month. Measured as the stages before measured them, they are $30,000 to $75,000, and the answer changes.**
- **Where:** `packages/sim/bin/title-company-study.ts:36-38` (`[0,5_000]`). The figure has no source, no rule and no reason, in `title-company.json` or in the script. The one test on it asks only that break-even be over eight files (`test/title-company-study.test.ts:16`).
- **Asked for:** C5, "break-even and ramp payback fully allocated"; C4, "both overhead methods; common costs as 9.28.39". 9.28.39 says the study shows what the line would carry "on the example's shares". Stages 28, 29 and 30 did so by revenue and by risk weight (9.28.39, 9.29.47, 9.30.40), and lesson 20 asks for months of a line at work. Here there is one flat sum and no method.
- **Reproduce:** `./run.sh share2.mts`. It uses the function Stages 28 and 29 used (`wouldShare`, `bin/capital-markets.ts:144`) on this stage's own example company, over its last 12 months, all at work, 13 to 15 files a month. My own sum of the same thing (`share.mts`) gives the same figures. Then `./run.sh study.mts`, my own worksheet, which agrees with the engine on all 72 cases at each cost.

| Common costs a month | Policies, base case: files to break even / earned back | Closings alone: files | Of 72 cases, in the files band | Payback never |
|---|---|---|---|---|
| None (accounts' own basis) | 8 / month 7 | 40 | 54 | 37 |
| **$5,000 (what the stage reports)** | **11 / month 8** | **49** | **48** | **47** |
| $30,278 by risk weight, one closer | 24 / month 73 | 146 | 0 | 61 |
| $32,767 by revenue, one closer | 25 / never | 163 | 0 | 63 |
| $72,262 by risk weight, the example's three closers | 49 / never | none up to 200 | 0 | 68 |
| $74,752 by revenue, the example's three closers | 54 / never | none up to 200 | 0 | 68 |

  (Closings alone: the example's own shares are $71,690 and $72,755, with the same result. Its base case is never earned back on any basis.)
- **How often:** always. It is in every run of `--title-example`, and it is the figure the handoff's row 16 and results would put in the records. No game money is wrong: the accounts charge the company nothing, as 9.28.39 allows.
- **Mend:** take the shares from the example's company at work by both methods, print both beside its own costs, and hold the results by a test. Say with how many closers they were measured, as that more than doubles them. The curve ends at 200 files, so closings alone then show "never" where the crossing lies further out (about 300): say so. Keep the misses and tune nothing. No engine line, config figure or saved field needs to change.
- The first review passed this row. It checked the sums on $5,000, not where the $5,000 came from.

## NON-BLOCKING
**F2. A partner's office shows one employee in the management accounts.** `businesses/profit.ts`, `capture`, `f.fte=closings.seats`: with a partner `seats` is 1 for its office, while payroll is nothing. Every month of a partner route. No money moves, since no common cost is charged to the row, but it weighs as a person in F1's sum ($30,017 and $32,399 a month for a partner). The mortgage desk counts nobody with a partner. Mend: 0 for a partner, or say it is the partner's.

## The money, reckoned again (`money.mts`, `struck.mts`)
The first review's script, read against the checklist, then extended with what it did not play. It works files, fees, premiums, mistakes, bills, tax by return, parent and group from the bank's loans and typed figures. I added runoff to the end, people and vendor paid off once, money sent home, refunds after the close, other states' licenses, a dividend at the ceiling and a cent over it, and tax that waits.

| Games | Months | Met |
|---|---|---|
| Policies, closings, partner, lift-out; six of the seven for a whole life | 294 | runoff to nothing left; ceiling to the cent, a cent over refused, the cent itself settled; April refunds of $12,565.84 and $1,800.48 after the final dividend, sent home on a second order |
| County markets, two states | 44 | one license fee paid by the company; 7 months with only part of the bank's loans in licensed states |
| Thin money, one closer, mistakes of twice the size | 342 | unpaid bills up to 24 months, runoffs held open by debts, a loss year that takes back tax already paid |
| Mistakes heaped on October and November | 170 | tax due with the cash gone, three months late in two of five games; refund in April; the insurer's money whole |

**20 games, 850 months, 0 cents of difference** in the company, the parent, the eliminations and the group. Each month was saved and loaded.
For the last row I raised the odds of a mistake in those two months while the game ran, to force a rare month. Tax that waits did not come up in the 8 other games where I counted it, nor in six of the builder's tax games.

**Reports** (`report.mts`): 26 months, a company, its conversion to a partner and the new company beside it, advances included. Month, quarter, year to date and trailing, by both methods: fees, cost, pretax, net, cash, files, capital (15% of a year's fees) and RAROC; group fees, cost and net against bank, parent and companies less what is internal; each company's own statement; "available" on the screen. 2,384 comparisons, 0 differ. The first review's script did not count differences in quarters, so these are new.

## Verdict per row (this part)
| Row | Verdict | Evidence |
|---|---|---|
| A5 | PASS | Own cash pays; advance, fee and repayment to the cent |
| B1–B5 | PASS | `money.mts`; cancelled files met with a mortgage desk (16). The bank refusing to fund was not forced |
| B6 | PASS | Reserve rolls; $10,000 or whole; paid after six months, or as cash allows. A cent either side of the deductible read, not played |
| B7 | PASS | Overflow goes outside; 2,344 files in the county game |
| C1 | PASS | Example run: result $127,860, $16,090, $30,035 over boom, rise and after; people stay through their lags |
| C2 | PASS | Above, year end, loss year and close included |
| C3 | PASS | Nothing between bank and company but the advance and its fee, eliminated |
| C4 | PASS for the accounts | Both methods, all four spans. The common-cost part of the study is F1 |
| C5 | **FAIL** | F1. On the costs it states, the sums are right: 0 of 72 differ. The study gives losses their full use, where 17 §1 allows 80% a year; I worked both ways and no payback month moves |
| D4 (money) | PASS | Severance and termination once; capital home only after discharge |
| D6 (money) | PASS | A nine-month forecast counts average mistakes ($408.73 on 14 files) and draws none |
| Valuation, view | PASS by reading and one example | Sums tie to the year's result; no buyer and no proceeds |

## Not covered
- The group's regulatory capital with the company in it: read only (it is taken by account), not worked again.
- Forecast beside a played month on the same economy: my script for it failed (its bank has no such economy) and I did not go on.
- Partner beside a mortgage desk: that seed's application was refused; the partner games ran without a desk.
- Change of owners and its limit on losses; a group with an insurer and corporations (t2).
- GitHub's results for this tree: `suite-k.log` was empty when I wrote this.

**FAIL**
