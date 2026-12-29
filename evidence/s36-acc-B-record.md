# Texts for the acceptance record, unit B

What was played, what counts as BAD and every change made to a script while it was tried: `plan.md`, written before the games on GitHub. The games: `tsx bin/long-play.ts <game>` from `denovo/`, tree a1ee7088 with two new scripts, 28 December 2026, one machine each. All 15 ended without a BAD line. **Two faults are told below: B-1, a bank that could not go on, mended here; and B-2, a slow month, which stays open.**

**Trials, counted beside the games.** On the supplied data 15 trials came before the 3 games: 14 of `desk-1` (12 to 72 months) and one of `coast-1` (36). After them `desk-1` was replayed, whole or in part, to measure it. All are of the games' own seeds. How the player of `desk-1` behaves (prices, cash, what is offered) was chosen after the trials had led nothing, so that game shows what is possible, not what is usual. No figure of the game was changed.

## B1. Shocks together

**The reckoning.** `bin/own-books.ts` adds up the journals of the bank, its holding company and each company, month by month, and calls no total, elimination or invariant of the engine: each entry, each account, cash, equity, what an owner carries a company at, the group's balance sheet and result, and each loss once (storm repairs from the offices' cost, everyday losses and incidents, a failed supplier, claims an insurer owes, led credits and what is passed on to those who hold parts of them, guaranteed parts). It was itself tested: seven false books are each found (`parted-loans-all-shocks.test.ts`), among them a storm and a fraud booked twice and closed into equity, and a cent of the participants' money kept as a fee.

| What | Where | Result |
|---|---|---|
| Led, titled and guaranteed loans, an insurer, a title company, an agency; storm, run, fraud, recession, consent order, a failed bank and a branch sold **in one month**, and the year after | `parted-loans-all-shocks.test.ts` | every book ties to the cent each month; others hold their share of each led credit to the cent |
| The same kinds with shocks at random, 144 months, four seeds | `shocks-1..4`, 0 BAD | with all three kinds of loan open: 324 months, 26 with a storm at an office, 18 runs, 9 recessions, 5 frauds, 11 orders, 4 failed banks, 5 branches sold, 11 suppliers failed |
| Several lines on the supplied data | `coast-1`, `coast-2` (Florida, 240 months), 0 BAD | nine lines at work at once in month 48 of `coast-1`, seven in month 60 of `coast-2`; 9 and 4 months of repairs after storms, 1 and 3 failed suppliers, offices in four counties |
| Two insurers in one group | `insurers-1` | only one after the other: see item 45 |

- The word "fraud" in the output of the shocks games counts months in which its odds were raised. The highest odds there are give 17% in a month. The table counts what struck, from a replay of the four seeds to month 158 (`struck.mts`, 0 faults).
- **Two insurers at work at once cannot be.** The game refuses a second while the first is not over ("The bank already has this business."), by `line-history.ts`.
- Most lines stood suspended from about month 105 in `coast-1`, but for a year or so around month 144, and from about 130 in `coast-2`, and no credit was led. So several lines met storms **at work** for eight to ten years, not twenty.
- A first rule of the reckoning was wrong and was changed after a trial of `shocks-2`: it asked that every failed supplier be paid for. The bank pays nothing where only its companies rely on one.

**Fault B-1. A bank with a little equity left can stop the game, and its save cannot be opened.** What a bank owns of a financial company, and some tax assets, are taken off its regulatory capital. A bank with $0.6M of equity left and $2.0M taken off has total capital of −$1.1M. It is not closed that month: the rule closes at no tangible equity, or after three critical months. A desk that lends on that capital then writes down its limit for one borrower as a sum below nothing, which its own check refuses.
- Shown by `negative-capital.mts` for fund finance, asset-based lending and warehouse lending; correspondent banking plays on. With the invariants the month throws ("Invalid subsidiary books, authority or settlement"). In a player's build, which has them off, the month is played and **the save is refused when it is opened**.
- It came up unforced as well, in an invented bank with 32 lines at once that ran down its capital (month 51, `inv.save`).
- Where: `single` and `aggregate` in `ndfi.ts`, `abl.ts` and `warehouse.ts`, against a schema that asks for 0 or more. Age: Stages 19 to 21 (8ac5bbaa, d5942ac9, d9eee42b, 20 December 2026). No cent was wrong.
- **Mended:** the two limits are never under nothing, where they are reckoned and where a save checks them. A limit of nothing takes nobody new and renews nothing; what is owed runs as before. No schema was loosened and no save version raised: for these three desks a limit moves only where total capital is under nothing, and no save with such a month at one of them opened before. Two pages told a negative limit without stopping anything, correspondent banking's and customer swaps'. Both now tell a limit of nothing, in the view alone (`correspondent-view.ts`, `swaps-view.ts`). What correspondent banking saves is as it was, a figure under nothing in such a month, so its older saves play on to the same bits: one made by the build before, with capital at −$4.6M, gives the same hash a month and twelve months on in both (`oldsave.mts`).
- Held by `capital-under-nothing.test.ts` (14 tests): 42 lines at work in five groups of banks with $3.5M of equity and total capital under nothing, two months played with every invariant, saved, loaded, forecast and gone on alike; and the three desks with lines out at one cent under, at and over nothing. Without the mend five of the 14 fail: the group with the three desks, each desk at one cent under, and the group of companies by the swaps page. Without the floor of correspondent banking's page alone, the group with that desk fails.

