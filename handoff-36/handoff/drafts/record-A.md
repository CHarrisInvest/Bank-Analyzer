# Texts for the acceptance record, unit A

## A1. Every line of 12 §3

`packages/sim/test/acceptance-lines.test.ts` holds a list copied by hand from 12 §§3 and 5: 42 numbers, 60 lines and add-ons, 47 steps of the add-on trees.
A line left out, added or counted twice fails it. It has 179 tests and all pass (`pnpm exec vitest run packages/sim/test/acceptance-lines.test.ts`).

For each of the 60 it checks, on an invented group and on the terms the game proposes:

- its config read by its schema, its name, its owner and its advice with 12's own size in it;
- the ways in: each of the four is there, or the catalog gives one reason why not; each way but a purchase has its study;
- that it is approved, set up and at work, with its costs in a row of the accounts, and all rows adding up to net income to the cent;
- its measure, its break-even or why there is none, and its page;
- that closing it is allowed, that handing it over is open or refused with a reason, and that a business closed as soon as it stands is over within a year.

29 numbers have lines of their own, 8 are the bank's own books, 2 (12 and 28) are parts of other lines' agreements, 39 and 41 are not built, and 42 is the bank's boxes, books and what is left out. All by the owner's 9.P1b.

P partner, B build, L lift-out, B* a purchase, proposed only (9.P1a, Phase 10). W wind down, H hand over to a partner. Selling a business is a price told and an offer noted; no sale closes before Phase 10.
"A1" under income means the new test plays the line until its own row earns fees or interest.

