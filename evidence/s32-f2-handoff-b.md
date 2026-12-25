# Stage 32 (Processing), correction round 1: hand-over
Main tree, on 06e7a26c, uncommitted, nothing staged. All of `fix-2.md` is done, but for two of p1's points that are logged (section 5). 19:35 to 20:12 UTC, 37 minutes: over the 30, mostly runs met by the clock on a shared machine.
**Before the records are saved: section 3 changes figures already written in them, the first column of the study included.**

## 1. What changed, and the test of each
Every test named here was seen to fail without its repair, on its last version, for its own reason, but for the guidance’s two sentences, which are looked for by their words.

| Point | Change | Files | Test |
|---|---|---|---|
| 1. Market price | `servicesMarket(q, prices)` is the one figure: $9,000 and $10,000 raised with the price level. The least and the most (twice) are judged at the launch by `offMarket`, and again on load at the price level of the month it was signed, read from the economy's own record. `shareOf` bills it. The view (`breakEven.market`) and the guidance show it. The refine in the config schema is gone: a schema knows no price level | config `data-services.ts`; sim `data-services.ts`, `data-services-economics.ts`, `lifecycle.ts`, `validation.ts` (one line each) | new `data-services-late.test.ts`: launches in months 8, 117, 262, and one signed in 8 and renewed in 100; every charge by hand, saves; config test at 1.3: $9,000 refused, $11,700 taken |
| 2. Study | The bank's row and the company's from one split; one charge, of the twelve months measured, for all five bases | `bin/data-services.ts`, `-study.ts`; `bin/capital-markets.ts` (`wouldShare` takes the name of a row beside; its other callers give none and are unchanged) | `-study`: each pool split again by hand, its parts are the pool |
| 3. Restart | `exposure = paid ? 0 : …` in `deliberate`. Only this line passes `paid`. A restart brings no outlay of its own; the board's confidence still counts | `governance/consent.ts` | `-orders`: a $16M bank, parent under $20M, stopped, paid, restarted |
| 4. Staffing by hand | `handedTo`: from a policy or a department head to manual, `people` is the team in force with those on their way. The load check uses the same function, and is stricter than before | `data-services.ts`, `loop.ts` | `-group`: by area and by style, given back the same month, another figure in the patch, hires on their way, a changed save |
| 5. Five rules | Tests only, the code was right | none | `-test`, "what a month is held to", four tests for the five rules |
| 6. Old tax figures | All seven are proved for every kept month: the company has no forecast and no bonds, so support, carry and premium are nil and its reserve stands. Nothing went into the known list | `data-services.ts`, `unsupported` | `-orders`, two tests |
| 6, found beside it | From the 36th month `trailing`, the income of three years, of an old month loaded altered too. The probes stop short of that age. It is now the sum of 36 returns, or refused | same | same; the probes have a start `old` |
| 7. Guidance, forecast | Two sentences: today's least and most, and that the bank gains on the hours it lends. A processor closed in an earlier month is null in a forecast | `data-services-economics.ts`, `selectors.ts` | `-group`, `-game` |

No saved field, no figure of config, no version, account, pin or budget moved.

**A choice in point 1 to know of.** The agreement has always been raised 3% a year, but from the opening. It is now raised for each full year **since it was signed**; otherwise one signed early and renewed late would still open under the market. A game keeps no price level of the signing beyond 20 years, so the bill is held to the market's price **of the month** (or the quote raised 3% a year, if more) and never over the signed price. No new field was needed.
- Under the market at most: 3.6% in year 1, 0.4% in year 10, 0.7% in year 22 and 1.3% renewed (it was 21% and 36%). What is left is a year whose prices rise over 3% before the next raise.
- A renewal is not refused for its price. A long time of inflation over 3% would leave any running agreement behind: a default, below.
- An agreement signed over 20 years ago can no longer be judged on load, and is taken.

## 2. Tests of my own that I changed
Config test (bounds now at a price level), the hand invoice (raises from the signing) and `shareOf` by hand (a price level), the study's counts. `bin` helpers ask launches at today's prices. No inherited test was touched.

## 3. The study's five bases, usual price and pace
Measured a month over the charge of $30,428.45: kept $26,450.21 by revenue and $23,382.76 by risk weight; would carry **$184,337.10 and $162,651.34**.

| | Own costs | Kept, revenue | Kept, risk weight | Would carry, revenue | Would carry, risk weight |
|---|---:|---:|---:|---:|---:|
| Accounts to break even | 129,321 | 144,895 | 139,693 | **251,877** | 238,417 |
| Recovered in month | 75 | 78 | 78 | 105 | 101 |
| Deepest hole | $10.31M | $11.35M | $11.22M | $18.70M | $17.51M |
| Of 18: in the band of accounts / above | 18 / 0 | 18 / 0 | 18 / 0 | 6 / 12 | 12 / 6 |
| Of 18: recovered in ten years | 11 | 10 | 10 | 6 | 6 |

**A miss at the base case: 251,877 accounts by revenue is 1,877 over the band's 250,000.** Kept, and nothing chosen to avoid it. By risk weight it is inside.
- Why it is over p1's 249,253: the charge of the same months. Neither the raise from the signing nor its size moves it: what is charged more is so much less over the charge (p1's basis gives about 251,890 by my arithmetic).
- **Own costs move too**, 126,264 to 129,321: one charge, at work, is used on all five, so that they can be compared. It was the opening month's.
- All 90 cases: break even 90, reached in ten years 79, recovered 43; accounts within 72, above 18; months within 43, never 47. Misses 49: 7 / 8 / 8 / 14 / 12 by basis. The eighth of each kept basis: a high price at 7 requests in a downturn.
- By price, own costs: 170,465 / 129,321 / 86,848. At 15% more the second step undoes the profit from 100,001 to 104,891; at 15% less the third from 200,001 to 202,100.

