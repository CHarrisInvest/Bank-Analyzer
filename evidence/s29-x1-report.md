# x1: independent review of Stage 29 after round 2 — money, capital, catastrophe, study (candidate side/w29c, tree s29/tree-f)

**VERDICT: PASS** on my rows (A4, A5, B1–B3, C1–C3, D1–D4, E5, E7). No BLOCKING finding. Finding 1 is a real difference of money from the stage's own recorded rule and needs an answer before the commit: mend it or change the record.
`s29/suite-f.log` was empty when I ended: nothing below rests on GitHub's run of this tree. The candidate and the main tree were not touched.

Everything is in `s29/x1/`. Scripts run on `x1/copy`, the candidate with hooks so that I could place storms, failed reinsurers and a rise in yields by hand (`run.sh SECONDS SCRIPT ARGS`). `x1/old` is the same with round 2 taken out (`run2.sh`; its `node_modules` are removed).
`reckon.py` works the company again from decisions and draws alone; `group.py` the parent, the eliminations, the group and its capital; `study.py` the study. They are Python, and call and copy nothing of the engine or the builders. From the engine they take what was sold, luck, storms, yields, orders, the agency's bill, and the storm of a hundred years (checked apart, D1).

## What was reckoned
| Games | Months | Company figures | Group figures | Differences |
|---|---|---|---|---|
| 17 written by hand: fall with a slow and a failed reinsurer, solvent end and money home, partner, lift-out, tax lacking, refunds, advances, yields up 3 points | about 1,060 | about 40,000 | about 90,000 | **0 cents** |
| 12 natural games of 105 months, storms and reinsurers as drawn, my own orders, saved and loaded each month, checks on | 1,260 | 44,648 | about 103,000 | **0 cents** |
Every account and every income line, tax on the separate return with the 80% limit, refunds, the parent's carrying value and pickup, eliminations with the agency and the advance, the group's net income, CET1, Tier 2, total capital, RWA and ratios.

## Verdict per row
| Row | Verdict | Evidence |
|---|---|---|
| A4 | PASS | Surplus, control level, minimum and month of takeover by hand at every close. By one storm's size (`cent.mts`), cover and storm of a hundred years in the formula: surplus $5,000,000.00 stays open, a cent less is suspended; $1,683,895.41 against a floor of $1,683,895.41 stands, a cent less is taken over |
| A5 | PASS | Bank's ledger, deposits, borrowings, tax and capital the same in 70 months without an insurer, with one, and with one struck by $60M (`storms.mts`). Advance: fee by hand, pledged cash 2.4 to 3.7 times the loan, under a tenth of the bank's capital, a cent over the most refused; no order for money accepted after a takeover (`adv.mts`). I did not reach a case in which the collateral itself binds |
| B1, B2, B3 | PASS | By cohort, by month of claim, by post, months with nothing written included |
| C1, C2 | PASS | What reinsurers bear, owe, pay and lose at every close, a reinsurer failing with $13.1M owed, two storms in a month. The one-cent edges of retention and limit I left to w1 (that code has not changed since) |
| C3 | PASS | Yields up 3 points: bonds sold for claims and by instruction lose $554,162 over four months, in income once |
| D1 | PASS | All states of the shipped data (`catd.mts`): every county keeps its odds by hazard and the state's average cost to 1e-14, months add up to the year. Storm of a hundred years: a chance of 1.00% a year by my own root, three states up to 0.01 point off where a county is wholly lost. 40,000 drawn years in eight states: averages within two to three standard errors, 0.88% to 1.11% of years over it. The worst years are wider together than apart in all eight |
| D2 | PASS, finding 1 noted | Takeover, runoff, hand-over to the cent; bank unmoved |
| D3 | PASS | As above, and 384 figures of `engine.statements` by month, quarter, year to date and trailing across a takeover (`spans.mts`). The management row's capital is the required minimum, no RWA |
| D4 | PASS | Only the insurer reads the `disasters` stream; another storm changes nothing at the bank. Seam below |
| E5 | PASS | `study.py`, tails by numerical integration: 915 figures, 0 differences: base, 14 corners and the counts of 486 cases and both bands on each of the three bases. Same as the log's table ($11.0M and 47 months; no size; $19.3M) |
| E7 | PASS | `fore.mts`: over 60 months nothing drawn, game untouched, packet the same; a weak company is taken over in month 72 and handed over in 74 inside the forecast. Given economy: nothing drawn |