| No. | 12 §3 | In the game | Ways in | Where its own income is proved | Ways out |
|---|---|---|---|---|---|
| 1 | Consumer deposits and debit | the bank's book |  | the deposit book; `fees.test.ts` | — |
| 2 | Business deposits, basic cash management | the bank's book |  | the deposit book; `fees.test.ts` | — |
| 3 | Treasury management | treasury + 9 services | P B L B* ; services P B | `--treasury-example`: $20,805 in twelve months; each service charged, $21 to $70 a month; `treasury-management.test.ts:133`. Integrated payables: `issuing.test.ts:183` | W H; services W |
| 4 | Merchant services | merchant, merchantSub, merchantCompany | P B L B* | A1; `--merchant-example`: all three owners | W H |
| 5 | Agent credit cards | agentCards | P B L B* | A1; `--cards-example` | W, H refused at work |
| 6 | Own credit cards | ownCards | P B L B* | A1; `--issuing-example` | W, H refused at work |
| 7 | Consumer lending | the bank's book |  | the loan book | — |
| 8 | Auto loans through dealers | the bank's book |  | the loan book | — |
| 9 | Home loans kept | the bank's book |  | the loan book | — |
| 10 | Mortgage banking | mortgage, mortgageOffice | P B L B* ; office B L B* | A1 for the bank's desk. The office earns nothing in a row of its own: finding 1 | W H ; office W |
| 11 | Mortgage servicing | servicing, servicingOffice | P B L B* ; office B L B* | office: A1 and `servicing.test.ts:212`; desk: `servicing.test.ts:125`, a fee of $113.12 in the first month | W H ; office W |
| 12 | FHA, VA, USDA; Ginnie Mae | within 10 and 11 | by their agreements | `mortgage.test.ts:171`, `servicing.test.ts:278` | with 10 and 11 |
| 13 | Mortgage warehouse | warehouse_lending | P B L B* | `--warehouse-example`; `warehouse.test.ts:91` | W H |
| 14 | Commercial lending | the bank's book |  | the loan book | — |
| 15 | SBA and USDA | sba | P B L B* | `--sba-example`; `sba.test.ts:255` | W H |
| 16 | Farm lending | the bank's book |  | the loan book | — |
| 17 | Asset-based lending | abl | P B L B* | `--abl-example`; `abl.test.ts:152` | W H |
| 18 | Equipment leasing | equipment, leasing, leasingCompany | P B L B* | `--equipment-example`; the bank's company $20,843 and the holding company's $5,756 of interest in twelve months (`probes/variants.mts`, `leaseco.mts`); `equipment.test.ts:140, 296` | W H |
| 19 | Fund finance | fund_finance | P B L B* | `--ndfi-example`; `ndfi.test.ts:209` | W H |
| 20 | Syndications | syndications | P B L B* | `--syndications-example`; `syndications.test.ts:252` | W H |
| 21 | Customer swaps | customerSwaps, swapOffice | P B L B* | both owners $2,841 in the month of two swaps (`variants.mts`); `customer-derivatives.test.ts:36` | W H |
| 22 | Public finance | the bank's book |  | the loan and deposit books | — |
| 23 | Correspondent banking | correspondent_banking | P B L B* | A1; `--correspondent-example` | W H |
| 24 | Trust department | trust + 5 services | P B L B* ; services B | A1; `--trust-example` bills each of the five services; `trust.test.ts:123` | W H ; services W |
| 25 | Wealth management | privateBanking, ria, advisory | B L B* | A1, all three owners | W; H for the bank's own desk, refused for the two companies |
| 26 | Brokerage with an outside broker | networking | P | A1 | W; H is what it is already |
| 27 | Own broker-dealer | brokerDealer | B L B* | A1 | W; H refused: a company's desk |
| 28 | Annuities | within 26, 27 and 30 | by their agreements | `agency.test.ts:313`; `--brokerage-example` | with them |
| 29 | Credit insurance, debt protection | protection | P B | A1 | W; H refused: tied to the loans |
| 30 | Insurance agency | localAgency, limitedAgency, agency | P B L B* | A1, all three powers | W H; limited: H refused |
| 31 | Insurer | insurer | P B L B* | A1; `insurer-book.test.ts:12` | W H |
| 32 | Investment bank | investmentBank | P B L B* | A1; `investment-bank.test.ts:35` | W H |
| 33 | Municipal dealer | muniDealer, muniDealerCompany | P B L B* | A1 for the department; the company $8,922 of fees (`variants.mts`), `capital-markets-books.test.ts:128` | W H |
| 34 | Securitization | securitization, securitizationOffice | P B L B* | servicing fees and interest on what is kept, $52 in a month; its sales lose, $4,831 and $7,130 in twelve months (`variants.mts`); `securitization.test.ts:86` | W H |
| 35 | Sponsor bank | baas_sponsor | P B L B* | `--baas-example`; `baas.test.ts:45` | W H |
| 36 | Prepaid and payroll; health savings | prepaid_payroll, hsa_custodian | P B L B* | `--baas-example`, both; `baas.test.ts:90` | W H |
| 37 | Community development | communityDesk, cdc, cdcCompany | P B L B* | A1, all three owners | W H |
| 38 | Title and settlement | settlement, title | P B L B* | A1, both | W H |
| 39 | Merchant banking | not built (9.P1b) |  | — | — |
| 40 | Processing for other banks | processing | B L B* | `--processing-example`: $300,000 billed to clients in a month. In A1 its row holds only the bank's charge | W |
| 41 | Bank-owned life insurance | not built (9.P1b) |  | — | — |
| 42 | Safe boxes, checks, machines | boxes an order of the bank's; machines and debit its books; check printing not built (9.P1b) |  | boxes: `--treasury-example`, $230 a month | the boxes: `treasury-management.test.ts:348` |

Income: 26 of the 46 lines that stand alone earn in the new test. 19 earn in the example, test or probe named above. One, the mortgage office, earns nothing in a row of its own.
Of the 14 add-ons, the nine of treasury and the five of trust each bill in the test or example named.
The add-ons have no row of accounts of their own: their income and costs are in their host's, as 9.P1 has it for services of one desk.

**Finding 1. The mortgage office of a holding company has no result of its own.** The company pays for its setup. After that its people, its fees and its gains are all in the bank's row "Mortgage banking", and its own row and its own books stay at nothing.
Shown by `probes/office.mts`: twelve months at work, $54,955 of fees and $424,762 of costs in the bank's row, nothing in the company's.
9.6.2 decided that the bank underwrites, funds and delivers. It does not say that the office's people are the bank's cost. Age: Stage 6. No cent is lost or counted twice. 12 §1.5 asks for a P&L of each business, so for this one line it does not hold as written. For the owner: keep it and say so on its page, or charge the office for its people and pay it for its work (Phase 12). Not mended here.

