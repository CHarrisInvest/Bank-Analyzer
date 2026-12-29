## E. Industry panel (22 §4)

`pnpm sim:calibrate --layer failures --markets --seeds 30 --years 20 --earnings --detail`, on tree `53f00bdf`: 30 economies, July 2026 to June 2046, 4,249 banks, an idle player's bank that lends nothing, every invariant in each of 7,200 months.
**One run, exit 0, PASS**, on GitHub, 28 December 2026, 16:28 to 18:46 UTC (EPYC 9V45, Node 24.24.0). SHA-256 of its log: `41aad1bb3f372f7957afa6933d545cef89f3c8af12aa1cd32ff517a501399f96`.
The same tool had played the same seeds in ten parts of three. All 600 H5 rows, 600 Capital rows, 600 printed years, 78 recessions and 1,400 listed failures are the same to the byte.

### The run's own closing summary
```text
ok    Years without a recession, nor one in the two years before: 336, averaging 1.1 failures (no more than 6).

Years                              years  average  median  most            margin   return on assets most lost
All                                  600      2.3     1.0   253    2.61% to 4.41%    -0.47% to 1.93%     4.63%
Without a recession                  455      2.6     1.0   253    2.61% to 4.41%    -0.04% to 1.93%     4.63%
  nor one in the two years before    336      1.1     1.0     8    2.61% to 4.41%     1.11% to 1.76%     0.95%
  in the two years after one         119      7.0     1.0   253    2.63% to 4.24%    -0.04% to 1.93%     4.63%
With a mild recession                107      1.1     1.0     5    2.99% to 4.13%     0.93% to 1.79%     1.64%
With a moderate recession             28      1.9     1.5     7    2.87% to 3.83%     0.02% to 1.59%     1.99%
With a severe recession               10      3.5     1.0    16    2.98% to 3.89%    -0.47% to 1.59%     2.53%

Recessions: their worst year       count  average  median  least  most
mild                                  58      2.1     2.0      0     5
moderate                              15      3.8     3.0      0    17
severe                                 5    100.2    85.0      1   253

1400 failures in all, $2633.1B of assets: 30 insuredDeposits, 1362 wholeBank, 8 payoff; 179 with loss share, 46 before they could be marketed, 0 under the systemic risk exception.
They cost the fund $29.3B (1.1% of their assets); paying off their insured depositors would have cost $192.9B.
PASS: failures come at the rates the bands allow, and every invariant held.
```
Its efficiency table: each size's median over the year, the mean over the seeds (`*` more than 5 points from the median as filed; held for the four sizes from $100M to $10B):
```text
Year of the game          <$100M   $100M-$300M     $300M-$1B       $1B-$3B      $3B-$10B     $10B-$50B    $50B-$250B        $250B+
As filed                   73.0%         64.7%         62.0%         61.8%         57.5%         56.8%         57.3%         55.2%
1                         73.0%         63.9%         60.5%         59.8%         55.7%         54.7%         54.1%         54.2%
2                         71.1%         63.1%         60.1%         59.4%         55.4%         54.4%         54.3%         53.8%
3                         72.1%         63.9%         61.0%         60.4%         56.6%         55.5%         55.5%         54.3%
4                         72.8%         64.3%         61.5%         60.9%         57.2%         55.7%         55.6%         54.6%
5                         73.6%         64.8%         61.9%         61.3%         57.7%         56.1%         55.9%         55.2%
6                         74.3%         64.9%         61.8%         61.0%         57.6%         56.3%         55.9%         55.5%
7                         74.4%         64.9%         61.9%         61.1%         57.4%         56.0%         55.6%         55.3%
8                         75.0%         65.2%         62.3%         61.5%         57.9%         56.1%         55.8%         55.5%
9                         75.3%         65.1%         62.3%         61.4%         57.8%         56.1%         55.8%         55.4%
10                        75.1%         64.9%         62.1%         61.2%         57.8%         55.9%         55.6%         55.3%
11                        76.0%         65.2%         62.4%         61.6%         58.2%         56.3%         56.0%         55.7%
12                        77.0%         65.1%         62.4%         61.4%         58.2%         56.2%         55.9%         55.8%
13                        77.1%         64.5%         61.8%         60.7%         57.5%         55.8%         55.4%         55.3%
14                        76.7%         64.2%         61.6%         60.4%         57.4%         55.4%         54.7%         55.1%
15                        77.3%         64.6%         61.8%         60.7%         57.7%         55.7%         54.9%         55.5%
16                        78.0%*        64.7%         61.9%         60.7%         57.9%         55.9%         55.1%         55.5%
17                        79.5%*        65.7%         62.5%         61.0%         58.4%         56.3%         55.5%         56.1%
18                        79.9%*        65.8%         62.4%         60.9%         58.3%         56.1%         55.2%         55.7%
19                        80.8%*        66.3%         62.7%         61.2%         58.7%         56.6%         55.6%         55.9%
20                        81.4%*        67.0%         63.0%         61.5%         59.0%         56.9%         55.8%         56.2%
ok    The sizes held stay within 5 points of their medians as filed.
```
Its table by year of the game is under "Over twenty years" below.

