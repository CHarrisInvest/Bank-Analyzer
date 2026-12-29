## Six supplied strategies and matched experiments

Each command ran once, whole, on GitHub on 28 December 2026, on tree `53f00bdf` (commit a1ee7088). All exited 0. The figures below were
reckoned again from the raw rows, apart from the code that prints them.

**Six strategies.** `pnpm sim:calibrate --layer operations --markets --strategies`. All 60 July–June years were played to their twelfth
month and none records a failure. In every year pretax less tax is net, and provision is net charge-offs plus the change in reserves, both
to the cent. Accounts add up to the year, reserves carry over all 720 months, and return and margin are the year's flows over its mean
stocks. $M, stocks at month 120, flows over ten years; holds in months. **Phase 8's figure is in brackets.**

| Strategy | Assets | Loans | Deposits | Equity | Net | Provision | Deposit interest | Year-five return | Leverage | Held |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Consumer | 391.766 (383.330) | 208.667 (207.338) | 354.460 (345.268) | 36.128 (36.888) | 8.343 (9.101) | 15.270 (13.900) | 11.759 (11.686) | 1.294% (1.267%) | 9.465% (9.854%) | 0 (0) |
| Growth | 674.367 (842.481) | 341.465 (422.174) | 635.289 (800.397) | 37.492 (40.113) | 10.043 (12.990) | 22.106 (22.590) | 21.281 (22.150) | 0.792% (0.771%) | 5.760% (4.954%) | 17 (0) |
| Commercial | 315.964 (294.802) | 190.080 (189.727) | 281.676 (263.281) | 33.568 (30.982) | 5.374 (2.695) | 9.701 (11.959) | 11.478 (11.201) | 2.248% (0.930%) | 10.784% (10.664%) | 0 (0) |
| Conservative | 341.244 (334.020) | 169.438 (169.755) | 303.156 (295.674) | 37.250 (37.537) | 9.339 (9.604) | 9.474 (8.482) | 9.252 (9.325) | 1.231% (1.207%) | 11.135% (11.434%) | 0 (0) |
| Above | 762.972 (777.828) | 327.746 (327.315) | 729.872 (744.013) | 31.340 (32.152) | 3.301 (4.155) | 21.744 (19.641) | 32.146 (32.737) | 0.878% (0.854%) | 4.174% (4.205%) | 11 (9) |
| Manual | 597.897 (607.523) | 211.211 (222.184) | 577.266 (586.126) | 19.192 (19.985) | −9.268 (−8.488) | 19.701 (17.959) | 43.881 (44.217) | 0.570% (0.555%) | 3.217% (3.295%) | 25 (24) |

Year-ten efficiency, Consumer to Manual in that order: 64.27%, 68.72%, 66.75%, 67.13%, 74.90% (77.81%) and 107.54% (109.63%).

**The change by stage.** The same command was run on GitHub at the commits of Stage 32, Stage 33 and Stage 34's first part; their 180 years tie too, and
Consumer comes out as each stage recorded it. Changes in $M, the last three columns in basis points and months:

| | Step | Net | Assets | Loans | Deposits | Equity | Provision | Deposit interest | Year-five return | Leverage | Held |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Consumer | to 32 | +0.115 | +0.356 | −1.360 | +0.245 | +0.120 | +0.059 | −0.095 | 0.0 | +2.1 | 0 |
| | 33 | −1.122 | +8.305 | +2.863 | +9.432 | −1.130 | +1.249 | +0.179 | +1.3 | −48.0 | 0 |
| | 34, part 1 | +0.259 | +0.144 | +0.007 | −0.126 | +0.259 | +0.072 | −0.007 | +1.4 | +6.3 | 0 |
| | 34 to 36 | −0.009 | −0.368 | −0.180 | −0.358 | −0.009 | −0.011 | −0.004 | 0.0 | +0.7 | 0 |
| Growth | to 32 | +0.212 | −4.922 | −2.489 | −5.122 | +0.223 | +0.007 | −0.330 | +0.1 | +5.3 | 0 |
| | 33 | −3.505 | −163.150 | −78.254 | −159.579 | −3.182 | −0.601 | −0.530 | +1.5 | +70.0 | +17 |
| | 34, part 1 | +0.361 | +0.288 | +0.163 | −0.091 | +0.356 | +0.120 | −0.005 | +0.5 | +5.2 | 0 |
| | 34 to 36 | −0.015 | −0.330 | −0.129 | −0.316 | −0.018 | −0.010 | −0.004 | 0.0 | +0.1 | 0 |
| Commercial | to 32 | +4.458 | +41.043 | +18.538 | +36.401 | +4.399 | −3.330 | +0.650 | +78.1 | +2.3 | 0 |
| | 33 | +0.361 | −7.510 | −4.077 | −7.836 | +0.303 | −0.943 | −0.207 | +10.8 | +36.8 | 0 |
| | 34, part 1 | −2.093 | −6.400 | −5.508 | −4.235 | −2.089 | +2.087 | −0.038 | −0.6 | −45.5 | 0 |
| | 34 to 36 | −0.047 | −5.971 | −8.600 | −5.935 | −0.028 | −0.072 | −0.127 | +43.5 | +18.3 | 0 |
| Conservative | to 32 | +0.088 | +0.290 | −1.494 | +0.200 | +0.083 | +0.024 | −0.249 | −0.6 | +1.5 | 0 |
| | 33 | −0.567 | +7.090 | +1.295 | +7.661 | −0.584 | +0.931 | +0.184 | +1.9 | −38.2 | 0 |
| | 34, part 1 | +0.224 | +0.130 | +0.005 | −0.102 | +0.224 | +0.043 | −0.006 | +1.1 | +6.2 | 0 |
| | 34 to 36 | −0.010 | −0.287 | −0.123 | −0.276 | −0.010 | −0.006 | −0.002 | 0.0 | +0.6 | 0 |
| Above | to 32 | +0.231 | +0.191 | −0.961 | −0.030 | +0.236 | +0.122 | −0.285 | +0.1 | +2.9 | 0 |
| | 33 | −1.379 | −14.770 | +1.663 | −13.530 | −1.349 | +1.881 | −0.287 | +1.3 | −10.1 | +2 |
| | 34, part 1 | +0.307 | +0.217 | +0.013 | −0.105 | +0.311 | +0.116 | −0.006 | +1.1 | +3.9 | 0 |
| | 34 to 36 | −0.014 | −0.494 | −0.284 | −0.476 | −0.010 | −0.017 | −0.012 | 0.0 | +0.1 | 0 |
| Manual | to 32 | +0.143 | −7.165 | +1.441 | −7.285 | +0.136 | +0.168 | −0.139 | 0.0 | +6.3 | +1 |
| | 33 | −1.287 | −2.248 | −16.513 | −0.988 | −1.293 | +1.434 | −0.168 | +0.5 | −20.4 | 0 |
| | 34, part 1 | +0.368 | +0.248 | +4.104 | −0.130 | +0.369 | +0.152 | 0.000 | +1.0 | +6.0 | 0 |
| | 34 to 36 | −0.004 | −0.462 | −0.006 | −0.457 | −0.004 | −0.011 | −0.029 | 0.0 | +0.2 | 0 |

*By the stages' records.* **To 32:** the other banks trade loans (27), the one stage up to 32 that moved the standard game. **33:** storms. **34, part 1:** a reserve on
loans one payment behind (Consumer −$0.068M) and all missed interest paid (+$0.327M). **34 to 36:** the other banks' fees by business; 35 and 36 leave the standard game as it was.
*Shown in the rows:* late loans jump in months 31, 78, 97, 111 and 116 in the five with consumer loans (Stage 33 records five storm months), and in 109 in Growth alone. Provision is the first line to
move by thousands, in year three. The largest cost falls in the last year (Consumer −$0.73M of −$1.12M). Manual makes no loans in month 117, just after a storm, where it made $8.5M before the storms: its fewer loans start there. *Inferred:* that nothing else in a step moved the other five.