## A2. Do the break-even curves match the ranges of the spec?

**The spec gives no range for a break-even.** 12 §3 gives a recommended size for each line and 12 §1 says that it locks nothing. Appendix B gives prices and costs of single items, and no volume at which a line pays.
9.P1e filled the gap: bands were written into the config with a reason before each study was run, and were to be kept. The table sets each study beside those bands, 12's size beside them, and says which hold.

The prices the studies use were compared by eye with appendix B §§6 and 9 and are inside its ranges: treasury $250 and $2,500 a month, acquiring 0.45% and 15%, programs $0.50 to $2.00, servicing 25 and 44 bp at $90 and $1,200 a loan, advice 0.80%, trust 0.75% with $3,000 at least, agency 14%, card interchange 2.0%, a home loan $11,687.50 to make.

"Own costs" is what the game tells the player before a launch (`engine.businessStudies`, on the invented group of A1, assets $53M), or the study's base case where the line has one. "With common costs" is the study run now by its command. Two figures are by revenue and by risk weight.

| Line | Command, `pnpm sim:run` | Band in the config | Size in 12 §3 | Break-even, own costs | With the bank's common costs | Own / with common costs | Cause of the miss |
|---|---|---|---|---|---|---|---|
| 3 Treasury, partner | `--business-profit`, `--treasury-example` | 10–14 clients | 150 clients | 12 | 24 | in / above | the band was set on the template alone, before the desk's services had costs |
| 3 Treasury, built | the same | 70–85 clients | 150 clients | none in 100 | 88 (88 carried of 100) | out | a team of one with all nine services costs more than 100 clients bring |
| 4 Merchants, referral | `--merchant-example` | 60–180 | any | 172 | none in 200 | in / never | common costs of a small bank |
| 4 Merchants, sales partner and own | the same | 350–900; 450–1,100 | $1B of card sales | none in 250 | none in 500 | never | one team reaches $75M to $150M of sales a year, far under $1B |
| 5 Agent cards | `--cards-example` | 700–850 accounts | any | 1,000 (study 990) | none in 2,500 | above | the band counted every account as active and left out reviews of applications |
| 6 Own cards | `--issuing-example` | 1,100–1,600 accounts | 25,000 | 4,462 (study 3,944) | none | above | credit losses and funding over what the band assumed. Under the advised size |
| 10 Mortgage banking | `--mortgage-example` | 8–16 files a month | $250M a year (52 files a month) | not told apart | none in 16 at 100 bp; 13 at 250 bp | never at the usual margin | one desk makes $77M a year at most; a file costs $11,687.50 (B: $11–13K) and brings $6,400 |
| 11 Servicing | `--servicing-example` | 800–1,800 loans | 5,000 | not told apart | 1,237 | in | — |
| 13 Warehouse | `--warehouse-example` | 12–25 lenders | $1B of assets | 15 | none in 48 | in / never | common costs of a small bank |
| 15 SBA | `--sba-example` | 16–27 loans a year | 20 a year | not told apart | 21 | in | — |
| 17 Asset-based lending | `--abl-example` | 18–36 lines | $2B of assets | 25 | none in 32 | in / never | common costs of a small bank |
| 18 Leasing | `--equipment-example` | no band | $500M of assets | none in 160 | 278 of 2,592 curves cross; the live desk none in 130 | never | one file at the usual spread leaves less than the desk costs |
| 19 Fund finance | `--ndfi-example` | 20–34 funds | $5B of assets | 27 | none in 64 at the usual size | in / never | common costs of a small bank |
| 20 Syndications | `--syndications-example` | $30M–120M placed a year | $3B of assets | $32M at $1B; $48M at $3B | $80M at $1B; $144M (revenue), $96M (risk weight) at $3B | in / in part above | the band was set on the desk's own cost |
| 21 Customer swaps | `--customer-derivatives-example` | $100M–250M a year | $1B of assets | none in $16M | none in 972 curves | never | the desk's limits and the bank's borrowers allow few swaps |
| 23 Correspondent | `--correspondent-example` | 15–45 banks | $5B of assets | 22 | none it can reach | in / never | the crossings there are need more places or fees than the agreement allows |
| 24 Trust | `--trust-example` | 170–220 clients | $250M of clients' assets | none in 120 | none in 240, $3,825 a month short | never | a team for $30M to $60M of assets, far under $250M |
| 25 Wealth | `--wealth-example` | 450–550 clients | $100M | none in 240 | 483, past the 240 two advisers carry | in, out of reach | an adviser's load is 120 clients |
| 26 Outside broker | `--wealth-example` | 70–105 clients | any | 62 | 60 at a 35% share | below | kinder than the band: the bank needs no people of its own |
| 27 Broker-dealer | `--dealer-example` | 500–850 clients | $500M | none in 240 | none in 2,016 cases | never | net capital and a team for $60M of assets, far under $500M |
| 29, 30 Agency | `--agency-example` | 1,050–1,400 clients; $3M of premium | $3M of premium | none in 600 (the live team) | 1,242 with more places ($2.48M) | in, out of reach | two producers carry 600 clients |
| 31 Insurer | `--insurer-example` | $8M–25M of premium | very large | $11.0M | none (revenue); $19.3M (risk weight) | in / never by revenue | common costs |
| 32 Investment bank | `--capital-markets-example` | $3M–8M of fees | $10B of assets | 9 mandates, $4.5M; never earned back in ten years | 14 and 13, where 9 come | in / out of reach | one banker hears of nine a year |
| 33 Municipal department | the same | $200M–600M a year | $5B of assets | 39 issues, $390M, where 36 are closed | 62 and 61 | in, out of reach | one team closes 36 issues a year |
| 34 Securitization | `--securitization-example` | $200M–500M a year | $250M–500M an issue | none in $300M | none in 72 curves | never | each issue pays $600,000 whatever its size, and loans are sold at par or less |
| 35, 36 Cards of programs | `--baas-example` | 15,000–50,000 | $500M; 10,000 | none in 15,000 | none in 30,000 | never | oversight costs come before the accounts |
| 36 Health savings | the same | 10,000–25,000 | 10,000 | 9,839 (7,710 with a partner) | none | just below / never | common costs |
| 37 Community, funds | `--community-example` | $6M–25M paid in | any | $20.85M | $65.75M and $69.54M | in / above | common costs of a small bank |
| 37 New markets funds: yield | the same | 5–9% | any | 4.90% | the same | below | the middle price, and what failures take back |
| 38 Title, with policies | `--title-example` | 8–16 files a month | many home loans | 8 | 25 and 24 | in / above | common costs of a small company |
| 38 Closings alone | the same | 20–45 files a month | many home loans | 40, never earned back | 148 and 146 | in / above | a fee alone, $540 a file |
| 40 Processing | `--processing-example` | 75,000–250,000 accounts | $10B of assets | 129,318 | 251,837 and 238,396 | in / 1,837 above by revenue | common costs |