### What ties
600 `H5` and 600 `Capital` rows, one for each seed and year.

- Every seed opens with 4,249 banks. No bank enters: the simulation has no charters. Opening banks less closures = open banks in all 600 years, and the 1,400 listed failures match the yearly counts by seed, year and month.
- Income less costs, provision and tax gives net income within 1 cent; the eight sizes add up to the industry within 1 cent of income and 10 cents of assets; provision = net charge-offs + reserve change; the bridges to year one add up; the Capital rows' fees are the H5 rows'. The rounded history differs from exact income by $4,582 at most in a year.
- Cost to the fund in the rows matches the list, which prints it to $0.1B.
- All 18,623 offers of capital closed a quarter after filing, at or under what was asked, 4% in fees, dilution 20% at most, none on an unfilled offer.

### Held gates: all met, reckoned again from the rows
| Gate | Limit | Now | Phase 8 | Phase 7.5 |
|---|---:|---:|---:|---:|
| Quiet years, mean failures (336 years) | 6 | **1.101** | 1.083 | 1.354 |
| 58 mild recessions, worst year: most / median | 50 | **5** / 2 | 5 / 2 | 5 / 2 |
| 15 moderate recessions, worst year: most / median | 50 | **17** / 3 | 18 / 3 | 23 / 3 |
| $100M to $10B, largest gap from efficiency as filed | 5 points | **2.4** (year 2, $1–3B) | met | met |

The gap is read from the run's own table, since the rows hold no medians. In one part of three seeds alone the largest is 4.7 (seeds 13–15, year 20, $100–300M). Under $100M, outside the gate, efficiency is over 5 points off in years 16 to 20 and ends at 81.4% against 73.0% filed (Phase 8: years 17 to 20, 81.0%).

Severe recessions are shown, not held (6.13.7):

| Seed, kind, years | Worst year | Share of banks | Phase 8 |
|---|---:|---:|---:|
| 16, housing, 10–11 | 253 (year 13) | 6.21% | 252 |
| 13, housing, 18–19 (the panel ends one year after) | 97 (year 20) | 2.30% | 98 |
| 24, commercial real estate, 9–10 | 85 (year 11) | 2.02% | 83 |
| 19, inflation, 5–6 | 65 (year 7) | 1.53% | 63 |
| 30, pandemic, 17–18 | 1 | 0.02% | 1 |

### Ranges shown, not held
Margin 2.612% to 4.409%, return −0.468% to 1.931%. **No year is under either range. 141 years are over 1.5% return, and 5 of them also over 4.2% margin.** Phase 8 had 198 and 7. Each year and its cause is in `outside.csv`.

| Basis points of assets | Net interest | Fees | Costs | Charge-offs | Reserve change | Tax | Return |
|---|---:|---:|---:|---:|---:|---:|---:|
| 141 years over 1.5% | 363.9 | 134.5 | 271.8 | 29.4 | −4.4 | 43.1 | 158.6 |
| 459 others | 330.4 | 134.1 | 257.9 | 34.7 | 6.9 | 35.3 | 129.7 |

- **Cause.** Net interest and low provisions, not fees. Against the years inside the range, 113 of the 141 gain over 5 points from each, 14 mainly from provision and 14 mainly from net interest. 92 are quiet years, 37 follow a recession, 12 fall in one.
- **Margin.** Seed 12, years 17–18 (4.24%): securities rolled into higher yields while deposits cost less. Seed 25, years 18–20 (4.27% to 4.41%): the policy rate at 3.6% to 4.1%, against 2.6% in its first year. Of year 20's gain of 131 points, 126 are rates, with loans and securities up by 70 and 61 and deposits and borrowing taking back 21.
- **Lowest.** Seed 24, year 10: −0.468%, provision 231 points. Five years make a loss, all in or just after a severe recession. The lowest margin, 2.612%, is seed 7, year 11, with the policy rate at 0.48%.

