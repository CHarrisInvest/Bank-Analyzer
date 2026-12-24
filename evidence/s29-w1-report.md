# w1: whole-stage review of Stage 29, the money (candidate side/w29, tree s29/tree-d)

Everything of mine is in `s29/w1/`: `own.mts` (my reckoning of the company's books), `acct.mts`, `a1` to `a9.mts`, `r1.mts` (random play), `p1.mts` (pairs), `cat.mts` (storms), `study.py` (the study), `sh.mts` (shared costs), `run.sh`.
They run on `s29/w1/exp`, a copy of the candidate with three hooks so that I could write storms, failures and a rise of rates by hand (`insurer-catastrophe.ts`, `failuresOf`, `bondMarket`). The candidate itself was not touched.

## Verdict per row
| Row | Verdict | How it was tried |
|---|---|---|
| A4 | PASS | The formula and the surplus by my own sums at every close of every run below. The takeover to the cent with a storm in the formula: surplus 1,638,243,647 stands, 1,638,243,646 falls (70% of 2,340,348,067). The minimum at 0 and at -1 cent |
| A5 | PASS | The bank's ledger, capital, deposits and borrowings are the same for 30 months with and without an insurer, storms included. The advance: fee, collateral and repayment by hand. Orders over a tenth of the bank's capital are refused |
| B1 | PASS | Earned, unearned, refunds and policies in force by cohort, 0 cents |
| B2 | PASS | Reserves by month of claim, estimates wrong both ways, 0 cents |
| B3 | PASS | Office and team by hand each month, months with nothing written included |
| C1 | PASS | Borne at -1, 0 and +1 cent: 0, 0, 1 over the retention; 299,999,999, 300,000,000, 300,000,000 at the limit. Two storms in a month are two |
| C2 | PASS | A reinsurer that fails before, midway and late in its payments: what it owed is lost once, 0 cents out |
| C3 | PASS | Bought, marked after a rise of 3 points, sold early, interest, tax on the marks: 0 cents |
| D1 | PASS | 59 states on the shipped data: every county keeps its rate for each hazard to 1e-9, the average cost matches my sum to 1e-13, the months add up to the year. My own simulation of eight states meets the averages and the storm of a hundred years within its noise (Florida 8.90% and 65.2 against 8.77% and 64.8) |
| D2 | **FAIL** on finding 1; the rest passes | Support to the cent with and without the standing; nothing after a takeover; a company followed to the hand-over; the bank never moves |
| D3 | PASS | Every account of the group by my own sum of the books, each month beside an agency; HI 5.d.(4), 7.d and net income by month, quarter, year to date and trailing; separate return with the 80% limit; the group's CET1, Tier 2, total, RWA and ratios; ROE and RAROC on the required minimum |
| D4 | PASS | Same bank to the cent with other storms (102 months in three games). Nothing else reads the stream. The seam (`eventsOf`, `lossOf`) fits Stage 33 |
| E5 | **FAIL** on finding 2; own-cost study passes | `study.py` agrees on all 17 cases and all counts of the sweep on each basis. `allocate` charges an insurer nothing, as stated |
| E7 | PASS | No draw in a forecast or a given economy; the season's average net of cover within 0.2% of mine; packet and game the same; a company that falls inside 48 months is seen |

Random play with my own orders and seeds (`r1.mts`): 14 games, 780 bank-months, by build, lift-out and partner, storms, failing reinsurers, takeovers, runoffs and the group's agency; save, reload and packet each month, the group's capital by my sums each month, the company's books, statutory level and month of takeover at the end of each game: no fault.
Pairs of money orders (`p1.mts`) from seven saves, four of them a solvent company that cannot pay its claims: 268 accepted, 0 bad. A restart was never accepted there.
Not done by me: every test, types and lint (GitHub's); no `s29/suite-d.report` had arrived. No probe is left for GitHub.

Largest difference in any book: 0 cents, after I took over the engine's rounding of negative halves (it was one cent before, and mine).

## Findings
**1. BLOCKING. A parent cannot pay the claims of a solvent insurer that is winding down and short of cash.** `packages/sim/src/businesses/insurer.ts:92-94` (`shortfall`), units A and D.
The most it may pay in is the larger of the bills unpaid and what the minimum lacks. Claims due and unpaid (`work.late`) are in neither. Unit D took the state to be impossible: "A company that cannot pay a bill owes more than it has, so it is always its state's at that close" (`design.md:91`, d1-handoff "A consequence to know"). That is false where a reinsurer owes much and pays from the third month on.
Reproduce: `run.sh 110 a8.mts`. Retention $1M, limit $60M, a storm of $50M, runoff signed. At the close: surplus $12.2M against $5M required, claims due and unpaid $1,836,573, bills unpaid $181,950. An order for $181,950 is accepted and anything above it refused. A month later $11.2M is due and $320,903 is accepted. Without the holding company's standing nothing is accepted, since nothing is lacking.
The company does come through (`a3.mts`: claims paid from the fourth month on as the reinsurer pays back what was paid, and the books tie to the cent), and no save or check breaks (`p1.mts`). But 9.29.10 says "up to what it owes or lacks", D2 lets the parent add money, and no test holds this state. Whether support without the standing should reach these claims too is the owner's to say: his words stop at the legal minimum.
Also to correct with it: the news in a runoff says "New policies stop until capital is added" (`insurer-policies.ts`, `tell`).

**2. BLOCKING. The study's two shared-cost bases are measured on a company that has stopped.** `packages/sim/bin/insurer-disaster.ts:58,77` (`study(carried(covered.s,…))`), unit D.
`carried` averages the last twelve months of the example's covered company. It has one team, was suspended at month 54, and had about $1M of premium in four of those months and none in the last eight. Hence $116,690 by revenue and $116,666 by risk weight, nearly the same: there was no revenue to weigh.
Reproduce: `run.sh 250 sh.mts`, then `study.py`'s `case(shared=…)`. A company of the base case's size (two teams, $20.0M in force) beside a bank of the same bench would carry $165,738 to $179,612 by revenue and $126,439 to $134,761 by risk weight, by the same `wouldShare`.
| Base case | As published | With a working company's share |
|---|---|---|
| By revenue: breaks even at | 9,250 policies, $18.5M | at no size two teams can reach; the year at 10,000 is -$0.28M to -$0.44M |
| By risk weight | 9,250, $18.5M | 9,550 to 9,800, $19.1M to $19.6M |
The own-cost basis, which is what the accounts charge, is right and stays. The handoff says "on the example's small bank" but not that the company had closed its doors.

**3. NON-BLOCKING, record.** The false sentence of finding 1 in `design.md:91` and the d1 handoff must not reach the log. True: it holds without cover; with it, a company may leave claims unpaid for months with surplus over its minimum. In my worst case (limit $200M, storm $190M) $86M to $122M of claims stood unpaid for some months above a surplus of $8M to $12M.

**4. NON-BLOCKING, wording.** `packages/sim/src/businesses/selectors.ts:215`, unit D: "A company with one team covers its costs only when that team is full" is fixed text after a sentence that begins "On today's interest rates". By my study one team covers its costs at no size when bonds yield 3% or less, and at 4,450 of 5,000 policies at 7%.

**5. NON-BLOCKING, disclosure.** Storms that take under a quarter of a percent of a county's buildings are never drawn (`regional/model.ts`'s damaging events). In the shipped figures they are a median 8.2 points of property premium a year (up to 17), against 5.1 for the storms that are drawn. The d1 handoff says they are "in the usual claims"; `insurer.json`'s reasons for the 58% and the log should say so, with the size.

**6. NON-BLOCKING, record.** The premium a cover is priced on (unit C) was changed after a first print-out, and 9.29.27 and 9.29.36 do not say so. See below.

## The two judgments made after a first look
- **The premium a cover is priced on.** The change is one of mechanism: half way between premium in force and the most the company may cover, in place of what is in force. It does make cover cheaper for a growing company: a price at the least rate for the limit was multiplied as the company grew ($100,000 became $280,000), though the limit had not moved. The new rule is the more defensible one, no figure moved, no band or target was in sight, and the study does not read the basis. I accept it, if the log says it came after a result and which way it went.
- **The bands.** Written after a rough sum that put the base case near $12M; it came to $11.0M. The bands ($8 to $25M, 24 to 84 months) are wide, rest on like companies, and the misses are kept: 75 of 162 cases a group size miss the first and 105 the second. The config's "not by any sum of this study" is true to the letter; the log should carry the handoff's disclosure. I accept them.

## The misses, by my own sweep (own costs, 162 cases a group size)
No break-even 63: 45 cheap (18 ordinary, 27 adverse), 15 at standard rates (one team in the adverse market or under exposed storms, two teams under both), 3 dear with one team under both. The causes given are the true ones: a tenth off the price for the same claims, and one team's 5,000 policies against three officers. The three group sizes give the same results, since $20M spare is enough for any case, so they test nothing beyond the smallest.

## Verdict
**FAIL**, on findings 1 and 2. Both are small and contained: one term in `shortfall` with a test of the state, and the study's two shares measured on a company at work (with the handoff's table and the log after it).
