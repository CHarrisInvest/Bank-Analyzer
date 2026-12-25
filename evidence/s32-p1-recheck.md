# Stage 32 Processing — recheck of part p1 after correction round 1

Candidate `side/w32b`, tree 26a39761, not edited. Scripts and logs: `s32/p1/r/`. Limited to the fixes and what they touch.

## Verdict: PASS. Both blocking findings are mended. One finding is left, not blocking: a sentence of the guidance is not true for an old agreement.

## The two blocking findings
**P1-1, the market's price: mended.** Played in a moving economy, with the charge worked again by hand each month.

| Processor working in month | Price level | $9,000 still taken? | Billed for a person's time | Market's price that month |
|---|---|---|---|---|
| 117 | 1.260 | no | $11,337 | $11,363 |
| 262 | 1.554 | no | $13,993 | $14,024 |

- Signed at the very least and at twice it in 25 months between months 8 and 224: 50 agreements taken, a cent outside refused each time, every save loaded that month, the next and four months on (`sign.mts`).
- One signed in month 8, lapsed, renewed in month 226 and worked to month 261, past the 20 years for which the economy's record is kept: all 61 saves loaded.
- Both books, the elimination, the claim's limit and cover, tax, capital and profit by line tie to the cent in 8 more random games, 614 months, each month saved and loaded (`b.mts`).
- How far under the market a running agreement can fall: 13 economies of 27 years, every month of signing, up to 20 years after (`infl.mts`). At worst 4% to 6% in most games and 8% in one, in a stretch of high inflation before the next 3% raise. It was signed at the market's price and has a fixed yearly raise, so Regulation W's market terms are met. The builder's default says so.

**P1-2, the study: mended.** Both rows come from one split; split again by hand, pool by pool, they give $184,337.10 and $162,651.34 a month over the charge, the study's figures (`st.mts`). One charge of the same twelve months, $30,428.45, stands on all five bases. My own worksheet (`study.py`) agrees with all 64 printed rows, and finds the same 49 misses and no other.

| Usual price and pace | Own | Kept, revenue | Kept, risk weight | Would carry, revenue | Would carry, risk weight |
|---|---|---|---|---|---|
| Break-even accounts | 129,321 | 144,895 | 139,693 | 251,877 | 238,417 |
| Recovered in month | 75 | 78 | 78 | 105 | 101 |
| In the band / above, of 18 | 18 / 0 | 18 / 0 | 18 / 0 | 6 / 12 | 12 / 6 |

251,877 is over the band by 1,877 and is named as a miss. It is right: my 249,253 rested on the opening month's charge, which this round replaced as I had asked.

## Not blocking, to mend before the records are saved
**After years of ordinary inflation an old agreement is billed well over "the market's price of the month".** `sim/src/businesses/data-services.ts`, `shareOf`, the term `up(q.affiliate.person)`; the sentence is in `data-services-economics.ts`, `guidance`.
- The bill takes the higher of today's quote and the **2026 quote raised 3% a year since the signing**. Prices in this game rise by about 2.4% a year, so for an agreement of the first years the second overtakes the first and pulls away.
- Played: signed in month 8 at the least, billed in months 231 to 251 at $15,322 to $16,255 a person, where the market's price is $12,369 to $12,642 and the person costs the bank $9,099 to $9,213. That is 22% to 29% over the market.
- Over 13 economies the most it reaches by the 20th year is 1% to 29%, about 13% in the middle one. It is small in the first years. It needs an agreement of the game's first years that is still running.
- The guidance says the charge is "at the market's price of the month, or at what a person costs the bank if that is more". For such an agreement that is not so. The text drafted for 9.32.35 says the same, and `fix-2.md` point 1 asked that the bill and the guidance read one figure.
- **Why it does not block:** the bill is never over the signed price as raised, which is what was agreed and shown. Regulation W forbids terms worse for the bank, not better ones. The bill stays within what the bank pays those people, and the group is untouched.
- **Mend, either:** drop `up(q.affiliate.person)` from `shareOf` (the bill is then at the market's price or the bank's cost, never over the signed price, and the sentence is true); or say in the guidance and in 9.32.35 "or the opening price raised 3% a year since the signing, where that is more".

## The rest of what was asked
| Point | Result |
|---|---|
| The other new sentence of the guidance | True: a person who costs the bank less than is billed leaves it a gain, and the group has none of it. Today's least and most are the figures that are accepted |
| The gain, now that the market's price follows prices | Larger: $9,700 a month in month 262 (time worth $30,000 billed at $39,700). Still bounded by what the bank pays those people |
| The seven old tax figures, `trailing` and the forecast | 108 changes over a history of 58 months, old and new rows: none loads (`alt.mts`) |
| No good save refused past three years | 614 months, each loaded, up to 100 months of life, with income of three years worked by hand at each quarter; a bounded packet every fifth month forecast the same |
| The reserve "always stands" | True in play: profitable processors with three good years never had a forecast to release it on |
| A closed processor in a forecast | Shown in the month it closes, nothing after. No row of another month in any forecast |

## Not covered
GitHub's log for this tree was still empty when I finished. Restarts, staffing taken back by hand and the board's rule are p2's. I did not run the builder's tests or deliberate errors.

**PASS**
