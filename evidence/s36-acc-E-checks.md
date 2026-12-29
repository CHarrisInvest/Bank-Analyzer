# Unit E: how each figure was reckoned

From this folder, Python 3 alone; nothing is played. Each script takes the parts' logs by default, or the whole log as its argument.

| Script | What it does | Result, whole run and parts |
|---|---|---|
| `load.py` | Reads the logs. Cuts the list of failures into seeds by the yearly counts; stops on an unread line or a count that differs | 600 H5, 600 Capital, 1,400 failures, 78 windows |
| `e1.py` | Every identity of the H5 and Capital rows, the bridge from the two years' own figures, printed rows | misses 0; largest gaps printed |
| `e2.py` | Gates, classes of year, windows, by seed beside Phase 8 | quiet 370 / 336; mild 5, moderate 17 |
| `e3.py` | Drift, HHI, rates, credit, fees by size, placements, resolutions | no placement breaks a rule |
| `e4.py` | Years outside the ranges (`outside.csv`), efficiency, the three-seed check, who fails (`failures.json`, indexes only) | 141 years |
| `e5.py`, `e6.py`, `seeds.py` | Four games beside Stage 34; the banks as filed, from the shipped seeds | equal to the digit printed |
| `table.py` | The table by seed | `table.md` |
| `compare.py WHOLE` | The whole run beside the parts, byte for byte; exit 1 on any difference | **the whole run: SAME, exit 0**; a changed digit or a missing line is caught |

Sums (SHA-256, payloads in order, one LF each): H5 `8c00fb63f15740851417ebfd3bb2edeb61a34c556a67bf12c96ba8257f442610`; Capital `9ed0ad3668fc1dcf0df178c90ed289470ab88558f3ba21e33e8e1acd5b8434fe`; failures `610ac46c8d65fc0ab4b1eb525a2890e90784a09497085a8af64c292b47e7a326`.

**The whole run** (`../../long1w/long-panel.log`, exit 0, PASS): `compare.py` finds the same bytes. `e1.py`, `e2.py`, `e3.py` and `table.py` print the same on it as on the parts. `e4.py` differs in the efficiency medians alone, as it must: one printed table in place of the mean of ten. Two figures of the first draft are corrected from it:
- Under $100M, year 16 is marked too (the parts' rounded mean was 4.98 points; the run says over 5).
- Assets of the failed are $2,633.1B. The list, rounded to $0.1B a bank, had added up to $2,633.9B.

Limits
- Recession windows are the tool's printed ones: the rows hold the year's worst severity, not the month or the kind. The windows cover exactly the 145 recession years of the rows, and every worst count was recounted.
- Median efficiency by size is not in the rows, so that gate rests on the run's own table and line.
- One earning-assets identity was first held to 2 cents and missed on 272 rows by 11 cents at most on some $27T to $70T. That is the rounding of doubles in a sum over 4,249 banks; the limit is now 2 cents plus 1e-14 of assets.
- Phase 8's own rows are not kept in the repository: its side is its written record.
- Not in the rows: a single bank's assets, dividends or losses; losses by product or region.