### By seed
| Seed | Closed (Phase 8) | Worst year | Open | Fund, $M | Offers: filed / funded / net $B | Five of $1–3B, year 20 | Return over 1.5%, years | Phase 8 had |
|---:|---:|---:|---:|---:|---:|---:|---|---:|
| 1 | 19 (19) | 5 | 4,230 | 63.7 | 220 / 155 / 106.6 | 21.6% | 3, 6, 9–11, 14, 16, 20 | 11 |
| 2 | 23 (23) | 5 | 4,226 | 36.5 | 243 / 179 / 2.8 | 34.6% | — | 0 |
| 3 | 23 (21) | 5 | 4,226 | 37.2 | 354 / 271 / 19.9 | 24.7% | 5, 14, 18–19 | 6 |
| 4 | 19 (18) | 5 | 4,230 | 37.5 | 152 / 112 / 134.3 | 33.7% | 9, 14–15, 17, 19–20 | 8 |
| 5 | 21 (21) | 5 | 4,228 | 37.3 | 238 / 164 / 152.4 | 24.6% | 2, 4, 6, 8, 10–11, 13–14 | 7 |
| 6 | 21 (21) | 5 | 4,228 | 43.2 | 219 / 146 / 6.5 | 32.3% | 5–6, 9–10, 13 | 8 |
| 7 | 49 (51) | 17 | 4,200 | 48.3 | 1,653 / 1,349 / 378.5 | 21.3% | 17, 19 | 8 |
| 8 | 22 (23) | 5 | 4,227 | 42.9 | 204 / 155 / 2.7 | 30.9% | 9–12, 14–16 | 8 |
| 9 | 25 (25) | 5 | 4,224 | 92.8 | 262 / 181 / 13.9 | 25.4% | 10–11, 15, 18 | 6 |
| 10 | 20 (20) | 5 | 4,229 | 41.8 | 200 / 143 / 4.3 | 30.9% | 5, 20 | 7 |
| 11 | 22 (23) | 5 | 4,227 | 37.7 | 289 / 208 / 116.0 | 32.0% | 7–8, 11, 16, 18–19 | 7 |
| 12 | 18 (19) | 5 | 4,231 | 37.4 | 185 / 133 / 94.1 | 30.0% | 2, 10–13, 16–20 | 12 |
| 13 | 128 (131) | 97 | 4,121 | 2,319.9 | 1,237 / 704 / 97.7 | 25.1% | 3, 14–15, 18 | 5 |
| 14 | 19 (17) | 5 | 4,230 | 40.3 | 304 / 257 / 5.8 | 22.3% | 4–5, 7, 9, 11, 16 | 9 |
| 15 | 21 (21) | 5 | 4,228 | 44.0 | 279 / 222 / 11.5 | 26.4% | 4–5 | 4 |
| 16 | 437 (425) | 253 | 3,812 | 22,778.5 | 5,766 / 4,547 / 580.5 | 26.8% | — | 2 |
| 17 | 18 (18) | 5 | 4,231 | 37.5 | 176 / 126 / 1.6 | 28.1% | 2, 8–9, 12–14, 18 | 10 |
| 18 | 24 (25) | 5 | 4,225 | 54.5 | 234 / 142 / 106.6 | 30.2% | 6–7, 9–10, 12–17, 20 | 12 |
| 19 | 109 (109) | 65 | 4,140 | 1,153.9 | 1,533 / 1,084 / 66.1 | 24.0% | 4, 8–10, 13–16 | 11 |
| 20 | 18 (18) | 5 | 4,231 | 86.1 | 150 / 103 / 3.6 | 32.9% | 5, 9, 11–12, 17 | 8 |
| 21 | 37 (38) | 7 | 4,212 | 148.0 | 683 / 557 / 184.4 | 21.1% | 4, 7, 16–19 | 7 |
| 22 | 20 (21) | 5 | 4,229 | 52.8 | 193 / 140 / 1.7 | 32.1% | 8 | 2 |
| 23 | 20 (23) | 5 | 4,229 | 37.6 | 229 / 169 / 5.1 | 27.0% | 10 | 2 |
| 24 | 128 (120) | 85 | 4,121 | 1,721.2 | 1,615 / 1,211 / 91.8 | 23.8% | — | 0 |
| 25 | 33 (31) | 7 | 4,216 | 100.3 | 607 / 475 / 57.1 | 18.6% | 15, 17–20 | 6 |
| 26 | 23 (21) | 5 | 4,226 | 43.9 | 387 / 314 / 184.0 | 20.6% | 5 | 2 |
| 27 | 20 (20) | 5 | 4,229 | 39.1 | 184 / 125 / 1.7 | 31.3% | 3, 6, 17 | 4 |
| 28 | 20 (22) | 5 | 4,229 | 40.6 | 215 / 151 / 116.8 | 20.9% | 4, 13–18 | 9 |
| 29 | 24 (24) | 5 | 4,225 | 37.9 | 328 / 259 / 7.5 | 23.6% | 20 | 5 |
| 30 | 19 (19) | 5 | 4,230 | 54.8 | 284 / 205 / 18.0 | 30.1% | 5, 8–16, 19 | 12 |
| All | 1,400 (1,387) | 253 | — | 29,347.2 | 18,623 / 13,987 / 2,573.5 | — | 141 years | 198 |

