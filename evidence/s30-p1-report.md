# Stage 30, reviewer p1: money, tax, capital, study (tree c4d155fa)

**FAIL: one blocking finding (F1, unit b).** Every amount on the books, the return, capital and the study came out to the cent. The fault is in which desk is shown the credits once the bank has had two desks.

## What was run (all in `s30/p1/`, nothing in the candidate edited)
| Script | What it reckons for itself | Result |
|---|---|---|
| `taxfuzz.mts` + `reckon_tax.py` | 60 returns, 72 months each, 4,320 months: losses and profits, credits, losses passed through, impairment, taking back in any year, 0 to 3 changes of owner, 1 to 3 or 20 years forward. Credits are layers by year and owner, not the engine's rows: use, current tax federal and state, estimates paid, April refund, payable, receivable, 1620, 1625, support, expiry, tax saved by losses | 0 differences |
| `pure.mts` + `reckon_pure.py` | 30 registers, 260 months each, scarce cash: 104 new markets, 278 housing, 509 loans, 272 deposits; 256 fund, 255 loan and 46 bank failures, 506 missed payments, 364 fund months with an installment overdue, 327 funds, 254 loans, 226 deposits to their end | 0 |
| `game.mts`, `game5.mts` + `reckon_game.py` | 5 played games, 392 months, checks on, saved and loaded every other month and at each year end: bank alone (2, with a change of owners) and bank, CDC of the bank and CDC of the holding company together (3) | 0 |
| `reckon_gametax.py` | The return of four of those games, 278 months, by the layers above, payments and refunds from the cash flows | 0 |
| `plain.mts`, `plainf.mts` + `diff.py` | 84 months without the line, seven forecasts of 12 months among them (bank alone), here and at 204a2564, alone and under a holding company, a change of owners in each, levels of 1.5 | Only the seven empty accounts and two new view fields |
| `misc.mts` | 7.5.10 by hand, 18 cases; two given economies; forecast | 0; nothing drawn |
| `study.mts` + `reckon_study.py` | 324 cases on three bases | 0 differ |
| `conv.mts`, `conv2.mts` | A desk with funds converted to a partner's | F1 |
No loss year (December under zero) came up in the played games; the 4,320 months have them. A cash-short installment was met in `pure`, not in a played game.

## Verdict by row
| Row | Verdict |
|---|---|
| A5, A6 | PASS. Draws, interest only then level principal, three missed payments, write-down, workout, maturity, insured part at once, claim six months later; allowance, provision, 1476, 1132, 1490, 4142, 4216 |
| A7 | PASS, with N1 and N2. Statements, assets, risk weights at bank and group, leverage and CBLR items, liquidity, rate positions (by reading), insurance base (by reading: total assets and Tier 1) |
| B1, B5, B6, B7 | PASS. Papers, installments, credits lost while one is overdue, impairment, amortization to exactly zero |
| B2, B3 | PASS. Each credit once by year; federal tax alone; payments and refunds |
| B4 | PASS. Reserve and support; CET1 loses support once, at the bank and at the group (89 group months with up to $586,310 recognized); out of risk weights |
| B8 | PASS. No tax, loss year, change of owners |
| Wiring order | PASS. Losses, taken back, earned, used, December's end, then asset, support, reserve; the change of owners before all of it |
| C1, C2 | PASS on the arithmetic, with N3. None held is as before to the cent |
| C4 | PASS. Bank, both CDCs, parent and group: cash, equity, HC 4.b, HI 1.a.(1)(d), 1.c, 9, taxes, HC-R; month, quarter, year to date, trailing; no credit off the bank's return; no OCI |
| C5 | **FAIL**, F1. With one desk of the bank it holds to the cent |
| D4 (values) | **FAIL**, F1 |
| D5, study | PASS, with N4 |
| D7 | PASS. No luck, no offers, no failure, state unchanged, packet the same. Impairment in a forecast is the month's odds times a failure's write-off |
| E2 | PASS for the bank, parent and group. Pins and examples are GitHub's |

## Findings
**F1. BLOCKING, unit b. After a conversion the new desk is given the tax credits of the old desk's funds, and a value for them.**
`businesses/profit.ts:133` (`creditDesk`) picks the last desk of the bank that closed in the month; `:706-710` moves the whole effect of credits and losses on tax to it, and the check at `:1058` holds to the same rule. Amortization and impairment stay with the desk that holds the funds.
Reproduction: `pnpm exec tsx s30/p1/conv2.mts TREE` from `packages/sim`. An own desk signs three $1 million new markets shares, converts to a partner, and the partner's desk lends.
- Desk 1 holds all the funds: its year's net is −$499,826, amortization without its credits.
- Desk 2 holds no fund: its year's net is +$249,086 and its sale indication $933,713, on $8,357 of revenue. Without loans (`conv.mts`) it still shows +$141,593 on no revenue.
How often: every conversion, or relaunch beside a desk running off, by a bank that holds funds. It then lasts while the funds bring credits, up to some twelve years from signing for housing. Conversion is an ordinary order the stage builds. Tax, cash and capital are right, and so is the line's one row in `health`. Wrong are the desks' own rows, which C5 asks for, and the valuations D4 asks for.
Repair: give each desk the effect of its own funds, by its share where several hold some, in `capture` and in the check. A test with two desks.

**N1. NON-BLOCKING, unit a.** A loan one or two payments behind is in no past-due figure. `publishedCommunity.late` counts from the third month (`community.ts`, `overdue` in `community-book.ts`), and `corporate/history.ts` and `credit-views.ts:238` pass on only that. Every failing loan has two such months. Capital, assessments and exams read 90 days and are right.
**N2. NON-BLOCKING, unit a.** `corporate/capital.ts:145` finds late loans for the group's stress loss by the prefix `pastDue:`; ours are `community:N:late`. Only holding companies with a stress interval, and 30% of a small balance. `capital-views.ts:85-93` shows the line's loans and undrawn promises under other assets for the same reason.
**N3. NON-BLOCKING, unit b.** `game/cra.ts:253`: the service test reads the level set, though what is held now pays for it. A bank whose holdings come to 1.26 can raise its setting from 0 to 1.26 for nothing and add 0.63 to its service figure. The builder logs the reading as a default, not that it is free. For the decision row of 7.5.10.
**N4. NON-BLOCKING, records.** The new markets miss is real: 4.90% against 5%, 72 of 108 cases on each basis. The usual failure costs 1.1 points of yield and taking back is about 0.6 of them; the rest is credits that never come. At the dearest price it is the price alone: 4.81% with no failure at all.
**N5. NON-BLOCKING, unit b.** `bank/tax-credits.ts:86` stops the game if a lapsed credit is taken back. Not reachable at 20 years forward and 15 watched; nothing in the config schema holds the two apart (`config/src/tax-credits.ts`).

## The study
Rebuilt on the desk's own costs, $40,278 and $44,687 a month. Base case: break-even $18.7, $52.5 and $56.2 million, room for $54.8 million held by its tax, payback month 80, never within 240, never. Of 108 cases 84, 38 and 32 can break even. Same bands in all 324.
Fixed before results: the recovery branch has the bands in `community.json` at 02:15 (8a223770); the first study code at 02:23 (cd608f23), which also added income of 1.2% of assets; the builder's first run script is of 02:31. No figure changed after. The band on what is paid in rests on the builder's own rough sum, as they say. Shared costs, not the funds, put every case over it.

Worked in s30/p1/. The candidate still hashes to c4d155fa after the runs.

**FAIL**
