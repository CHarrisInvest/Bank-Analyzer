# Stage 30 [b] design: tax credits (written before any code or result)
Funds are held by the bank's own desk (`communityDesk`) alone, on the bank's own return. A corporation is offered none. Two kinds join the register: `lihtc`, `nmtc`. Only the player signs one.

**1. Schedule.** Law, all from memory, in one file `config/data/tax/credits.json`, owed the owner's source check.
| | LIHTC (§42) | NMTC (§45D) |
|---|---|---|
| Credits | Ten equal years, a twelfth of a year each month; the month in service is the first, so the first and eleventh calendar years take their part | 5, 5, 5, 6, 6, 6, 6% of the qualified investment, each whole on its yearly date; the first date is the month after payment |
| Losses passed through | Equal months over 15 years from service, on both returns | None (basis falls by the credits) |
| Watched | 180 months | 84 months |
| Taken back on a failure | The part claimed ahead of a 15-year pace: a third while credits run, then 1 − months/180 | All claimed |
| Paper | Signed within 6 months; in service by the end of the second year after the allocation's | Signed within 6 months; paid by the end of the fifth year after; county's median income at most 80% of its area's (6.P6) |
A credit month is `round(credits left × weight ÷ weights left)`, so a schedule ends on its last cent and needs no plug. Bad, stale or no paper: the fund can be bought (no new gate), its credits are nothing, and it is written off. A month that begins with an installment overdue loses its credits and losses for good: no free credit, no extension.

**2. A credit once.** One row for each tax year of origin: `earned = used + now + carried + lost + expired`; `back` is the part of `used` taken back.
- *Yearly limit.* Credits used ≤ 75% of the year's federal tax after losses. As with losses (17 §1) use is worked again each month from the year's start on YTD tax, oldest row first: a later loss puts credits back in the row they came from, and nothing is earned twice. `now` becomes `used` in December.
- *Carried* 20 years forward with its year, none back; what is left after December of year + 20 expires.
- *Taken back.* From the row of its year: first what is unused (`lost`, no tax), the rest is added to this year's federal tax (`back`). It is outside the 75% limit and no credit pays it. A fund's own rows fall with it, so no credit is taken back twice.
- *Federal current tax* = tax after losses − credits + taken back. Payable, estimates, December and April then follow from the present lines. State tax never moves for a credit.
- *Change of owner (§383).* Credits held then use only what the annual limit has left after losses, × 21%; limits nest as those on losses do; use before the change in that year stands. What credits use up is not carried forward as room. This month's credits fall after the change. Credits taken back from the year of a change come first out of what was earned since it, and a limit never holds more of that year than is left of it, so that what is earned later is free (B1).
- *A month in its order* (`creditMonth`): taken back, earned, the year's use afresh, current tax; in December use becomes final and what is 20 years old lapses; only then are the deferred asset, its support and reserve measured and posted. So no asset is held, and none supported, for a credit that lapses that night, and 1620 ties to the table saved at the same close (B2).

**3. Amortization.** `round(carrying × benefits this month ÷ benefits left)`, benefits = credits + 27% of losses passed through, as allocated to the bank, used or not. Exactly nothing is left when benefits end. Own account in the income tax class: pretax and taxable income do not move. Changed expectations change the later months only.

**4. Losses passed through** lower both bases, and so current tax or the loss carried. No deferred tax on the investment itself.

**5. Impairment.** Before the month's amortization: carrying + installments still to pay − benefits left, if over zero, at most the carrying amount. Noninterest expense on its own line, not deductible, never reversed. Undiscounted, and whether the bank can use its credits is the reserve's question, not this one's.
A failed share cuts credits, losses and installments still to pay alike, then takes back. Order in a month: failure, impairment, benefits, amortization, tax.

**6. Deferred.** Unused credits, this year's included, are an asset at face with a reserve. At a quarter end that passes §4's present evidence, the forward federal margin is shared to timing, losses, then credits: `min(carried, (margin − timing − losses) × 21% × 75%)`. The margin also gives up the losses the funds will pass through in the 12 months. Between reviews support only falls. A new amount waits for a review.

**7. Capital.** The recognized part leaves CET1 in full, bank and group, through the present line for carryforwards (10 §2 names both); out of RWA and leverage assets as they are.