"Five of $1–3B" is the five largest fee earners' share of the fees of the banks that opened at $1B to $3B. Margins over 4.2%: seed 12, years 17–18; seed 25, years 18–20.

### Consolidation, concentration, rates, credit
- **Consolidation is far under 22 §4's 3% to 4% a year: 0.055% on average, 0.54% on the worst seed.** Failures are the only exit and nobody enters. Voluntary mergers are Phase 10's (23) and the simulation has none yet, nor new charters. This panel cannot judge the target.
- **County concentration** (median county HHI, mean of the seeds): 1,764.5 in year 1, 1,747.4 in year 8, 1,785.0 in year 20. Phase 8 ended at 1,764.7. It moves 19.9 at most in a year (15.6), and rises on 20 seeds, most on seed 7 (+88). Gradual; why it now ends higher was not traced.
- **No deposit war.** The middle 80% of banks' rates span 238 → 216 basis points on checking, 230 → 209 on money market, 231 → 210 on savings, 127 → 146 and 125 → 143 on small and large time deposits, year 1 to 20; checking and time deposits are within a point of Phase 8. The widest on any line is 327.9 (328.2). The highest rate paid is 12.476%, on checking; it is over 12% in 146 years on checking and 51 and 48 on time deposits.
- **Credit cycles.** Provision is 31 basis points of assets in quiet years, 47 in mild, 70 in moderate and 119 in severe recessions. Charge-offs of the eight sizes move together (correlation 0.80 to 0.99 within a seed). The worst year loses 4.63% of loans (seed 16, year 12). The rows hold no loss by product or region, so 22 §4's correlation across those is not shown by this command; Phase 7.5 replayed one seed for it.

### Fees: STATUS item 4 holds, and one other bank grows by the same cause
| Banks that opened at | Five largest, mean, year 1 → 20 | Range over 600 years | Largest single share |
|---|---:|---:|---:|
| Under $100M | 47.7% → 45.7% | 36.0–54.2% | 19.0% |
| $100M to $300M | 37.8% → 31.7% | 24.1–40.9% | 13.2% |
| $300M to $1B | 24.7% → 25.9% | 23.4–34.1% | 16.9% |
| **$1B to $3B** | **29.9% → 26.9%** | **18.6–34.6%** | 25.2% (bank 2931, seed 2, year 20) |
| **$3B to $10B** | **22.9% → 37.2%** | **22.8–45.2%** | 30.3% (bank 2801, seed 16, year 20) |
| $10B to $50B | 19.6% → 19.7% | 18.1–21.9% | 6.0% |
| $50B to $250B | 64.0% → 63.1% | 61.4–66.9% | 47.0% (bank 3070) |
| $250B and over | 69.1% → 66.6% | 64.8–73.6% | 36.8% (bank 102) |

- **$1B to $3B, item 4.** No seed comes near the 75% to 82% of before. Year 20 runs from 18.6% (seed 25) to 34.6% (seed 2), a little wider than the 20% to 33% of the four seeds, and does not grow. On seeds 1 to 4 the figures are Stage 34's to the last digit it prints.
- **$3B to $10B is new here.** Bank 2801 goes from 9.7% of its group's fees to 21.6% on average, $1.5B to $9.9B, and leads on all 30 seeds. All its filed fees but $1M are "other" income, which is still a share of assets (STATUS item 115), and it filed no dividend. That is item 4's mechanism; that it is the cause here is inferred, not tested. Phase 12, with item 115.

