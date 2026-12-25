# Stage 30 [b] handoff: tax credits, impairment, CRA, brand, study, group
**Built on [a], uncommitted.** Shares of housing (LIHTC) and new markets (NMTC) funds in the bank's own desk: offers with papers, installments, credits by year of origin on the bank's return, taking back, impairment, amortization in tax expense, reserve, CET1 deduction, limit after a change of owners, the act's development level (7.5.10 as amended), the community brand, valuations, the study with its worksheet. Design: `s30/design-b.md` (figures frozen before any result; none changed). Early review's batch done. Save stays 113, rule 56.
**New files.** config `data/tax/credits.json`, `src/tax-credits.ts`; sim `bank/tax-credits.ts`, `businesses/{community-funds,community-economics}.ts`, `bin/community-study.ts`; tests `community-{funds,shares,tax,study}`, `tax-credits`, config `tax-credits`. 
**[a]'s own code changed.** `community-book` (fund kinds, `invested`, a payment never under zero), `community` (fund rules, flows, two accounts more, names), `community-validation` (funds, `invalidCredits`), `community-view`, `community.json` (`funds`, `study`, accounts), `bin/community.ts`; three of its tests for the seven accounts and the wider types. Its three added tests and the changed probe entry are kept.

## The tax, as wired
`accrueReturns` has one optional input, `month.credits`, and one new function, `accrueCredits`; a return without either takes no new branch and writes no field. Order: losses, then taken back, earned, used afresh, December's end, and only then asset, support and reserve. Taken back this year is saved as `tax.credits.back`, cleared in December. Impairment is added back and passed-through losses taken off on both bases. `expense` is what credits and those losses did to the month's tax: the management accounts move it from the bank's tax row to the desk's (C5).
A load works every credit year again from the closes (`invalidCredits`): earned, used, taken back, carried, current tax, limits, table. **Not provable, as before:** the luck, the cash behind a waiting installment, the outlook behind the support (held to its bound).

| Reviewer's risk | Test (`community-tax` unless named) |
|---|---|
| Room after credits or with what was taken back | "taken back in full ... in a loss year too"; `tax-credits` "a month of the return" |
| Taken back monthly, or past December | Same: July, September, October's payment, December, January, April |
| Archived return check | "ties its register ..." loads; a parent, a child and a parent's close with the field are refused ("a group with a desk ...") |
| Ties that know two parts | "recognizes what its record supports"; "is refused when a save changes a credit ..." |
| Release flag | "is reserved in full until a review ..." |
| Support and rooms | "gives timing differences and losses the forward income first"; "under a change of owners ..." |
| `restrictCredits`, quotes, December | "holds old credits to the limit ... whatever is asked before"; two years by hand |
| Funds' losses on both returns | "the losses funds pass through lower both returns ..." |
| Accounts and bases | Same, and "ties its register ..." |
| No-credit path | Pins below. Credits after the funds end: 222 months played here (`w/long.mts`), save and load equal |
| Packet | "packs its open credit years ..." (four years, not twelve; the packet carries the whole table) |
The coordinator's three: `creditMonth` with the limits given back is in `tax-credits`; the wired December close is "lapses in December of the twentieth year ..."; `credits.json` names the poverty test, the month's delay, the first $25,000, the year back and interest.

## Defaults, with the other course
| Taken | Other course |
|---|---|
| A bad paper can be bought and brings no credits | Refused: a new gate |
| A fund's project county is not one of the bank's; its median income is drawn with the paper | A county of the bank's: new markets would hardly exist for most |
| Lending limit does not hold a share; a policy or department head never signs one | House limit too |
| What is held counts first against the level set; past it, it lifts the level to 2 at most | Uncapped |
| The service test still reads the level set, not the holdings | Holdings as services; or the paid part alone |
| Credits, amortization and losses' tax on the desk's own row; the rest of tax shared as today | Shared with the bank's |
| Support may be given at a March to September review to a credit that lapses that December | Only the months left |
| A write-off stays in the outlook's yearly cost (inherited for every one-time cost) | Taken out |
| A forecast takes the odds times a whole failure's write-off | None shown |
| Installments at 20%, since all fall due within nine months (design said 50% past a year: none is) | 50% |
Also those listed in `design-b.md`.

