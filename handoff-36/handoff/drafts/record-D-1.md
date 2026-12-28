## Six supplied strategies and matched experiments

Each command ran once, whole, on GitHub on 28 December 2026, on tree `53f00bdf` (commit a1ee7088). All exited 0. The figures below were
reckoned again from the raw rows, apart from the code that prints them.

**Six strategies.** `pnpm sim:calibrate --layer operations --markets --strategies`. All 60 July–June years were played to their twelfth
month and none records a failure. In every year pretax less tax is net, and provision is net charge-offs plus the change in reserves, both
to the cent. Income and cost by account add up to the year, the reserves carry over all 720 months, and return and margin are the year's
flows over its mean stocks. The ten years add up to the totals here. Stocks at month 120. $M. **Phase 8's figure is in brackets.**

| Strategy | Assets | Loans | Deposits | Equity | Net, ten years | Provision | Deposit interest |
|---|---:|---:|---:|---:|---:|---:|---:|
| Consumer | 391.766 (383.330) | 208.667 (207.338) | 354.460 (345.268) | 36.128 (36.888) | 8.343 (9.101) | 15.270 (13.900) | 11.759 (11.686) |
| Growth | 674.367 (842.481) | 341.465 (422.174) | 635.289 (800.397) | 37.492 (40.113) | 10.043 (12.990) | 22.106 (22.590) | 21.281 (22.150) |
| Commercial | 315.964 (294.802) | 190.080 (189.727) | 281.676 (263.281) | 33.568 (30.982) | 5.374 (2.695) | 9.701 (11.959) | 11.478 (11.201) |
| Conservative | 341.244 (334.020) | 169.438 (169.755) | 303.156 (295.674) | 37.250 (37.537) | 9.339 (9.604) | 9.474 (8.482) | 9.252 (9.325) |
| Above | 762.972 (777.828) | 327.746 (327.315) | 729.872 (744.013) | 31.340 (32.152) | 3.301 (4.155) | 21.744 (19.641) | 32.146 (32.737) |
| Manual | 597.897 (607.523) | 211.211 (222.184) | 577.266 (586.126) | 19.192 (19.985) | −9.268 (−8.488) | 19.701 (17.959) | 43.881 (44.217) |

| Strategy | Pretax / tax, $M | Year-five return on assets | Year-ten margin / return / efficiency | Leverage, month 120 | Growth held, months |
|---|---:|---:|---:|---:|---:|
| Consumer | 11.813 / 3.469 | 1.294% (1.267%) | 3.417% / 0.759% / 64.27% | 9.465% (9.854%) | 0 (0) |
| Growth | 15.217 / 5.173 | 0.792% (0.771%) | 3.257% / 0.357% / 68.72% | 5.760% (4.954%) | 17 (0) |
| Commercial | 6.806 / 1.433 (3.137 / 0.442) | 2.248% (0.930%) | 3.145% / 0.834% / 66.75% | 10.784% (10.664%) | 0 (0) |
| Conservative | 12.440 / 3.101 | 1.231% (1.207%) | 3.256% / 0.762% / 67.13% | 11.135% (11.434%) | 0 (0) |
| Above | 6.679 / 3.379 | 0.878% (0.854%) | 2.510% / 0.193% / 74.90% (77.81%) | 4.174% (4.205%) | 11 (9) |
| Manual | −7.389 / 1.879 | 0.570% (0.555%) | 1.762% / −0.374% / 107.54% (109.63%) | 3.217% (3.295%) | 25 (24) |

**Why Consumer moved.** Consumer is the standard game: same hash, `51a5881f26086403`, and same figures as Stage 34's. Each step has its record.

| Step | Net, ten years | Change | Provision | Assets, month 120 |
|---|---:|---:|---:|---:|
| Phase 8 | $9,100,942.66 | | $13,899,944.45 | $383,329,667.81 |
| Stage 27, the other banks trade loans | $9,215,924.10 | +$114,981.44 | $13,959,384.45 | $383,685,392.32 |
| Stage 33, storms in five months; no supplier fails | $8,093,531.53 | −$1,122,392.57 | $15,208,415.76 | $391,990,116.34 |
| Stage 34, a reserve on loans one payment behind | $8,025,148.28 | −$68,383.25 | not recorded | not recorded |
| Stage 34, all missed interest paid | $8,352,598.90 | +$327,450.62 | $15,280,705.01 | $392,134,009.63 |
| Stage 34, the other banks' fees by business | $8,343,308.38 | −$9,290.52 | $15,269,934.62 | $391,766,367.65 |

**Why the other five moved: the record does not say.** No stage since Phase 8 played them. They run on the same engine, so the same changes
reach them, but no size can be given to any one. What this run itself shows:
- **Growth** is $168M smaller, and its growth was held for 17 months where it never was. It lost $4.63M in year seven on $8.27M of provision,
  closed that year at 4.819% leverage, under 5%, and all 17 months fall in years eight to ten. The output does not name what held it.
- **Commercial** earns twice as much, $2.68M more. $2.26M less provision is most of it. In years four and five $1.9M of business loans
  fell behind, $0.93M was set aside in months 46 and 47, and $0.91M came back in months 48 and 50 as they caught up. Year five so has a
  provision of −$0.55M and a tax release of $0.23M in month 51. Without the release its return is 2.055%.
- **Conservative, Above and Manual** set aside $1.0M to $2.1M more and earn $0.3M to $0.9M less, the direction Consumer moved.

**Deposit volume.** 58 rows (6 fixed fields, 36 paths, 16 single changes), no failure. New money rises with the rate in all six fixed
fields, the same dollars as in 22 §3.2. Means of the six paths, month 24 and then twelve months after the reset:

| Offer against the market | Deposits, $M | Net income, two years, $M | Deposits after the reset, $M |
|---|---:|---:|---:|
| At it | 31.33 (31.32) | −2.658 (−2.662) | 44.76 (44.76) |
| +225 bp | 73.67 (73.69) | −3.826 (−3.831) | 72.48 (72.49) |

The program is unchanged since Phase 8. The banks differ by up to $0.02M here, and no record names which stage did it.

**Matched credit.** 86,400 rows, 1,200 books of 72 months. Gross less recovered is net, and every reserve rolls. Net charge-offs over what was lent:

| Path | Player / other banks | Phase 8 |
|---|---:|---:|
| Flat | 1.530% / 1.249% | the same |
| Mild | 2.034% / 1.647% | the same |
| Severe | 5.655% / 5.212% | the same |
| Prolonged, and its worst books | 9.203% / 8.607%; 37.17% / 42.05% | the same |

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