**Judged line by line, the sentence of 23 does not hold for the phase as a whole.**

- **On their own costs, inside the band and within reach (13):** treasury with a partner, merchant referral, servicing, warehouse, SBA, asset-based lending, fund finance, syndications, correspondent banking, the insurer, community funds, title, processing. The investment bank breaks even inside its band and is never earned back; closings alone likewise. Servicing and SBA are told with common costs in them.
- **Inside the band and out of reach of the smallest team (3):** wealth, the full agency, the municipal department. The municipal dealer that is a company needs 28 issues of the 36 it can close, $280M, and is inside.
- **Outside, or no break-even at any size the team can carry:** treasury built, merchants beyond referral, both credit cards, mortgage banking at the usual margin, leasing, customer swaps, trust, the broker-dealer, securitization, program cards, the yield of new markets funds. The outside broker and health savings are a little below their bands, which is kinder.
- **With the bank's common costs** only servicing, SBA, the insurer by risk weight, processing by risk weight and syndications at some sizes stay inside.

Two causes explain most of it. The studies are of the smallest team at a small bank, whose common costs are spread over little; and some bands were a rough sum made before the costs of the desk were written. No figure was changed (W8). It is an exception for the owner; `*.json` of each line and the bands are Phase 12's.

STATUS item 89 still says 129,321 and 251,877 accounts. The command gives 129,318 and 251,837, as `denovo/README.md` has had since Stage 34. All other figures of items 9, 32, 39, 52 and 75 came out as written.