**Growth's 17 months held** begin at Stage 33. *Shown:* year seven, with the storm of month 78, takes $0.44M more provision; its loss goes from $4.07M to $4.63M and leverage at month 84
from 4.99% to 4.81%. In month 92 new lending drops to $1.9M from $13.0M before the storms, and the holds run five months in year eight and seven in year nine, then five in year ten. Net interest is $2.59M lower in year nine
and $4.69M in year ten, against $1.05M and $2.47M of cost saved: those two years are $3.41M of the $3.51M lost. *Inferred:* a formal agreement after an exam. Capital
is over the minimum at each year's close, no penalty was paid as with a consent order, and the business plan ended at month 36. Leverage was under 5% before too, so what tipped the rating is not known.

**Commercial's doubled net** was there by Stage 32: +$4.46M, $3.33M of it less provision. Since then it has lost $1.78M. *Shown:* a few large loans decide it. At Stage 33 a $1.1M loan closes a month
later in month 11, before any storm reached the bank, and other loans follow. At Stage 34's first part a $2.7M property loan falls behind in month 87 and loses
$1.0M in month 90, and year eight takes $1.44M more provision. In the last step $1.9M of business loans fall behind: $0.51M more is set aside in month 47
and taken back in month 50, which moves $0.5M from year four to year five and its return from 1.81% to 2.25%. *Inferred:* cents of difference change which loans are made and fail,
so its steps measure luck more than the stages. Which stage up to 32 moved it is not shown.

**Consumer and Conservative, further over 1.1% in year five.** Most of the miss is Phase 8's: 16.7 of 19.4 bp and 10.7 of 13.1. *Shown:* storms add 1.3 and 1.9 bp, the repairs 1.4 and 1.1. After month 31 the bank holds
some $1.6M to $2.4M more deposits and $1.6M to $1.8M more loans in year five, worth $73,000 and $62,000 of net interest; the repairs add $41,000 and $34,000. *Inferred:* the deposits and loans are the aid and rebuilding a storm brings for three years.

**Deposit volume.** 58 rows (6 fixed fields, 36 paths, 16 single changes), no failure. New money rises with the rate in all six fixed
fields, the same dollars as in 22 §3.2. Means of the six paths, month 24 and then twelve months after the reset:

| Offer against the market | Deposits, $M | Net income, two years, $M | Deposits after the reset, $M |
|---|---:|---:|---:|
| At it | 31.33 (31.32) | −2.658 (−2.662) | 44.76 (44.76) |
| +225 bp | 73.67 (73.69) | −3.826 (−3.831) | 72.48 (72.49) |

The program is unchanged since Phase 8. The banks differ by up to $0.02M here; no record or run says which stage did it.

**Matched credit.** 86,400 rows, 1,200 books of 72 months. Gross less recovered is net, and every reserve rolls. Net charge-offs over what was lent, player / other banks:
flat 1.530% / 1.249%, mild 2.034% / 1.647%, severe 5.655% / 5.212%, prolonged 9.203% / 8.607%, the worst prolonged books 37.17% / 42.05%. All are Phase 8's.
$1M and $1B agree to a billionth of a dollar in $1M. Losses are the same to every digit Phase 8 printed; **the player's highest reserve is not**. On 22 §5.2's cells it is a little
higher (home loans, severe: 23.09% of what was lent, from 22.79%; car loans 4.27%, from 4.20%). This fits Stage 34's reserve on loans one
payment behind, though no run sets the two apart. The other banks' reserves are 22's own.

**Profitability.** 558 records of 98 paths, all tying to the cent. 95 end active. Three end when the board removes the chief executive, all Manual:
month 93 of the H5-A game and month 57 of both falling-rate paths. Their last records cover nine months. No bank failed and no other bank closed.
Every one of these counts and months is identical to Phase 8's.

**History profiles.** All four ended with every check passed: annual statements after a reload, reload hash, full and packed forecast, and a
month more on each side. Compressed save / forecast packet, bytes, and the save's growth since Phase 8:

