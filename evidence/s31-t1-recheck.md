# t1: recheck of correction round 2 — candidate side/w31j, tree e418c63a

**VERDICT: PASS.** F1 and F2 are mended, and the guidance is true. No BLOCKING finding; one remark for the records.
Limited to the round's fixes and what they touch. Neither the candidate nor the main tree was touched. Scripts: `s31/t1/run2.sh SCRIPT` (one process at a time).

## The study (F1, was BLOCKING): mended
**The months.** Eighteen from the setup, of which the last twelve count. I read each month's record for all four companies (policies and closings, one closer and three). Closers come in month 4 and first files close in month 5. In months 7 to 18 every closer is in place, new files are taken and 13 to 15 close. The script stops if any of the twelve is otherwise. Measured from month 16 to month 24 a one-closer share moves by $831 at most, so the month chosen decides nothing.

**The shares, worked again** (`re-study.mts`). My sum takes the company's people, closings, costs and income from its own monthly record, and shares out each of the bank's pools itself; it uses neither `allocate` nor `wouldShare`. All eight agree to the cent.

| $ a month | One closer: revenue / risk weight | Three: revenue / risk weight |
|---|---|---|
| With policies | 32,767.30 / 30,277.53 | 74,751.69 / 72,261.91 |
| Closings alone | 31,159.50 / 30,095.30 | 72,754.63 / 71,690.42 |

**The cases.** Against my own worksheet: 72 cases on each of three bases, 216 in all, 0 differ in break-even, crossings, yearly result, payback or band, and the counts agree.

| Basis | Policies, base case | Closings, base case | Files: within / below / above / never | Payback: within / soon / late / never |
|---|---|---|---|---|
| Own costs | 8 files, month 7 | 40, never | 54 / 6 / 12 / 0 | 25 / 6 / 4 / 37 |
| By revenue | 25, never | 148, never | 0 / 0 / 56 / 16 | 2 / 0 / 3 / 67 |
| By risk weight | 24, month 73 | 146, never | 0 / 0 / 56 / 16 | 4 / 0 / 2 / 66 |
| Three closers' share: revenue; risk weight | 54; 49, never | none up to 200, both | base case only | base case only |

Every miss is named case by case in the output, and the handoff says plainly that with common costs no case is inside its band of files. A test holds the shares, the base cases and the counts exactly.

**Remark for the records, not blocking.** Two limits stand in the handoff and not in what the example prints: a case's share stays fixed while closers are added along its curve, and the curve ends at 200 files. "None" for closings on three closers' share is a crossing further out: 313 files by revenue, 299 by risk weight. Carry both into the README or the log.

## The guidance: true
| Sentence | Checked |
|---|---|
| Terms signed by hand in the month staffing is handed over leave the company run by hand until the next change | Played three ways (`mode.mts`): terms first, handover first, both in one patch. By hand that month and three months on; the next change takes hold at once. A handover alone takes hold at once |
| Its break-even is reckoned on its own costs | The screen's study passes no common cost: 8 files, $400,201.51 a year |
| The accounts charge it none, and with a share it would need several times the files | Nothing charged. From 3 times (8 to 24) to nearly 8 times (40 to 313) |

## A partner's office (F2): mended
The same three games on the tree before and after (`partner.mts`): a partner that sells policies, a partner that only closes, and an own company converted to a partner. Twenty months each, with a runoff in two and every month saved and loaded. I compared 1,552,981 recorded values: the whole state, every month's rows by both methods, the reports over four spans, the screens, the group's statements and a forecast.
- **All that differs:** people 1 to 0 and floor space 140 to 0 square feet on the partner's own rows, and the guidance text. No cost, capital, allocation, tax or ledger figure moved. The company's own closers count as before.
- **Where floor space is read:** it is people times 140 square feet (`derive`, `businesses/profit.ts:134`). It weighs the bank's premises pools, but only the bank's own rows are weighed, and catalog 27's broker-dealer, so this row's never counts. It is also shown in the rows of the profit report, checked for a sound number on load, and summed as `area` in `bin/batch-a.ts:336`. No screen reads it.

## Not covered
The Pacific places and the new tests under deliberate errors (t2). GitHub's results for this tree: they were not finished when I wrote this. The group's regulatory capital, as in my first report, was read and not worked again.

**PASS**