**The worked examples move with the raise.** Opening month 26: charge $23,836.37 (was $23,536.34), costs $177,319.00. Month 37: costs $301,036.49, margin −$1,036.49, charge $27,329.76, result −$28,366.25, without client 2 −$135,282.49. Sent home $2,414,014.18. The rough world: the charge of month 44 is $30,042.35, of which nothing was paid that month and all stands. Take the rest from `s32/f2/ex.json`.

## 4. Staffing taken back by hand: the other lines (for Stage 34, none mended)
**Proved for the title company** (`s32/f2/title.mts`): three closers allowed, one needed. Under the policy 1 closer, $14,720 a month. Taken back by hand it hires two more: 3 closers from the fourth month, $28,360. `closers` is a bound under a policy and the exact number by hand.

The others I read and did not play. They hire no one by policy, so nobody is let go, but the setting in force is dropped for the player's older one:

| Line | What goes back |
|---|---|
| Title company (price) | A price the rule raised after losses |
| Insurer | A price the rule raised, and the stop on companies' bonds or on buying |
| Syndications | The house's hold and fee under a department head; the hold and fee kept in bounds by a policy |
| Customer swaps, securitization | The lower pace a policy or a department head keeps after a loss |
| Municipal and corporate underwriting, swaps, securitization, community | Only where the player had turned the review off: a department head keeps it on, and by hand the missing review stops intake |

## 5. Logged, not mended
- **Profit by line shows the bank's charge in the line's revenue and price** (`health.ts`). More than a line or two, and the outside margin is already beside it (`dataServices[].service`). For Stage 35's screen.
- **A processor nobody rescues never ends.** The specs have no rule that ends it, and a new gate is the owner's. 9.32.38 stands as written.
- A forecast repeats the last month of the other lines' closed companies: the same line in `selectors.ts`, seen by p1, not mine to change.

## 6. Checks
| Check | Result |
|---|---|
| Related tests, two halves, 24 files, 442 tests | 438 passed. Four met the clock and nothing else (load 9 on 4 cores): `economy-game`'s ten years, two late launches, the tax record. The last two kinds were made lighter (now 6 s at most, and split). All four passed when run again |
| Golden hashes (`save`, `economy-game`) | Hold |
| Typecheck of config and sim; eslint on what changed | 0; 0 |
| 18 new deliberate errors, and 2 old ones reworded | All caught. Two "catches" on the first run were a slip in my own test file; mended, run again and caught for the right reason |
| Probes tried once: `altered` (`earning`, `closed`, `third`, `old`), `late` (0, 109, 254 and 60 renewed), `random 63 moving` | 0 bad. `late 160 renewed` met my 55 seconds and has not finished once |
| `--processing-example` | exit 0, about 10 s |

Not run: the whole suite, the long play, the other examples, the 98 older errors, the full pairs and random play. `web` typechecks: 0.
`probes/errors.json`: 118, every `from` found once. `probes/play.txt`: 195 lines, with six `late.mts` and six `altered.mts old`. `s32/f2/copy` and `copy2` are experiment copies and may go.
In the tree: no report file, nothing staged. The edits in `docs/` and `denovo/README.md` are not mine.

## 7. Texts for the records
- **9.32.24:** The signed prices of the bank's people and platform rise 3% for each full year since the agreement was signed, so one renewed late has kept up. | Raise them from the opening; or follow the bank's pay
- **9.32.31:** as written; the check may be struck out.
- **9.32.34, add:** Both rows are read from one split of the pools, beside the charge of the same twelve months, on all five bases.
- **9.32.35:** The market's quotes for a shared person and the platform rise with the price level. An agreement is signed at the quote of its month or over it, up to twice, and a month is billed at the market's price of that month, never over the signed price. | Leave them at 2026 prices, which let a late launch pay 21% under the market in year 10 and 36% in year 22 | 06 §4.4. `servicesMarket`, `atMarket`, `offMarket`, `shareOf`
- **9.32.36:** Taking staffing back by hand starts from the team in force, those on their way included. | … | `handedTo` in data-services.ts, not `loop.ts`
- **New, by default:** A renewal is not refused for its price, and prices that rise more than 3% a year leave a running agreement behind the market until its next raise. | Ask for new terms at a renewal, or follow prices each month | Its raise keeps up in ordinary times.
- **New, by default:** A forecast shows no month of a processor after the one it closed in.
- **README and log:** the table and figures of section 3. "Six cases of each basis are above the band" becomes twelve by revenue and six by risk weight; "the same seven on each of the two bases as kept" becomes eight. Verification: 118 deliberate errors, 195 probe runs.
- **STATUS open items:** 84, the list of section 4; 85 as it stands; new for Stage 35, the line's revenue with the bank's charge in it.

## 8. After the rechecks (p1-recheck, p2-recheck)
- **Words.** The guidance and the comment of `shareOf` say what is billed; the bill is unchanged. For 9.32.35, in place of "a month is billed at the market's price of that month, never over the signed price": "A person's time is billed at the highest of three prices: the market's that month, the market's as the game opened raised 3% for each full year since the signing, and what the person costs the bank. It is never billed over the signed price, raised the same way. After many years the second can stand well over the market's: 22% to 29% around year 20."
- **Tests, three.** `-game`: "refuses a second notice to a client on its way out as it is signed" (`acceptable`), "gives a built team its feet over the ramp of its launch" (`launchOf`). `-group`: "holds the terms of each month to those of the month before" (`invalidInput`). Each fails with its rule alone taken out. `errors.json` has 121.