| New balance | Readers |
|---|---|
| Tax credit funds (asset, RC-F other), carrying amount | Statements, total assets, insurance base; RWA 100%; 15% count (carrying + unpaid); no loan, earning asset, liquid asset or rate position; its funding charge and result on the line's row |
| Installments not yet due | Off balance: 50% where any falls due after a year, else 20%; CBLR test; stress draw; 15% count; kept back at lock |
| Amortization (tax), impairment (RI 7.d) | Net income, after-tax line result; impairment alone in pretax and added back |
| Credit carryforward, reserve | 1620/1625 and their ties; capital basis; releases; bank and group statements; effective rate |
| Credits, taken back, losses | Bank's return schedule, payable, forecast outlook. Never a parent's or a subsidiary's |

**8. The save proves.** Bank only. Each close keeps the fund's flows (credits, losses, lost, taken back by year, impaired, amortized) and is worked again from the close before and its recorded luck; the archived return keeps opening, limits, YTD tax and credit totals. A load replays every year's row from the first close and must land on the saved table, each close's use, `current`, deferred asset, reserve and support bound; accounts tie to the register; group and bank CET1 to the basis. A bounded packet carries every open row and the last closes. With no fund ever held no field is written and `accrueReturns` takes no new branch: same cents, same bytes.

**9. Payments without cash.** Installment: waits whole, credits stop. Estimate, December, tax taken back: the bank's quarter payment, found by the funding steps like today's. April refund: never of credits, only of estimates overpaid.

**10. Forecast.** Funds signed go on; the share expected to fail is taken monthly in cuts, taking back and impairment; no new offer, no draw.

## Silent figures (W8), fixed here
| Figure | Value | Reason |
|---|---|---|
| Price per credit dollar | LIHTC 0.84–0.92, NMTC 0.80–0.86 | Recent syndicated pricing; law of 2025 widened supply of LIHTC |
| Losses | 100% of the money paid | Tax basis is what was paid |
| Sizes | $500k, $1M, $2.5M, $5M | Least shares funds sell banks; 15% of $30M is $4.5M |
| Installments | LIHTC 4, one a quarter; NMTC 1 | Building milestones; an allocation closes at once |
| Service after signing | LIHTC 12, 18, 24 months | Construction; always after the last installment |
| Offers | One a quarter on average, two in three LIHTC | Few funds a year reach a regional bank |
| Failure a year × share | LIHTC 1% × 10%; NMTC 0.5% × 100% | Foreclosures well under 1% of a fund's buildings a year, a fund holds about ten; one project each |
| Odds and cycle | Unit [a]'s | Same slack |
| Bad paper | One offer in ten | So that the paper is worth reading |
| Study bands, after-tax yield at base price, all credits used, before the desk's costs | LIHTC 4–7%, NMTC 5–9% | Published ranges for bank investors |

## Defaults, with the other course
75% flat (law spares the first $25,000 of tax); one year back left out (17 §1 has none); interest on what is taken back left out (a credit's year of use is pooled, not traced to a fund); taken back from its own year's unused credits first (tax each year again); installments off the balance sheet, being due on milestones (a liability and a gross asset at signing); impairment undiscounted (fair value); credits lost while an installment waits (put off).
Not here: CRA, brand, sale values, study: step 3.

## After the early review (25 December 2026; no figure changed)
- Added B1 and B2 above. What was taken back this year as tax has a field of its own beside the table, cleared in December, and is worked again on a load from the closes' own rows (§8).
- *Impairment in a forecast.* The usual share failing each month never brings the carrying amount over what is left to come, so a forecast shows no impairment by itself. It takes instead the usual write-off: the month's odds times what a whole failure would write down, as an expense and off the carrying amount. The later amortization falls by it.
- *Housing funds.* At the frozen figures the cost is some seven tenths of the benefits and a failure takes a tenth of the fund: one failure never impairs. A bad paper does, or about 29% lost. Said in the config's reasons and to the player; the example shows a new markets failure.
- *Judgment, not law:* losses in equal months over 15 years. The law writes rented homes down over 27.5 or 30 years, but funds deduct sooner by interest and shorter lives, and what is left goes with the exit after the fifteenth year.
- *Left out of the law and named in the file:* a community also qualifies by its poverty rate; the first new markets credit falls on the day of payment, here the month after, so a December payment earns in the next tax year.
