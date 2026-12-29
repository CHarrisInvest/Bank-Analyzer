# Unit D: method and results

Inputs: the nine logs of S/long1, and the three of S/long2 for the steps (last section). Each log's SHA-256 is the one its .head states; each .head says exit 0 on tree 53f00bdf. Nothing was played here.
Scripts (Python, standard library, read the logs only), in this folder, each run as `python3 -I <script>`:

| Script | Reads | Output |
|---|---|---|
| d1.py | long-strategies.log, amounts as decimals | d1.out |
| d1b.py | the same, provision by product and Commercial's months 37-60 | printed |
| d2v.py | long-volume.log | d2v.out |
| d2p.py, d2p2.py | long-pairs.log, line by line | d2p.out, d2p2.out |
| d2f.py | long-profit.log | d2f.out |
| d3.py | strategies and profit logs: peers, ranks, buyer against commercial | d3.out |

## D1 identities, largest difference
60 rows, 10 a strategy, 12 months each, `failure` null in all.

| Identity | Count | Largest difference |
|---|---:|---:|
| pretax - tax = net | 60 | under $0.00000001 |
| interest by asset, deposits, borrowing and hedges = net interest income | 60 | the same |
| net interest + fees + gains - provision - cost = pretax | 60 | the same |
| fee, cost and tax accounts = the year's lines | 60 each | the same |
| net charge-offs + reserve change = provision | 60 | the same |
| reserve stocks, funded and unfunded, year end to year end = reserve change | 60 | the same |
| allowance, begin + provision - charged off + recovered = end, each month | 720 | 0 |
| end = next month's begin; year end = next year's begin | 660; 54 | 0 |
| twelve months' and all products' provision = the year | 60 each | under $0.00000001 |
| four quarters = the year, net and pretax | 60 each | the same |
| margin, return on assets and equity, efficiency from flows and mean stocks | 60 each | under 1e-12 |
| mean loans + securities + cash + other = mean earning assets | 60 | under $0.000001 |
| $28.5M + net since opening = CET1 | 58 of 60 | 0 to the cent |

The two that differ: Commercial year 5, CET1 $114,949.17 lower; Conservative year 4, $116,106.94 lower. Not a fault as far as can be read: tax losses
carried forward come out of CET1 (`regulatoryBase`, `packages/sim/src/bank/capital.ts`), both follow a tax release, and both are gone a year later. The rows do
not print the deduction, so its size is not proved.
Consumer's ten-year figures equal the README's "Stage 34 in the standard game", every row, to the cent, and its printed hash is the pin.
Mean assets, equity, securities, deposits and cash cannot be rebuilt: the rows give months for loans only. Leverage and the risk-based ratios are read, not reckoned.
The program prints "open (active)" for Consumer and Growth alone. For the others: 120 months played and no failure in the last row.
Tax releases (+) and restorations (-) by month: Consumer +415,643.11 (45), -212,382.33 (78), +343,978.07 (87). Growth +392,106.93 (45), -334,598.70 (78), +613,999.27 (87).
Commercial +229,116.09 (51), -110,553.44 (78), +88,072.22 (87), +196,363.55 (114). Conservative +373,670.37 (45). Above +465,338.47 (45), -98,978.00 (78), +532,393.95 (90),
-373,888.32 (111), +204,992.33 (114). Manual +336,217.20 (42), -90,159.77 (78). Phase 8's record names Consumer's of month 45 alone ($418,219.50).
Held months by year: Growth 5, 7, 5 in years 8-10; Above 2, 9 in years 9-10; Manual 1, 12, 12 in years 8-10.
The program's own marks: Growth outside its size's quartiles in 2 of 7 years, Commercial in 2 of 7 (four marked rows, as in Phase 8). PASS.

