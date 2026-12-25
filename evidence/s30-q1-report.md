# Stage 30, reviewer q1: money, tax, capital, study (tree f2005aad, unchanged after the runs)

**FAIL on one finding (F1, unit a): two readers of the loans leave out part of the new balances. It moves no cash, tax, capital or decision.** Every book, the return, capital, the desks' tax, valuations and the study came out to the cent.

## What was run (all in `s30/q1/`; nothing in the candidate edited; suite-c not repeated: 4,328 tests, 0 failed)
| Script | What it reckons for itself | Result |
|---|---|---|
| `play.mts` + `reckon.py` | 27 played games, 2,582 months, about 243,000 comparisons (some 5,500 of them compare a figure with itself and prove nothing). Holdings are followed from signing to their end by the script's own state, never the engine's last book. 17 games of the bank alone, 10 of bank, both corporations, parent and group. Invariants on, saved and loaded each fourth month and each January | 0 differences |
| of these | 16 loss years ending in December, 14 with credits carried; taking back in a year without tax 9 times in 5 games; 4 changes of owners; 3 conversions; 7 runoffs of the bank's desk; a new desk opened after the old closed for good; corporations' bills waiting in 38 months; funds to their natural end at exactly zero | |
| `val.py` | Net, revenue, indication, adverse indication, each share's value left and at risk: 2,624 valuations in 21 games | 0 |
| `study.py` + `study.mts` | Shared costs from raw facts; a dollar in each fund by survival factors; 57 cases on three bases | 0 |
| `late.mts` | Late loans in the credit and capital screens, the lending rule, the stress; the paid level beside holdings, 24 cases | 303 checks, 0; and F1 |
| `bring.mts` | What an owner may bring, from the last close's ledger | 42 whole sums settled, a cent over refused each time |
| `alt.mts` | Every figure beside three closes and in the credit books altered | None loads |
| `plain.mts` | 3 banks with no fund, 54 months and a forecast, here and at 204a2564, the paid level at 2 | 134,320 values, none differs |
| `paper.mts` | Papers at each edge | 148, 0 |
Odds of failure were raised in the played games so that rare months come; pay was lowered so that there is tax. The loss years come from the player's own orders (deposit rates, marketing).

## Verdict by row
| Row | Verdict |
|---|---|
| A4 (money brought) | PASS. The whole of what was lacking at the last close settles, bank's and holding company's, suspended and winding down |
| A5, A6 | PASS on the books: draws, level principal, 30 and 60 days, write-down, workout, insured part, claim, maturity, allowance, provision |
| A7 | **FAIL, F1.** Every other reader passes: ledger, assets, risk weights at both levels, statements by month, quarter, year to date and trailing (30,000 sums), 30 and 60 days late, under loans, past due and commitments on the capital screen, the lending rule's share by hand, the stress at 30% of late loans |
| B1 | PASS. Edges of age, allocation, income; none on a missing paper |
| B2, B3 | PASS. Own layers by year and owner: used, carried, taken back; payments each quarter, April refund; state tax unmoved by credits |
| B4 | PASS. Asset, reserve and support; what is supported leaves CET1 whole |
| B5, B6, B7 | PASS. To exactly zero; written down once; pretax and base as stated. A bank's installment without cash did not come up in play (p1 has it in its schedules) |
| B8 | PASS. No tax, loss years in play, four changes of owners with the limit binding |
| C2 | PASS. None, part, all and over at four levels set: cost, level and cap by hand |
| C4 | PASS. Every account of both corporations from its own flows; investment, pickup, advances, fees; the group account by account: only the bank, its and the parent's corporations, their advances and fees are eliminated, each at its own figure; no credit on a corporation's return |
| C5 | PASS. Each desk bears its own funds' credits, losses and taking back; the parts equal the return in every month, with two desks bearing tax for 73 months, through conversion, runoff, a fund's end and taking back after it. After a desk closed for good its credits stay in the bank's tax row (10 months seen) |
| D4 (values), D5, study | PASS |
| D7 | PASS for a bank with no fund; the rest is q2's |
| E2 | PASS for the bank, parent, group. Examples are GitHub's |

## Findings
**F1. BLOCKING, unit a. The allowance and the recoveries on these loans are missing from two readers (A7).**
1. `packages/sim/src/corporate/reporting.ts:102`: `acl` adds the loan products alone, while the loans it is divided by and, since this stage, the late loans three lines above include the line's. So the statements' allowance to loans, allowance to nonaccrual and Texas ratio are wrong in every month a desk of the bank holds a loan. Stock config, one $1 million loan, first month: the statement says 1.44%, the ledger and Home 1.52%. With more loans failing: 1.36% against 5.12%; allowance to nonaccrual 1.30 against 1.75.
2. `packages/sim/src/game/views.ts:233` and `:253`, the Home screen: `recovered` adds the products alone, and gross charge-offs are net plus that. In a month a failed loan comes back for more than it was carried at, about half of all workouts, Home shows recoveries of $0 for $32,926, and gross charge-offs of −$25,773 for $7,153. At the stock odds of 1% a year a desk of forty loans meets this about every five years.
Reproduce: from `packages/sim`, `pnpm exec tsx s30/q1/f1.mts TREE` (1, and a small case of 2), `late.mts TREE` (both, months 28 to 43).
Effect: shown figures only. Nothing decides, taxes or weighs by them. I found no screen that shows the statement's three ratios yet; Home's two figures are on a screen today.
Repair: add `row.bank.community?.allowance` at `:102` and the line's `recovered` at `:233`. A test of each beside the ledger.

**N1. NON-BLOCKING, unit a, same function.** In the group's own measures the loans include the corporations' but their late loans, charge-offs and allowance are left out (`reporting.ts:87`, `:100-102` read the bank alone). `bring.mts TREE company 1`: $300,000 late at the holding company's corporation, and the group's noncurrent share is under the bank's (0.112% against 0.113%). HC-R does weigh them. The same lines have always read the bank alone; the figures by month are in the corporations' closes.
**N2. NON-BLOCKING, records.** An owner's order to take money out of a corporation that has yet to earn is accepted at signing and refused at 11a ("Trapped cash or deficit"). It is the inherited rule and is said in the log; I met it in every early month.

## The study
Months by the stated rule: 17 to 28, the first on the player's bounds to the last before the runoff, twelve, all with a team at work. Rebuilt from the raw facts: $48,029.84 a month by revenue and $52,076.27 by risk weight, as recorded. $3 billion bank, own desk, middle prices:
| | None | Revenue | Risk weight |
|---|---|---|---|
| Break-even paid in, $M (room 54.77) | 18.71 | 59.02 | 62.41 |
| A year at the room | +$376,454 | −$44,288 | −$79,734 |
| Payback, month | 80 | none | none |
| Bad case (room 27.39) | 24.18, month 136 | 76.26 | 80.65 |
| Partner's desk | 8.17, month 74 | 50.80 | 54.39 |
Yields 5.33% and 4.90% (bad case 5.19% and 3.78%); bands agree in all 57.

**FAIL**
