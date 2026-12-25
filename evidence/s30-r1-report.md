# Stage 30, reviewer r1: money, tax, capital, readers, study (tree de008b69, same hash after the runs)

**FAIL on one finding (F1, unit a): two figures on screens still leave this line out, in the class round 2 was ordered to close. It moves no cash, tax, capital, rule or decision.** Every book, return, capital figure, owner's sum and study figure I reckoned came out to the cent.

## What was run (all in `s30/r1/`)
q1's scripts were read line by line against the checklist before use; they follow holdings and tax by their own state. New seeds, so new games.
| Script | What it reckons for itself | Result |
|---|---|---|
| `play.mts` + `reckon.py` | 9 new games, 870 months: 5 of the bank alone (110 months each: runoff, conversion, relaunch after a close, 3 changes of owners, loss years with credits carried, funds to their end at zero, credits taken back in closed years); 4 of bank, both corporations, parent and group | 87,971 comparisons, 0 differ |
| `val.py` | 1,433 valuations of those games | 0 |
| `readers.mts` (new) | Four sets of owners (all three, twice; bank with its CDC; holding company's alone), 160 months, each saved and loaded. Bank, company and group, by month, quarter, year to date, trailing: allowance to loans and to nonaccrual, noncurrent, nonperforming, Texas, charge-off rate from the reserve's own roll, schedule, loans by account, filed; Home, indicators, credit screen, examiners' classified, FDIC's nonperforming | 27,620 checks, 0 |
| `late.mts` | Late loans in the credit and capital screens, lending rule, stress; the paid level beside holdings, 24 cases | 303 checks, 0; q1's F1 is mended |
| `owner.mts` (new) | 21 games of some 60 to 70 months. From raw cash, liabilities, equity and register: what is lacking, what counts to the 15%, the limit in whole cents, the dividend. Each month sums tried on copies (a cent, what lacks, a cent over, to the limit, a cent over it, the dividend and a cent more), then played beside the same bank without the order | No signing and settlement disagree; see row A3 and A4 |
| `study.py`, `study2.py` | Shared costs from raw facts; 57 cases on three bases; all 108 counted on each basis | 0 differ |
| `fund.mts` (new) | The funding charge on the desk's own row, 8 kinds of holding, 372 months | 0 differ |
| `plain.mts` | 3 banks with no fund (one under a holding company), 54 months and a forecast, here and at 204a2564 | 134,320 values, none differs |
| `npa.mts`, `drawn.mts` (new) | F1 | shown |

Odds of failure were raised and pay lowered in the played games so that rare months and tax come; `drawn.mts` and `plain.mts` keep the stock odds.

## Verdict by row
| Row | Verdict |
|---|---|
| A3 | PASS for the count and corporations' money. The sum that brings the count to the limit is taken, a cent more refused, as is a bank's holding over it; what is lacking neither counts nor is stopped. Six large sums under the limit were refused: each is over a tenth of the bank's total capital, which fits the board's inherited cost limit (read in the code, not traced) |
| A4 | PASS. Effective, bill or draw waiting, suspended, winding down, wound down; both owners. Every sum accepted settled whole: the owner's cash and its investment move by it. No return's tax and no group figure moves but by the interest the bank forgoes on that cash. Dividends equal the hand ceiling, a cent more is refused, and all comes home after the close |
| A5, A6 | PASS. Roll, allowance, losses, recoveries, draws, claims, maturity |
| A7 | **FAIL, F1.** Every other reader I listed passes |
| B1 to B7 | PASS. A missed fund installment did not come up in my games (p1 has it) |
| B8 | PASS. Loss years, no tax, changes of owners with the limit binding. Support under such a limit is not reckoned by these scripts; `tax-credits.ts` is unchanged since p1 and rb0 did |
| C2 | PASS |
| C4 | PASS. Every account of both corporations; the group differs from the sum of its books only by the investments, pickups, advances and fees |
| C5 | PASS. By desk through conversion, close and relaunch |
| D4 (values), D5 | PASS |
| E2 | PASS for a bank with no fund. Examples and pins are GitHub's (green in `suite-d`) |

## Findings
**F1. BLOCKING, unit a's code. Two figures of the whole bank leave this line out (A7). Neither is in Table A as left out: the first is missing from it, the second stands under a row called "Mended".**
1. **Nonperforming assets on the Workouts screen**: `packages/sim/src/game/workouts.ts:188-205` and the totals at `:282-290`, shown at `apps/web/src/screens/Workouts.tsx:126`, and printed by `pnpm sim:run`. It adds up the loan products alone, though its own note says "all loans and property held". One $1 million loan three payments behind (`npa.mts TREE`; the odds raised so that it fails, nothing else changed):

| Month | Register, 90 days late | Workouts shows | Credit screen, 90 days or not accruing | Statement's nonperforming share |
|---|---|---|---|---|
| 21 | $590,000 | $10,439, 0.06% | $600,100 | 3.57% |
| 29 | $590,000 | $26,859, 0.09% | $615,715 | 2.01% |

How often: in the twelve closes from a loan's third missed payment until it is worked out. At the stock 1% a year a desk of forty loans meets that about every two and a half years, one of ten about every ten. The ratio's loans are short in every month a loan is held.

2. **What was drawn in the month, on the credit screen**: `packages/sim/src/game/credit-views.ts:265`, `drawn: sum(book.drawn)`, shown at `CreditQuality.tsx:194` as "Commitments not yet drawn $500,000 ($250,000 drawn in the month)". Round 2 put this line's promises into `commitments` on the same line and not its draws. Stock config, one $1 million loan in four draws (`drawn.mts TREE`): commitments fall from $750,000 to $500,000 in month 20, again in 23 and 26, and the screen says nothing was drawn. How often: three months of every loan paid in draws, about half of the loans offered.

Effect: shown figures only, the same kind and weight as q1's F1. The other lines' loans kept outside the grid (fund finance, asset-based, warehouse) are missing from the first figure too, from before this stage; they are in the second.
Repair: the bank's `community.loans` and `.late` into the totals of `workoutsView`; the month's draws into `drawn`. A test of each beside the ledger: no `community-*` test reads either.

**N1. NON-BLOCKING, unit a.** `game/material-views.ts:194`, "of loans" on the Loans kept one by one screen: the loans it divides by leave this line out, as they do every earlier line outside the grid. Table A calls the screen "none of these kinds", which is true of what is listed, not of the total.
**N2. NON-BLOCKING, unit a.** The credit screen's commitments now also hold the installments the bank owes tax credit funds, which no borrower draws. Whoever mends F1.2 should treat both figures alike.
**N3. NON-BLOCKING, unit b.** The study charges the curve at half a fund's life throughout. The accounts read it afresh each month at the time that is left, a little less each month. By the accounts' own rule the base break-even is $21.2 million, not $21.9, payback month 91, not 94; with shared costs $67.0 and $70.9 million, not $69.1 and $73.1; one count of 108 moves (paid back by risk weight, 16 for 14). No band or conclusion changes.
**N4. The checks, no code.** `suite-d` says FAIL for its play job: all eight runs of `owner.mts` and nothing else. That copy did not take the tree as its first argument. The copy now in `probes/` does: seven of its eight runs finished here with no mismatch; `cdcCompany 5` ran out of my time and shows nothing.

## The study
Months by the stated rule: 17 to 28, a team at work in each. Shared costs from the raw facts $48,029.84 and $52,076.27 a month, as recorded. The row charges every kind of holding the curve at its remaining life and 0.50 points, to the cent.
| $3 billion bank, own desk, middle prices | None | Revenue | Risk weight |
|---|---|---|---|
| Break-even, $M (room 54.77) | 21.92 | 69.14 | 73.12 |
| A year at the room | +$292,702 | −$128,039 | −$163,486 |
| Payback, month | 94 | none | none |
| Bad case (room 27.39) | 29.80, none | 93.98, none | 99.38, none |
| Partner's desk | 9.66, month 85 | 60.11, none | 64.36, none |
| Of 108: break even / pay back | 77 / 68 | 23 / 16 | 23 / 14 |
Yields 5.33% and 4.90%; new markets under its band in 72 of 108 on each basis; what is paid in over its band in 36, 108 and 108. All as the builder reports.

## A slip of mine
At the end I ran `git add -N .` in the frozen copy. It marked its 26 new files in that worktree's own index; no file was touched. I took back those 26 marks alone. The status is as I found it (59 changed, 26 untracked, nothing staged) and the tree hashes to de008b69.

**FAIL**