## D2
- Volume: 6 + 36 + 16 rows. Fixed-field gains rise at every step in all six; equal between the two seeds and to 22 3.2's new column. Products = deposits, pretax - tax = net in all 88 periods.
  Growth held at +50 / +100 / +225 bp: suburban 4 and 7 / 17 and 17 / 20 and 20 months, rural 0 / 0 / 16 and 16, dense 0 / 0 / 19 and 19. No rate cap bound.
  Single changes, mean deposits $M, 22 3.2 to now: control 79.13 to 79.11, lean 86.33 to 86.42, hiring 88.48 to 88.58, digital 90.63 to 90.73, marketing 89.66 to 89.76, second branch 104.52 to 104.51,
  Manual 49.28 to 49.31, Delegated 26.16 to 26.17.
- Pairs: 21,600 rows a path, every book 72 months in order. Largest reserve roll error 6e-17 of a dollar lent. Means are of 300 books of equal weight a path.
  Worst books, prolonged: home equity on H5-A at standard 1, both sides. 22 5.2's losses and early and late shares come back to its two decimals but for three cells one unit off in the last place
  (personal loans 6.39 for 6.40, farmland 2.68 for 2.69, municipal 0.14 for 0.15): 6.3948, 2.6847 and 0.1448, which may be rounding there.
  Player's highest reserve, 22 5.2 to now, %: home flat 1.60 to 1.62, mild 3.71 to 3.76, severe and prolonged 22.79 to 23.09, home equity 17.62 to 17.86, car 4.20 to 4.27, card 1.37 to 1.37, personal 4.70 to 4.74,
  C&I 4.32 to 4.36, office 18.90 to 19.07, farmland 4.91 to 4.96, municipal 0.33 to 0.34, fund finance 0.28 to 0.28.
- Profitability: 13 paths of 10 records, 84 of 5, one of 8 (H5-A Manual, 93 months). Removal months are 92, 56, 56 counted from zero. All 14 Growth orders accepted.
  Ten-year net in the games, $M, H5-A then H5-B: Consumer 1.571, 11.184; Conservative 0.776, 9.661; Growth -0.985, 12.563; Commercial -4.707, 5.449; buyer -4.280, 5.349; Manual -12.670 (93 months), 12.688; Above 1.455, 11.598.
  Seen in passing: Commercial on H5-A is held 58 months from year six at 30% leverage, after yearly losses. The rows do not print the reason.
- History: the equality checks are assertions, so exit 0 is their result; they print nothing. In the third profile the employee and director plans were "unavailable" at $0.09 a share, no reason given.
- Group example: amounts in cents. Assets = liabilities + equity and the income steps hold on all 12 sheets. Group assets = bank + parent - investment - dividend due. Double leverage 1,233,000 / 1,140,000 = 1.0816.

## Diagnostics unchanged
`git diff 351eb4f1 a1ee7088` is empty for the three experiments, the seven programs and the three fixtures (industry, markets, economy). What moved came from the engine or its figures.

## Accounts and saves
Coded entries of `accounting/coa.json`: 203 at Phase 8, 237 now. 24 7, Phase 9 Stage 5: "Sparse close history. Standalone compression level 6 fits 387,410 bytes".
At 50 years the holding company's schedules take 11,307,184 bytes raw (11,306,533 in 24 §7, Phase 8 Stage 4) and its board records 245,311 (245,367 in Phase 8 Stage 5), so neither is what grew.

## The change by stage (S/long2)
The strategies command at 41129b21 (Stage 32), ff190407 (Stage 33) and a77b7adb (Stage 34, part 1); exit 0, SHA-256 as in the .head files. With long1 that is four versions of 60 years.
`python3 -I d4.py` (levels and every year's lines, d4.out), `d5.py` (months, d5.out), `d6.py` (the table of steps and each step by year and line, d6.out), `mk.py` (puts the table in the record).
- All 240 years: pretax - tax = net, provision = net charge-offs + reserve change, the income walk and the monthly charge-offs, largest difference under $0.00000001. 12 months each, no failure.
- Consumer equals the README at each commit: 9,215,924.10, 8,093,531.53, 8,352,598.90 and 8,343,308.38; hashes 993d6f23..., be67fe33..., 82fa7f8c..., 51a5881f....
- "To 32" starts from Phase 8's printed figures (three decimals; Consumer's to the cent), so its last digit is that rounding. No yearly rows of Phase 8 exist here: nothing before Stage 32 can be followed by year.
- Reserve and interest were never run apart for five strategies; the split is Consumer's alone, from 24 7. Stages 35 and 36 were not run apart from the rest of 34: Consumer's pin is the same, the others by inference.