| Book | Year 10 | Year 30 | Year 50 |
|---|---:|---:|---:|
| Standalone | 385,217 / 76,955 (+19.9%) | 950,342 / 76,823 (+21.9%) | 1,486,124 / 76,630 (+22.5%) |
| Holding company | 451,601 / 79,186 (+15.3%) | 1,136,681 / 79,144 (+16.0%) | 1,793,492 / 78,855 (+16.1%) |
| Rated group with dividends, debt and shares | 467,725 / 79,752 (+12.8%) | 1,216,027 / 82,115 (+13.0%) | 1,921,321 / 82,601 (+12.7%) |
| Premier listing | 414,313 / 81,580 (+16.4%) | 1,009,742 / 80,005 (+13.9%) | 1,581,953 / 79,103 (+12.2%) |
| Repeated share sales | 442,255 / 90,767 (+14.0%) | 1,103,031 / 89,187 (+11.1%) | 1,721,423 / 79,368 (+9.7%) |
| Its orders / registers | 33 / 34 | 113 / 113 | 170 / 169 |

A save grows by a few thousand bytes a year more than it did. Stage 5 records one cause, the history of every close by business (save 74); the chart
has 34 more accounts besides. How much is each is not measured. A packet stays between 77 and 91 kB at any age, 2.5% to 4.6% larger. Orders,
registers, 96 positions, 197 reviews, 852 postings and 91 dividends paid are identical to Phase 8's.

**Group example.** Four months by hand: $1,000 earned less $270 tax; $400 declared, then paid; $300 to holders; $1,000 of shares less $30. The parent
ends with $1,070 of cash and the group with $13,400 of cash, $2,000 of debt and $11,400 of equity, as in Phase 8 Stage 1. Every sheet balances.

**Against 22 §5's reference.**

| Reference | Result |
|---|---|
| Conservative consumer bank, a profit by month 18–36 | **Held.** First profitable quarter ends in month 21, for Consumer too. Losses return until month 33. The quarter to month 36 earns $45,748 (Consumer $60,405) |
| The same, return on assets of 0.6–1.1% by year five | **Missed, too high.** 1.231%, 13.1 bp over (Phase 8 10.7). Consumer 1.294%, 19.4 bp over (16.7). Margins are 4.52% and 4.68% where the median peer has 4.16%, and provision only 0.18% and 0.32% of assets. No tax release falls in the year. The median peer earns 1.40%, itself over the range. It does not last: both lose money in year seven and earn 0.76% in year ten |
| Aggressive rate buyer, commercial: grows faster | **Held in 13 of 14 invented paths** against Commercial. Missed in the H5-B game, $75.8M of deposits against $84.8M, with growth held for 40 months |
| The same, fails more in downturns | **Missed.** Neither fails in any path, so no difference in failures is seen. In the six falling-rate and adverse paths the buyer loses $0.10M to $0.29M more and ends with 1.9 to 3.3 points less leverage, but still 26% or more. A $30M start over five years is too much capital to fail, and 14 paths give no odds. Phase 12 |
| Mortgage banker without staffing discipline | **Not tested.** The business is there since Stages 4 to 7. No scripted player runs it. Phase 12's scripted strategies (23) |
| Serial acquirer; failed-bank buyer | **Not testable.** Buying banks is Phase 10's |

**Distinguishable, and none best at everything: held.** On the supplied data Growth leads in net income and loans, Above in deposits and assets, Conservative
in leverage, CET1 ratio and the mildest worst year, Commercial in return in years five and ten, Consumer in margin, efficiency and return on equity in year ten. Manual leads
in none of these. Over the 14 invented paths the highest net income falls to Above in four, Commercial in four, Consumer in three and Manual in three, and
Manual is also last in seven. One supplied economy and two invented seeds are few: this rules out no dominant strategy elsewhere. In two paths
(H5-A severely adverse, H5-B rising rates) Growth paid about $10,900 in year four and no office followed: it ends as Consumer does, within $3,000 of deposits. The output does not say why.