## What round 2 changed
- **Tax past the cash.** The arithmetic is as the handoff states it: $815.38 of tax with no cash is added to the fund's part and nothing is left (`lack4.json`). Where the company also has a refund coming it is not right: finding 1.
- **An advance still owed at the hand-over cannot happen.** An advance settles only where no bill is unpaid (`settle.ts`, 'Outstanding operating arrears'), over the minimum, and never in a runoff. It goes back in the next month's step 11a, and a hand-over needs a bill unpaid at the close before. Tried: an advance of $600,000, a $90M storm the month after. The bank had its $600,000 back that month out of the company's own cash; the hand-over came a month later (`adv2`). So the bank never gets a cent from a guaranty fund and never loses one. The clause about it in `estateOf` guards a state that does not arise.
- **No storm recorded for a runoff that covers nobody.** 24 games (three routes, three price and storm settings, runoffs and takeovers, 78 months, forecasts too) on the tree before and after round 2: the whole state is the same but for `worst` and `places`. No figure moves.
- **The seam for shared shocks holds.** `eventsOf` and `lossOf` are untouched; an event costs a company that covers nobody nothing, whoever draws it.

## Findings
**1. NON-BLOCKING, but to be settled before the commit. A company its state ends keeps its income tax refund, and the guaranty fund is charged for tax that the refund would have paid.** `packages/sim/src/businesses/insurer-policies.ts:366-370` (`estateOf`), the news at `insurer.ts:238`.
`estateOf` reads tax owed and not tax to come back (1615). A company that paid its quarterly tax and is struck in the same year has such a claim. It stays, turns to cash in April, and lies in the closed company for ever: no order can move it, and the group counts it in equity and CET1.
- How often: 98 of 229 takeovers (`scan.mts`), and in one of my twelve natural games ($22,208.59, `nat/nat1.json`). Largest $123,069.73, about 0.2% of the group's CET1.
- With round 2's addition: in 10 of 104 the fund also pays a "lack" of tax beside that claim. `both76.json`, hand-over in February: tax owed $8,323.52, no cash, refund due $123,069.73. The fund is charged the $8,323.52, though April's refund is booked before April's tax.
- Against the records: 9.29.39 says the state takes "all it has" and rejects keeping the rest "on the group's books, where it would count as capital nobody can use". STATUS (the lines on 9.29.38–40) says what is left is written off. The player is told "with all it still has. Nothing comes back to the group". `design.md:90` excepts "tax", and the builder told the coordinator in `d1-handoff.md:101`; no decision row, log entry or guidance says so.
- Why not BLOCKING: no checklist row fails in its words (books tie, the bank is unmoved, the deduction follows O1) and the owner's words hold (no money can be sent home). It is a builder's default that the engine does not follow, small, and only after a takeover.
- Either course settles it: hand the refund over as well (at the end or when it comes, and count it before any lack), or write the exception into 9.29.39, STATUS and the news.
- Reproduce: `run.sh 60 scen2.mts refund OUT.json 76 60`, then `python3 reckon.py OUT.json`. Natural: `run.sh 600 nat.mts 1 nat`.

**2. NON-BLOCKING, record.** The fw2 handoff's last paragraph says the lack may cover an advance of the bank's. It cannot (above). Do not carry that sentence into the log.

**3. NON-BLOCKING, for the reader.** Until the hand-over the group carries all of a taken-over company's deficit: in `refund.mts 57 70` its CET1 falls from $79.5M to $8.5M for three months and is $53.0M once the state takes over, though the parent owes none of it. It follows from consolidation and 9.29.40; the log should say so in a line.

## Not done
The whole suite, long pairs, deliberate errors (GitHub's); authority, saves and altered fields (x2's), the proof of `places` among them; timing. In D1 the shipped data went through my own reading of the hazard law, not through `buildRegionalModel`, whose formula I compared by eye.