Net, change by year, $000:

| Step | Strategy | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 33 | Consumer | 0 | 0 | -57 | -6 | 41 | 9 | -240 | 137 | -274 | -733 |
| 33 | Growth | 0 | 0 | -57 | 0 | 46 | -51 | -553 | 520 | -1,271 | -2,139 |
| 33 | Commercial | -21 | 32 | 199 | 469 | 134 | -23 | -107 | 498 | 77 | -898 |
| 33 | Conservative | 0 | 0 | -53 | -48 | 56 | 40 | -113 | 94 | -163 | -381 |
| 33 | Above | 0 | 0 | -44 | 84 | 21 | 25 | -325 | 39 | -461 | -717 |
| 33 | Manual | 0 | 0 | -45 | 69 | 16 | 12 | -332 | 19 | -375 | -651 |
| 34, part 1 | Consumer | -4 | 10 | 14 | 19 | 22 | 16 | 14 | 52 | 49 | 67 |
| 34, part 1 | Commercial | 2 | 0 | 19 | 7 | -8 | 33 | 6 | -1,490 | -807 | 146 |

**Growth's hold.** The rows give a count of held months a year and whether the twelfth was held, not which months or why. Held at month 96, not at 108 or 120. Five in year eight ending in a held month 96, and lending
that drops in month 92 ($12.95M to $1.88M, against $11.6M in month 91), put the start at 92. What holds growth is one of four (`restrictionsOf`, `game/enforcement.ts`): undercapitalized (closes show leverage of 4.8% or more against 4%,
total ratio 14.7% or more against 8%), the business plan (36 months), a consent order (posts a penalty; penalties are 0), a formal agreement (5% a year). The last is left, by elimination and not by sight. Before the
storms leverage at month 84 was 4.986%, in the examiners' weakest band as 4.805% is, so leverage alone did not tip it. What the second hold, in year ten, came from is not known either.
To see it: the enforcement alerts of a Growth game (`growthHeld`, `enforcementAction`, `examReport`), one run, not made.

**Commercial.** From 32 to 33 its loans first differ by two cents in month 6 and by a whole loan ($1,146,080, other property) in month 11, twenty months before the first storm in its county. From 33 to 34, part 1, the reserve rule itself moves
the allowance $7,602 in month 6; the first loan to differ by over $0.1M closes in month 54; a $2,681,700 industrial property loan is late in month 87, nonaccrual in 89 and charged off by $1,027,524 in 90. From there to now loans differ from month 38;
C&I term provision in month 47 is $556,323 against $42,712, and in month 50 -$580,255 against -$60,956. Ten-year net over the four versions is $5.37M to $7.51M, year-five return 1.71% to 2.25%.

**Year five.** Consumer 1.2670, 1.2670 (32), 1.280, 1.294, 1.294%; Conservative 1.207, 1.201, 1.220, 1.231, 1.231%. Mean deposits +$1.61M and +$2.43M, loans +$1.61M and +$1.77M at Stage 33. Aid over months 1-9 leaving over 10-36, and rebuilding loans over 3-36,
are README "Shared shocks"; the storm of month 31 puts year five inside both spans. No run has the storm without the aid.

**Correction of the first hand-off.** It set Growth's 4.819% at month 84 beside "under 5%" as if that were new: it was 4.986% before the storms. And it gave less provision as most of Commercial's gain "since Phase 8", which holds for the step to Stage 32 alone.