## B2. Who decides

`reserved-acts.test.ts` puts 38 lines to work in four invented groups, hands every area to policies and to department heads for a year each, signs nothing, and holds each month: no launch, closing, renewal, conversion, add-on, payment in or out, office or share issue; one granted line left unfunded stays so; every setting of the player's as it was (but deposit rates, which follow the rule so that they are taken back where they stand); people and pace inside the player's bounds. Each desk names in the digest who decided. Taken back and given away again, each has the terms it had, through a save.

| Lines | Mode | Values kept by hand, limits, taking back | Applied action and cause |
|---|---|---|---|
| Treasury, agent and own cards, merchant (three owners), sponsor banking, fund finance, asset-based, warehouse, correspondent, private banking, adviser, advisory, dealer, agency (three), trust | their own, by desk | `rule-and-back` (13 desks, six times over), `terms-by-hand`, `one-term`, `terms-in-force`, new test | `business.<line>.service` with its reason |
| Swaps (two), securitization (two), syndications, municipal dealer (two), investment bank, insurer, community (three), title, settlement, processing | their own, by desk | `desk-policy-by-hand`, `syndication-lifecycle`, `insurer-policies`, `community-book`, `capital-markets`, `title-company`, `data-services-group`, new test | `business.<kind>.<number>` with what it did |
| Guaranteed loans, equipment leasing (three owners) | none: they follow loan pricing | `sba.test.ts:204`, new test | `business.sba`, `business.lease`, in the mode of loan pricing |
| Mortgage and servicing (two owners each) | none: they follow mortgage sales | `mortgage.test.ts:253`, `servicing.test.ts:385`, new test | `business.mortgage`, `business.servicing`, in the mode of mortgage sales |
| Add-ons of treasury (8) and trust (5) | none: they are part of their host's desk | their host's | their host's |

Lines with no mode of their own say so on their page (`desk-terms.ts`, `FOLLOWS`, `PART_OF`): the area they follow already decides the same prices and sales, and two deciders would clash. Not at work in the new test, as they share a desk with one that is: mortgage and equipment at the bank, merchant at the holding company, credit-insurance and local agency, integrated payables, payroll and health accounts, networking, the add-ons.
26 §5's take-over button, scorecard and inbox, and 26 §8's templates, stay Phase 11's work as 26 itself says.

## B3. Recovery

| What | Where | Result |
|---|---|---|
| A save opens as the same game and goes on as it does | the 15 games: each month (shocks), each third or sixth (the others); a save each month on a large bank is slow. In a month whose shock was set by hand (a run, an order put on or lifted, a failed bank) the game played beside it is a copy in memory, not an opened save: no game stands so between two months, and a save of it is rightly refused | 0 BAD |
| Older, damaged or foreign saves refused | `save.test.ts:190, 217, 582, 596` | 22 tests pass |
| Interrupted writes, late answers | `recovery.test.ts` (54, 93, 111, 126), `forecast-client.test.ts` (32, 47, 65, 74) | with `worker-imports`, 15 tests pass. In a browser, another unit's: `interrupted`, `recovery`, `save-list` specs |

Forecast from the bounded packet against the whole game, 24 months, equal to the last bit:

| Years | Games | Credit years open |
|---|---|---|
| 10, 20 | desk-1, coast-1 and 2, agent-1 and 2, insurers-1, processor-1 to 3, economy-1, packets-1 | packets-1: 7, then **17** |
| 30 | packets-1, economy-1 | **21**, 2 |
| 50 | economy-1 at 600 months; kept-1 | 0; **21** |

**The 50 years.** `packets-1` was to reach them and did not: its bank failed in month 542. That is right by the rules. In an economy held still its interest stayed at $0.9M a month while its costs grew with prices from $0.4M to $1.7M; equity fell under 2% of assets and it was closed after three critical months (`why543.mts`). Two replacements were played here afterwards, and are named as such: `economy-1` taken on to 600 months, with a community desk and an adviser at work at the end (0 BAD), and `kept-1`, the scene of `packets-1` with an owner who pays in when capital is thin (0 BAD; its desks stood suspended by year 50, with 21 credit years still open).
Item 60: closes.

## B4. Long histories

