# Stage 30, recheck of correction round 3, reviewer r1's part (tree 9254b0fd, same hash after the runs)

**PASS on my part: the totals on screens, books unmoved, the tax record.** My F1 of the last review is mended. No blocking finding. Points 2 and 3 are r2's; point 5 waits for the owner and is not judged here. `suite-e.log` was still empty when I ended, so nothing here rests on it.

Scripts are in `s30/s1/`. Checked first by my own reading of the difference, then against the order, then the builder's paper.

## What was run
| Script | What it sets beside what | Result |
|---|---|---|
| `totals.mts` (new) | Every total the round touched, and those beside it, against the ledger's loan accounts by form line and the raw registers. 6 scenes of my own, 26 months each: the bank's desk beside fund, asset-based and warehouse loans (3), the same with the bank's corporation (1), all three owners (2). Late, part-drawn and written-off loans and housing funds; late loans of a corporation, which must stay out of the bank's totals, in 3 | 2,184 checks, 0 differ; no view changed the game |
| `interbank.mts` (new) | The same totals with loans to other banks, one of them not accruing | 48, 0 |
| `npa.mts`, `drawn.mts` | F1 as I found it | Workouts, credit screen and statement now agree (3.57%); draws shown in months 20, 23, 26 |
| `readers.mts` | Statements of bank, company and group, all three owners, a new seed | 5,880, 0 |
| `mutate.py` | 23 deliberate errors, one at a time in a copy: each total losing this line, or one earlier line | 22 caught by `community-totals`, 1 lives (N1) |
| `play.mts` + `reckon.py` | 9 games, 840 months, 5 of them new seeds | 90,155, 0 |
| `cmp.py` | The four other games and `plain.mts`, played here and set beside the same games at the last candidate (`plain`: at 204a2564): ledgers, tax, capital, statements, the line's accounts, late loans and allowance of the credit view | 575,369 values, none differs |
| `taxrec.mts` (new) | 5 corporations (bank's and holding company's), 56 months each, invariants on. Unpaid federal and state tax and the refund by my own roll; every month saved and loaded, packets at year ends, in April and every fourth month | No good save refused; no figure differs |
| `unpaid2.mts` | r2's altered records | The good save loads, all 7 altered refused |

## Verdict by point
| Point | Verdict |
|---|---|
| Totals on screens | PASS: Workouts (loans, nonperforming loans and assets, ratio), credit screen (loans, late, promised, drawn), Loans kept one by one, Concentrations. A fund's installments are in neither promised nor drawn. I searched the screens' own sums again: no other adds up loans and calls them all, but for N2 |
| Would the test find a total that leaves a line out | PASS for this line in every total I broke, and in Workouts for each of the three earlier lines the order names (in Loans kept one by one I broke asset-based alone). Not for loans it does not hold: N1, N2 |
| Nothing else moves | PASS. No book, tax, capital or statement figure moves in the games compared. In none of them did an order meet the new same-month rule; that is r2's |
| Tax record, good saves | PASS: year's end 22 times, loss years, overpaid tax, refund due, months after a close, packets. **Tax late did not come up in my play**; the builder's test makes it by hand and I did not repeat it |
| Tax record, altered saves | PASS as ordered. 300 alterations of ten kinds, all refused; an eleventh is N3 |

## Findings, all NON-BLOCKING
**N1. Unit a, the test.** With loans to other banks taken out of the Workouts total (`game/workouts.ts:275`) `community-totals` still passes: its bank holds none. The figure is right (`interbank.mts`). The order did not name that line; the builder added it.
**N2. Unit a's list, from before this stage. Leases are left out of all four totals, now shown and not by reading only.** `lease.mts TREE`, a bank with a lease desk, month 35: Home says loans of $43,466,991; the credit screen, Workouts and Concentrations' rows say $40,318,532. The credit screen and Workouts say the same at 204a2564. The builder reports it for Stage 34 from reading. By reading, loans that back a securitization kept on the books are in the same case (`bank/bank.ts:189` adds them to the ledger's tie, no view does); that one is not in the builder's list. The new test holds neither kind.
**N3. Unit a.** A save in which the same cents are moved from state to federal both in the tax record and in the last return still loads (`entity-validation.ts:239` compares the two with each other). An insurer's is refused, since `invalidTax` also works each return from the one before (`insurer.ts:315-321`). The order asked for the comparison with the last return, and that is done. Harmless: up to what the state is owed it loads, and a year on cash and tax are the same to the cent; a cent more is refused (`swap.mts`). Only a save altered by hand, never the game.

**PASS**