### Failures, capital raised, and drift
1,400 closures: 773 for capital and 627 for liquidity; 1,362 whole-bank sales, 30 of insured deposits, 8 payoffs, 179 with loss sharing, 46 before marketing. $2,633.1B of assets and $29.35B of cost to the fund, against $192.9B by payoff.

- **Four seeds hold 802 closures and $27.97B of the cost:** 16 (437, $22.78B), 13 (128, $2.32B), 24 (128, $1.72B) and 19 (109, $1.15B), all in and after their severe recessions. Liquidity leads (458 of 802), and 740 of the 802 opened under $3B. Leaving out the regular failures of the next line, at the median those on 16, 19 and 24 had filed 356%, 407% and 438% of capital in commercial real estate, against 213% for all banks; on 13 and 16 they were heavy in homes (37% and 29% of assets, against 18%). Two payoffs on seed 16 with no bid cost $8.1B.
- **The other 26 seeds close 598 banks, and only 71 different ones;** 25 of them make 528. The same five close in the first year of every game: four filed leverage of 2.1% to 2.7% and losses, the fifth runs short of cash.
- **One very large failure:** seed 7, month 185, bank 103, $603B, for liquidity, sold whole to bank 102 on a single bid at a cost of $0.0B. Phase 8 had two of that bank. 6.13.8 stays open.
- **Capital raised.** 13,987 of 18,623 offers funded (2,254 full, 11,733 partial), $2,680.8B gross, $107.2B in fees, $2,573.5B net. 3,416 found too few buyers, 1,195 closed or were barred, 25 recovered. The largest is $78.1B (bank 102, seed 7, month 159).
- **Over twenty years**, means of the seeds: assets $26.7T → $59.8T (4.3% a year), loans $14.2T → $30.5T, securities $5.7T → $19.4T, deposits $21.2T → $51.1T; loans fall from 67% to 60% of deposits. Leverage rises from 9.26% to 10.43% (lowest 7.06%, seed 7, year 12); its tenth percentile goes from 9.11% to 9.36% (lowest 5.30%, seed 16, year 12). Fees fall from 140 to 129 basis points of assets, net interest rises from 309 to 352, return stays level (1.34% to 1.33%). The size of the largest bank is not in the rows; the group over $250B goes from 63.1% to 60.5% of assets.

### Beside Phase 8
| 600 years | Phase 7.5 | Phase 8 | Now |
|---|---:|---:|---:|
| Closures (years 1–10 / 11–20) | 1,558 (698 / 860) | 1,387 (665 / 722) | **1,400 (657 / 743)** |
| For capital / for liquidity | 849 / 709 | 752 / 635 | 773 / 627 |
| Assets of the failed / cost to the fund, $B | 2,363.5 / 28.3 | 3,117.1 / 24.86 | 2,633.1 / 29.35 |
| Offers funded of filed | — | 12,626 of 17,094 | 13,987 of 18,623 |
| Return, mean / efficiency, mean | 1.402% / 55.04% | 1.401% / 55.05% | 1.365% / 55.29% |
| Return of the $1B to $3B group, mean | 1.927% | 1.931% | 1.487% |
| Year 20: loans / securities, $T | 31.48 / 18.60 | 31.48 / 18.50 | 30.49 / 19.42 |
| Year 20: leverage | 10.70% | 10.74% | 10.43% |

**Failures did not fall in Phase 9: 13 more than Phase 8.** The great fall, 171, came in Phase 8. By seed the change runs from −3 to +12 (seed 16) and +8 (seed 24); elsewhere it nets to −7. The economies are the same: the 145 recession years and every window fall as before.

- **From the records.** Stage 34 moved the other banks' fees off a share of their own assets, and its four 20-year games, played with and without the change, lost 0.08 to 0.10 points of return in year 20. This panel gives those four the same returns to the last digit. The three-seed, ten-year check had 51 closures through Stage 33 and has 49 now; its marked rows first move at Stage 34, after its first part.
- **Inferred.** 55 of the 59 years no longer over 1.5% are in the second decade, where fees had fed themselves. Lower earnings would explain lower leverage, and more offers. The loan market opened in Stage 27, which sells mostly to buyers outside the banks, would explain fewer loans and more securities. Neither was isolated on 30 seeds, and no record names a cause for the closures on seeds 16 and 24.