### Worked again by hand

`own.py`, from the figures of the config and none of the game's code:

```
title, files a month with policies            mine 8      study 8      agrees
title, closings alone                         mine 40     study 40     agrees
servicing, loans                              mine 1237   study 1237   agrees
wealth of the bank, clients                   mine 483    study 483    agrees
investment program at 35%, clients            mine 60     study 60     agrees
agent cards, accounts                         mine 990    study 990    agrees
treasury with a partner, clients              mine 24     study 24     agrees
treasury built, clients                       mine 88     study 88     agrees
mortgage at 250 bp, files a month             mine 13     study 13     agrees
mortgage at 100 bp, files (16 at most)        mine None   study None   agrees
municipal issues a year                       cost 1410000 a year, needs 39, study 39 (cost by hand, contribution the study’s)
investment bank mandates                      cost 2400000 a year, needs 9, study 9 (cost by hand, contribution the study’s)
```

## A3. Games on the supplied data

**The count.** W8 allows six games. Nine short trials on the supplied data came first, so fifteen were played, not six. The trials used a seed of their own (`TRY`) and 34 to 50 months, and are not read against a study. They were still games on the supplied data, and what they showed changed the plan.

| Trial | Plan played | Months | What it showed |
|---|---|---|---|
| 1 | game 6 | 36 | the script runs; the home loan desk sold nothing; the municipal desk signed 4 or 5 of 33 to 40 issues a year |
| 2, 3 | game 2 as first planned, $60M | 40, 40 | the bank lost $0.7M to $1.0M a year; its board opened neither syndications nor the settlement company. Trial 2's extra printing failed at the end and it was played again |
| 4 | game 1 | 36 | the municipal desk signed none of 73 issues, 33 times for want of free cash |
| 5 | game 4 | 48 | financial standing came in month 30, the insurer opened in month 45; the home loan desk made about a loan a month |
| 6 | game 1, changed | 40 | with cash kept, the municipal desk closed issues in 13 months of 19 |
| 7, 8 | games 5 and 3, changed | 46, 50 | the lines open; both dealers stood still in the same month, by a failed supplier or an incident at the bank |
| 9 | game 6, changed | 34 | the script stands as handed over |

What was changed after them, and why:

1. **Cash.** In games 1, 2 and 6 the bank keeps a quarter of its assets in cash. Reason: under the Balanced style no cash was free and the municipal desk could sign nothing. This raises what that desk does; a player who leaves the style as it is gets the trial's result, which is nothing.
2. **Home loans.** In games 4, 5 and 6 every fixed 30-year loan is sold. Reason: the style kept them all, and mortgage banking had nothing to sell.
3. **Game 2** became $100M with syndications alone, from $60M with three lines. Reason: the first bank was too weak to open any. The settlement company moved to game 5.
4. **Months.** Games 3, 4 and 6 went from 144 to 180. Reason: financial standing waits for a first community reinvestment rating.
5. An order that was signed and did not settle is signed again the month after.

Changes 1 and 3 were made because a line did no business. The games therefore show what the lines do when the player makes room for them, and not how often a player will. No change was made to a figure of config, and none after a seed of the plan was played.

GAMES

## A4. Open items

`open-items.md`: STATUS has 154 items, 80 closed and 74 open. All 74 are in the table, each with why it is safe, where it lands and how it closes. None is without a home.
CLOSED_CHECK