| Item | Result |
|---|---|
| 15 | `desk-1`, supplied data, 240 months with a desk at work. Year 10: a month 2,188 ms, save 28.4 MB, opened in 0.9 s. Year 20: a month **8,198 ms** (budget 1,500; slowest 14,274), save 35.3 MB (budget 40), opened in 2.5 s, 24-month forecast 97 ms (budget 150). The desk's own record is 1.4 MB unpacked. There is no budget for opening a save. **Save within budget, month not: B-2. The item stays open for the month's time and lands with items 26 and 120: a faster engine in Phase 12, or the owner’s answer on the budget that item 120 waits for.** The coast games at year 20: 5,466 and 4,378 ms, 34.6 and 32.4 MB. **Their forecasts are over the 150 ms as well**: 276 and 288 ms at year 10, 222 and 235 at year 20 (item 120) |
| 21 | Closed in Stage 27 already: `syndication-held.test.ts` plays seed `TERM-16134`, whose piece misses by its own draw (23 tests pass). Beside it 42 payments were missed by their own draws in the long games, five of them in `desk-1`; each month others' share, title and custody tied to the cent |
| 45 | `insurers-1`, shipped times: the first wound down in month 72, over in month 120 with nothing owed; the second asked for in 120, open in 139, covering and paying claims from 143. 0 BAD. It stood suspended from about month 180. Closes |
| 94 | `processor-1..3`, 300 months: a year's profit for 182, 191 and 224 months on end; the reserve on its tax asset first released in months 100, 79 and 61. A processor beside offices in four counties: both coast games. Closes |
| 106 | B1 above. Closes, but that two insurers at once are refused by the game |

**Fault B-2. With a syndications desk the whole month is played about four times over, and what is played grows with the years.** Measured from saves of `desk-1` on this shared machine, without the invariants (`late.mts`, `prof.mts`):

| Month | Parts of loans the other banks hold | Attempts | The month | One copy of the game |
|---|---|---|---|---|
| 37–40 | 9,500 to 10,100 | 2 to 4 | 3.7 to 5.5 s | 0.2 s |
| 205–208 | 78,800 to 80,700 | 3 to 5 | 10.4 to 17.3 s | 0.9 to 1.7 s |

- *What grows* is the other banks' own loan market (items 26 and 120): parts sold among them, 2,000 after a year, 20,900 at year 10, 99,300 at year 20. The panel, which has no business of the player's, averages 1.1 s a month over twenty years. It is not the player's books, whose desk held four credits.
- *What multiplies it* is the desk: 852 attempts for 240 months, or 3.7 for each month it was there, and 12 in the worst. Where a trade among the other banks cannot be paid for, a bank with no desk clears it again inside the same month (`loan-attempt.ts`, `trade`). With a desk the game is copied whole and the month played again from its start, once for each round of refusals (`loan-attempt.ts:214–220, 237, 505–512`).
- *A late month by its profile* (month 230, 11.4 s in the engine): copying the game 3.4 s; the month's steps, over all attempts, 8.0 s, of which settling the loan trades 3.1 s and the counties' markets 2.0 s; 1.9 s of all of it is clearing memory.
- *The line that stands out* is `hasLoanDesk` (`game/month/loans.ts:85–88`), read at `loop.ts:660–664`: it is true in every month a desk exists, though `desk-1` led in four months of 240. A month in which nothing is led, no led credit is open and nothing is ordered could be played once, as at a bank with no desk. That it would come out the same to the last bit was not shown: the desk's own settlement asks for the longer way ("Missing actual syndication settlement"). While a led credit is open more has to change.
- Age: the loan market of Stage 27 (94f8b437, 23 December 2026). The same cause holds for the coast games, which have a desk too; they were not profiled.

**Item 10, and why `desk-1` led where unit A's desks did not (their finding 1, item 155).** The two agree. A part is taken at face only where the loan is worth face to the other bank, so at the market's rate none is. `desk-1` offers no business term loans, asks the dearest of the five prices for every property loan, and keeps cash of its own for the piece it holds. It was played again with every refusal written down (`desk-refused.mts`), and once more at the market's price with nothing else changed:

| To month 120 | Too large for the desk's hold | Led | No bank would take a part | The bank's own check, or its legal limit | Property loans held |
|---|---|---|---|---|---|
| Dearest price | 13, $33.0M | 3, $7.1M ($4.7M placed) | 8, $23.3M | 2, $2.6M | $16.4M |
| Market's price | 44, $127.3M | **0** | 31, $97.7M | 13, $29.6M | $73.7M |

Over all 240 months the dearest price led 5 of 20 requests, $13.4M with $9.0M placed, in months 26 (two), 38, 143 and 228. The price of it is 78% of the bank's property loans at year 10. So a player who gives up most of that lending may lead one loan in four or five years, near unit A's own "one or two in nine years"; one who prices as banks do leads none. It bears finding 1 out and is no way round it. Item 10 closes by its own words: a supplied-data game has reported its led credits.

## B5. With no line at work

`save.test.ts` and `economy-game.test.ts`, the two pins at 24 and 120 months: 22 and 12 tests pass, nothing re-pinned. Both backtests pass: `pnpm sim:calibrate --layer deposits --markets` ("every beta and the shift out of checking meet the rule") and `--layer agents --markets` ("every figure and every total meets the rule"); in the chain they are the steps `deposits` and `backtest`. This unit changed nothing in `src` or `config`.