## Payments, and what happens without the cash
| Payment | Engine | Check and save |
|---|---|---|
| First payment | With the month's other holdings, all or none | Settled again from `means` |
| Installment | Whole or not; intake suspended; credits and losses of a month that opens with it overdue are lost | Same, and the fund's month again |
| Tax taken back | In the next quarter's payment, found by the funding steps | Return's continuity: unpaid, paid, accrued |
| April refund | Overpaid estimates alone | As today |
A CDC's late tax: not reached in 33 games, 2,304 months, 1,993 of them with tax owed, cheap staff, lending and distributing all it could; never under $5,486 over the tax owed. Lending, draws, bills and distributions all leave out tax already owed, so it looks out of reach by play; the path stays as a guard.
**Pairs in one month and a month apart**, saved, loaded and packeted: `pairs taxed` (starts from the first month to two years on; orders gain `fund`, `takeTwo`, `placement`). By hand: failure with an installment due, with December, with a change of owners; change, taking back and new credits in one year.

## Study (own desk; prices at the middle; $3 billion bank)
| Shared costs a month | Break-even paid in | Can hold | Payback |
|---|---|---|---|
| None | $18.7M | $54.8M (its tax) | month 80 |
| $40,278, by revenue | $52.5M | $54.8M | not in 240 months |
| $44,687, by risk weight | $56.2M | $54.8M | never |
108 cases each: 84, 38 and 32 can break even. **Misses, kept:** new markets funds yield 4.90%, under the 5% band (72 of 108 cases under; with failures doubled 3.8%): a failure takes back all; every case is over the $6 to $25 million band once shared costs are charged. The builder had a rough sum of the break-even before the band was written: weak evidence. Loans alone need $134 million; at a partner's or in bad times no amount.

## For the records and the re-pin
- Accounts now seven, contiguous before 1660: 1132, 1476, 1478, 8391, 9030, 4142, 4216. `beforeCommunity` drops all seven. With it, all four old pins returned in the copy (a1724084f4318e47, 5d95e3c5b3f433b7, bbf081638fd178b7, c26b748352bd86fb), every earlier one with them. New: save 845a033c7f1eeedd at 24 months, economy 885125328318501d at 24; at 120 months save 4feb01eb8ba3b910, economy 9a2acb4835fd29df. [a]'s four are void.
- 7.5.10 needs its own row as the owner's, pointing to `developmentLevel` in `game/cra.ts`. Specs to touch: 17 §§1, 2, 4; 10 §2; 12 §4.7; 06 §2.3.
- Examples expected to change: none inherited.
- **Owner, owed already:** source check of `tax/credits.json`. No new question.
- Stage 33: county disasters on funded projects. 35: the act's screen still says what is held, now with `developmentBooked` and `developmentLevel` beside it.

## Checks (Node 24, `denovo/`)
| Command | Exit |
|---|---|
| Typecheck: config, data-schema, sim, web | 0 |
| `eslint` on config src and tests, sim src and bin, this stage's tests | 0 |
| Community, tax credit, CRA, satisfaction, authority and insurer tests, all of config: 52 files, 419 tests | 1: 5 failed, every one on the 20-second limit, with the other session's runs on the same four cores (load 9 to 12). Those files rerun after: `community-cash` and `community-tax` 0 (38 passed), `insurer-authority` 0 (23 passed) |
| Neighbours of tax, capital, entities, reporting, organization, common stock: 20 files, 424 tests | 0, before the study and valuations were added |
| Liquidity, funding, hedges, rate risk, game, treasury and others: 10 files, 261 tests | 0, same |
| `sim:run --community-example` twice | 0, same bytes |
[a]'s test of every pair of orders at a corporation came too near the limit on a loaded machine: it is now three tests over the same pairs. The time limit is untouched.

**Deliberate errors:** 42 of this unit's 42 caught, run here before the last edits (a faster sum of weights in `community-funds`; two tests strengthened, two made to save less often, one split), so run them again; [a]'s 31 not run again. **Probes:** `s30/probes/` (`play.txt`, `errors.json` 73). Here `taxed`: three slices of pairs (76 orders, 0 bad), two random games (180 months), altered saves: 0 of 19 fields of the credit table load, 5 of 254 of the last two closes (cash and room beside a close, as in [a]).
**Outside arithmetic:** the reviewer's `credits-fixed.mts` and `funds.mts` on this tree: 0 differences in 432,000 and 541,000 months.
Forecast of 36 months, medians of 15: 142 to 159 ms with two funds, 144 to 145 without. Not W13.
**Not done here:** full suite, other examples, supplied data, W13.
