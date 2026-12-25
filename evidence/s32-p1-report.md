# Stage 32 Processing — full review, part p1: money, tax, capital, reports, study

Candidate `side/w32`, tree fd40256b, not edited. Scripts and logs: `s32/p1/` (`run.sh SCRIPT ARGS` starts one from the candidate).

## Verdict: FAIL. 2 blocking, both small in money, both quick to mend. 7 not blocking.

The books hold. Every client bill, credit, deposit, conversion, leaving fee, late and lost bill, tax return, group total and capital figure I worked out for myself came out the same to the cent. What fails is the price the bank charges a processor that is opened late in a game, and two of the study's five bases.

## Blocking

### P1-1. "The market's price" for shared people and platform stays at 2026 prices, so a processor opened later is undercharged by the bank
`config/src/data-services.ts`, `servicesMandate` (the bounds "Outside market terms"); `sim/src/businesses/data-services.ts`, `shareOf` (`up` counts years from the processor's own launch); `sim/src/businesses/data-services-economics.ts`, `servicesQuote` (the quote before a launch).
- The quotes ($9,000 a person, $10,000 for the platform) are raised 3% a year from the launch, never from the start of the game. Everything else in the business (clients' prices, licence, steps, conversions, wages) follows the price level.
- So the least price that may be signed is the 2026 price for ever, and the "market's price" that `shareOf` compares it with is the 2026 price too. The rule "at what a person costs the bank if that is more" does not help, because the signed price caps it.
- Played by the game's own rules (`late.mts`, invented bank in a moving economy, least terms signed):

| Processor first charged | Price level | Billed for time | What that time cost the bank | At the market's price then | Platform billed / at the market's price then |
|---|---|---|---|---|---|
| month 117, 2 people | 1.260 | $18,000 | $17,048 | $22,727 | $10,000 / $12,600 |
| month 262, 3 people | 1.554 | $27,000 | **$31,701** | $42,074 | $10,000 / $15,540 |

- Under the market by 21% in year 10 ($7,300 a month) and by 36% in year 22 ($20,600 a month), when the bank also bills under its own cost.
- The affiliate is favoured, which A3 ("market terms before elimination"), 06 §4.4 ("Require market terms") and the stage's own config text ("a subsidiary may not be favored") forbid. The claim and the bank's income are taken as made on market terms (`marketTerms: true`).
- **How often:** every launch signed at or near the least price once prices have risen, more each year. A processor opened in the first years is right: its 3% a year keeps up. A player may avoid it by signing up to twice the quote, but nothing shown says today's market price. The sum is small beside the bank's capital, and nil in the group.
- **Mend:** raise both quotes by the price level at the signing: hold the signed terms to that when the launch is submitted, and start `shareOf` and `servicesQuote` from it. One test: a launch at a price level of 1.3 at $9,000 is refused, and at $11,700 taken.
- To look at with it: a bank of $10B, the size the catalog advises, pays $8,535 (operations) and $12,709 (technology) a person at the opening, so at the $9,000 quote it can bill under its own cost from the first month (`pay.mts`). The signed price caps it by design; the text that the charge is "at what a person costs the bank if that is more" is then not true.

### P1-2. Two of the study's five bases count part of the bank's shared costs twice
`sim/bin/data-services-study.ts`, `installed` (`costs.kept[by] + costs.would[by]`); `sim/bin/data-services.ts`, `measured`.
- `kept` is what the bank's own row of the line bears when the company's people and work weigh nothing. `would` is what the company bears when they do weigh. In that second split the bank's row bears less, because the same pools are now shared with the company. The study adds the first figure to the second, so more than the whole of each pool is handed out.
- Shown with the engine's own `allocate`, both rows read from the one split that `wouldShare` makes (`st.mts`), and again by hand, pool by pool:

| A month, beyond the charge | By revenue | By risk weight |
|---|---|---|
| Bank's row, company weighing nothing | $56,991 | $54,012 |
| Bank's row, in the split where the company weighs | $31,988 | $30,435 |
| Company, same split | $182,814 | $162,705 |
| Study uses (less the charge of $29,489) | $210,316 | $187,228 |
| Right | **$185,313** | **$163,651** |
| Too much | $25,003 | $23,577 |

- What it does to the results (`study.py`, my own worksheet, default 18 cases a basis):

| Usual price and pace | Break-even accounts, study | Right | Month recovered, study | Right | Cases above the band, study | Right |
|---|---|---|---|---|---|---|
| Would carry, revenue | 264,185 (above) | **249,253 (within)** | 110 | 104 | 12 of 18 | 6 |
| Would carry, risk weight | 250,102 (above) | **235,803 (within)** | 104 | 99 | 12 of 18 | 6 |

- So the tally's 24 cases above the band are 12, both base cases change verdict, and one more case recovers. The records are about to say "$182,800 and $162,700 more"; it is $157,800 and $139,100 more. D7 asks for a fully allocated break-even, and `data-services-study.test.ts` pins the wrong sum.
- **How often:** always; it is in the printed study. No play is touched. The view uses `kept` alone, and that is right.
- **Mend:** read the bank's row and the company's from the one split, less the charge; one test that the rows of a pool add up to the pool. Correct the tables and causes.

## Not blocking
1. **The study mixes two months' charges.** The common costs "beyond the charge" are measured against a charge of $29,489, then set beside the opening's charge of $23,536. By revenue and by risk weight the total is $5,953 a month short of what the row bore: 144,945 accounts for 138,463, and 139,782 for 137,142. Inside the band. Easy to mend with P1-2 by using the charge of the same twelve months.
2. **Profit by line shows the line's revenue with the bank's own charge in it.** In the quiet game: revenue $297,054 where clients were billed $270,300, and a price of 20.6 cents a transaction where clients pay 18.75. Costs are higher by the same sum, so profit, capital and RAROC are right, and the margin on outside clients is shown apart. Worth a word on the screen at Stage 35. `businesses/health.ts`.
3. **The gain is not said in words.** See the answer below. The view shows the bank's pay, the bill and the hours lent, from which it can be worked out. The guidance only says "recovers". One sentence would do.
4. **The five altered-save probes** (`altered.mts … rowBefore`): what loads is seven tax support figures of a month already closed. I altered all of them, loaded, and played 14 months beside the untouched save: apart from those figures the two games are the same, statements included (`alt.mts`). No money, tax, capital or order follows from them. A report of that old month would show the altered figure. Mending it is right, but nothing is unsafe.
5. **A processor nobody rescues never ends.** With no client and no capital it stays suspended with its team and platform, and its unpaid suppliers grow by some $2.2M a year ($8.1M by month 88 in `broke.mts`), all of it a loss of the group. The desk does stop, tell the player and lend nothing. It follows from default 9.32.13 and no rule says otherwise; for the owner to know.
6. **An unpaid charge can stand for years at full value** (46 to 55 months in all in some games) while it is covered by each month's new bills. It is never more than one month's charge, and never over 10% of capital or under 130% of cover.
7. **A forecast shows a processor's last month again for every month after it has closed** (`selectors.ts`, `projectedBusinesses`, the last close whatever its month). Seen once in play: eight months each with the last month's costs of $818,510. The other lines' rows are read the same way, and the forecast's own totals are not touched. Whoever adds the rows up (Stage 35) must read each row's month.

## The questions put to this part
**The bank's gain on shared people.** Bounded: it never exceeds the bank's whole pay for those people less what the hours lent cost, at most some 30% of that pay at a small bank ($1,500 to $4,400 a month in my games, on $25M of capital). It falls to nothing where a person costs the bank $9,000. Real: it is paid in cash or stands covered; what is neither is taken back the same month. Paid once and out of the group: checked every month. Right under Regulation W for a processor opened early, **not for one opened late (P1-1)**. In capital: the bank's own capital holds it after tax, the claim weighs 100%, and the group's capital and risk weights hold neither. 9.32.15 (cost left on the payroll line) is right: the management accounts move it by the people lent. 9.32.27 works as it says.

**Tax that waits.** It waited only when nothing but clients' deposits, or money the owner brought that month, was left. It never touched a deposit, and was paid as cash came.

## Checklist rows of this part
| Row | Verdict | Evidence |
|---|---|---|
| A3 | **Fail** | P1-1. Limits, 130% cover and the parent's cash: pass, worked every month |
| A5 | Pass | Accounts roll by client every month |
| A6 | Pass | Bills, minimums, deposits, late and lost bills against my own model |
| B3 | Pass | Costs, slips, given up before live, first bill after live |
| B4 | Not run again; read | r1 played it, and the bank's lines are not touched by this version |
| C1 | Pass | Credits, cap, repair, repeat outages |
| C3 | Pass | Both books, claim, settlement, taken back, elimination. The price is A3's |
| C4 | Pass | Margin worked from the postings |
| C5 | Pass | 333 leaving fees on both sides of a term's end, some paid late, some in a wind-down |
| C6 | Pass | The largest client's share and the month without it, by hand |
| D4 (money) | Pass | Wind-down, severance and termination once, what is left goes home |
| D5 | Pass | Company, bank and group; month, quarter, year to date, trailing; profit by line sums to the group by both methods |
| D6 | Pass | $90,300 of bills at 100% × 10.5%, plus 15% of a year's outside revenue |
| D7 | **Fail** | P1-2. The other three bases agree with my worksheet |
| D9 (money) | Pass | Forecast months agree with my model (item 7 apart); nobody signed, nothing drawn |
| E1 | Pass as far as met | Every invariant on in every game |

## What was run
- `model.mts`, `b.mts`: my own month of a processor, written from the design and the contracts, not from the engine's formulas. Random play in four worlds (as shipped, busy, rough, very late payers), built and hired, some in a moving economy: 34 games and 2,628 bank-months in the long run, and some 600 more. Each month: 25 figures of the desk; cash by its causes; receivable and debts; two tax returns with losses at 80%; tax paid or waiting; the claim against 10% and 130%; the charge; seven accounts of the group and its equity; the weights in capital; profit by line by both methods.
- It met outages, slips, failures, terms not renewed, queues, steps, restarts, charges owed and taken back, tax refunds, and tax that waited (seen in the late-payers' world). **No difference in the candidate.** `loop.log` holds 34 lines "group other assets weighed" from the first seeds: my script had left out tax refunds due to the company, and was mended while the run went on; those four games were played again with nothing found.
- `home.mts`: a wind-down to the last dollar: severance once, termination once, $2,281,532.26 home, one cent more refused, nothing left a year on.
- `fee.mts`: 400 contracts of 130 months, notice at random months.
- `dta.mts`: 70 months of a profitable processor: loss asset, reserve and tax expense by hand, no difference. No loss asset was ever recognised in it, so the release of the reserve was not seen for this line.
- `study.py`: my own worksheet beside 65 printed rows of the study (all 15 base rows and 50 misses): none differs from what the study was given. The fault is in what it was given.
- `st.mts`, `late.mts`, `pay.mts`, `alt.mts`, `broke.mts`: named above.
- GitHub's run read; not repeated.

## Not covered
A parent's own default and a bank that fails with a live processor (r1 played the second); the release of a tax reserve on this line; the bank's operating lines with and without the line on this tree; the processor beside other subsidiaries (p2, and `joint.mts` on GitHub); the supplied data; screens.

**FAIL**
