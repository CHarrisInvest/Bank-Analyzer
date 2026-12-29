# Phase 9 final acceptance assessment · 28 December 2026

## Outcome

Business Lines is built as 9.P1 asks, and the checks below pass on Linux, with the exceptions named here. **The final strict chain failed on one step, the time of a forecast,** and the owner accepted that as a listed exception (9.36.42). No figure of config was tuned, and no budget, pin or test was loosened. One fault of the engine was found and mended ([B-1](#faults-of-the-engine)); no save version was raised.

Three things are not met:

1. **"Break-even curves match spec ranges" (23) does not hold for the phase as a whole.** On their own costs 13 lines break even inside their band. With the bank's common costs only a few do. [Table](#a2-break-even-against-the-ranges).
2. **The strict forecast budget is not held.** The final chain, on one machine of GitHub, measured 163 ms where 150 is allowed, and ended there. This session's machine took 165 to 210 in seven runs. Four other machines met the budget, with 116 to 146. The code sits near its budget and passes or fails by the machine and the moment. [Speed](#speed).
3. **Nothing here was seen on Windows Edge or on the owner's laptop.** [What only those machines can show](#c5-what-only-the-owners-machines-can-show).

**The owner accepted the miss** (9.36.42), 29 December 2026: "Handle as recommended (option 1)". It is a listed exception. The forecast's speed goes to the laptop check of Phase 12, and the budget stays at 150 ms.

**The owner's answer to three earlier questions**, 28 December 2026: "Handle questions as recommended". It covers these three and nothing else. Each is a row of the [decision register](OWNER_DECISIONS.md#phase-9-stage-36--acceptance):

| Row | Decided |
|---|---|
| 9.36.24 | The final strict chain runs whole on one machine of GitHub, and the miss of this session's machine is recorded beside it. It ran so and failed: 9.36.42 |
| 9.36.25 | The sentence of 23 on break-even does not hold for the phase as a whole and is accepted as a listed exception. The figures go to Phase 12 |
| 9.36.26 | The Windows Edge images of Phase 9's screens go to Phase 12 with the older ones |

**Three findings on businesses were mended after the acceptance**, 29 December 2026, on the owner's word: "Handle 1-3 as recommended. Note 4 as an open item for phase 12". The fourth is the time of long games with businesses, which pass the budget of a month, most of all beside a syndications desk ([B-2](#faults-of-the-engine), items 15, 26, 120 and 161): it is noted for Phase 12. The rest of this record tells the game as the acceptance found it. [What the repairs changed](#after-the-acceptance-three-repairs).

## Boundary and how to reproduce

- **Base:** the commit of the first part of Stage 36, [a1ee7088](https://github.com/CHarrisInvest/Bank-Analyzer/commit/a1ee70886a06f92788ca44a8d407ffa0b2c9f844), tree `53f00bdf`. Its six checks passed in run [52327446330](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/52327446330).
- **What the acceptance changed:** screens; tests; two tools; and eight files of the engine, for B-1. No config.
- **Why figures played on the base still stand.** The engine's change puts a floor of nothing under the limits that fund finance, asset-based lending and warehouse lending reckon and save. Two pages, correspondent banking's and customer swaps', show nothing where they showed a figure under nothing; what those two save is as it was. The code runs only for a bank that has such a desk, and its result differs only where the bank's total capital is under nothing. The standard game, the strategies, the panel's own bank and the six games of A3 have none of these desks. It was not left at the argument: the strategies and the panel's thirty seeds, in ten parts, were played again on the joined version (run [52379085449](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/52379085449), tree `06977a19`). Both are the same to the byte as on the base, but for the seconds printed.
- **Data** `2026-06-30-ba8e91da0b`, Node 24.24.0 on GitHub, pnpm 12.26.0. Rules of 1 July 2026. Linux; no raw data; no rebuild.
- **The checklist** was frozen before any result was read. It follows row 36 of [9.P1](24_design_decisions_and_realism_notes.md#2026-12-18--phase-9-proposed-plan--business-lines-9p1), its evidence rules, 23 and 22 §§4 to 6.
- **Scripts** written for this acceptance alone, the probes named below among them, are kept with the evidence on `phase-9-checkpoints`. Two stay in the game as tools, `bin/long-play.ts` and `bin/own-books.ts`. The commands are in the [README](../../denovo/README.md#stage-36-verification).

| Run on GitHub | What it played | Tree |
|---|---|---|
| [52336872793](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/52336872793) | The industry panel whole and in ten parts, six strategies, volume, pairs, profitability, history, group | `53f00bdf` |
| [52340068387](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/52340068387) | The six strategies at the commits of Stages 32, 33 and 34 part 1 | those commits |
| [52342673674](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/52342673674), [52347820597](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/52347820597) | Six games with businesses, and three of them again to see causes | `53f00bdf` |
| [52353919424](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/52353919424), [52355507722](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/52355507722) | Screens measured: grid, transfer, times, memory, pictures, companies in debt | `53f00bdf` |
| [52358455185](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/52358455185) | Fifteen long games with their own books | `2f70534e` |
| [52362594624](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/52362594624) | The strict ten-year game on three machines | `53f00bdf` |
| [52362854115](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/52362854115) | The suites on the first joined version, screens and lines | `d672d063` |
| [52379070271](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/52379070271) | The suites on the joined version with unit B and the review's mends | `06977a19` |
| [52379085449](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/52379085449) | The strategies and the panel again on that version | `06977a19` |
| [52392527989](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/52392527989) | The final strict chain, whole on one machine | `00e22c98` |
| [52392543739](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/52392543739) | Every unit test and the worked examples on the chain's tree | `00e22c98` |

On the first joined version 11,313 unit tests in 522 files and 409 browser tests passed, each exactly once; lint, types and the web build passed; the 45 worked examples came out as at a1ee7088; and the 15 browser tests new by then passed five times over, 75 of 75. The review and unit B changed the tree after it. On the version with both: 11,354 unit tests in 525 files and 412 browser tests, each exactly once; lint, types and web build; the 45 examples as at a1ee7088; `on-its-way`, `after-signing` and `just-signed` eight times over, 112 of 112. Round 2 changed five files after it: correspondent banking's lock, put back as it was, and its page, one tool and two tests.

**The final strict chain** ran on the reviewed tree `00e22c98`, whole on one machine (run [52392527989](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/52392527989), Xeon Platinum 8573C, four CPUs, 21:48 to 23:30 UTC). `pnpm verify --acceptance` ended with exit 1 after 89.3 minutes. Of the 12 steps it reached 11 passed: lint, types, 11,355 unit tests in 525 files, each exactly once, both backtests, industry, stress, credit, runs, failures and operations. **The twelfth, the ten-year game, failed on the forecast alone.** The chain stops at a failed step, so the web build and the browser tests did not run in it. They ran by themselves on the same code: run [52408944667](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/52408944667), passed, the build and 412 of 412 browser tests, each once. The checkpoints command after the chain ended with 0. All unit tests and the 45 worked examples passed on the same tree in run [52392543739](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/52392543739) as well.

## Requirements and evidence

| Point of the checklist | Evidence | Result |
|---|---|---|
| A1 · each line's config, engine, accounts, measures, add-ons, advice, ways in and out | `acceptance-lines.test.ts`, 186 tests on a list copied by hand from 12 §§3 and 5 | Held. One line has no result of its own (finding 3) |
| A2 · break-even curves | 29 study commands run now; 12 studies worked again by hand | **Not held for the phase as a whole** (9.36.25) |
| A3 · studies beside supplied-data games | Six games, 972 months, every invariant every month, 0 faults | Read. Three findings |
| A4 · every open item has a home | 154 items: 80 closed before, 74 each judged | Held. [Open items](STATUS.md#open-items) |
| B1 · combined shocks, each loss once | `parted-loans-all-shocks.test.ts`; four invented games and two on a stormy coast; own books reckoned from the journals | Held to the cent, each month. Found and mended: B-1 |
| B2 · Manual, Policy, Delegated on every line | `reserved-acts.test.ts`, 38 lines, a year under each; the older tests named in B2 | Held. Lines with no mode of their own follow loan pricing or mortgage sales and say so |
| B3 · recovery; packets at 10, 20, 30 and 50 years | 15 long games and two more; `save`, `recovery`, `forecast-client` tests; on screen, C2 | Held, up to 21 credit years open. Item 60 closed |
| B4 · long histories | `desk-1`, two coast games, insurers and processors, 240 to 300 months | Books held, saves under 40 MB, packets give the whole game's forecast. **Time is not held:** a month takes 8.2 s at year 20 with a syndications desk, 1.5 allowed (B-2), and the coast games' forecasts 222 to 288 ms, 150 allowed (item 120). Items 45, 94 and 106 closed; 15 stays |
| B5 · no line active | `save.test.ts` and `economy-game.test.ts` pass on their pins as they stood; the standard game ends at `51a5881f26086403` on four machines | Held. Both backtests passed in the final chain |
| C1 · every screen, both themes, keyboard, contrast, 200% text | `all-screens.spec.ts` and the older suites; 302 of 462 pictures and both tours looked at | Held on Linux. Ten small faults found, nine mended, one left. Item 153 kept as it is |
| C2 · recovery on screen | `on-its-way.spec.ts`, `after-signing.spec.ts` and older suites | Held. Item 154 closed. One older fault left (item 162) |
| C3 · the production build | Two tours, 116 pictures each, no console error; bytes, times and memory | Within every budget of 01 §8 that Linux can show; memory close to its limit |
| C4 · Structure and Home with debts | Seven openings of three groups | Under half a second at the median. Item 146 closed |
| D1–D3 · six strategies and diagnostics | All commands exit 0; 60 years tie to the cent | Held but for the misses of [22 §5](#against-22-5) |
| E1–E3 · the industry panel | One whole run, 7,200 months, reckoned again from its rows | All held gates met. Consolidation cannot be judged before Phase 10 |
| S1 · strict budgets | The ten-year game, 15 samples a figure | **Not held.** 163 ms in the final chain, where 150 are allowed, and 165 to 210 on this session's machine; 116 to 146 on four others. The other four figures are within their budgets everywhere. Accepted by the owner as a listed exception (9.36.42) |
| S2 · W13 | Three pairs, turn about, the first part's commit against the joined version | Passed. Medians of three runs each in turn on this idle machine, 28 December, 21:47 UTC: mean month 968 → 936 ms, slowest quarter-end 1,404 → 1,338, forecast 169.4 → 171.7 (+1.3%), preview 198.7 → 197.1. Hash `51a5881f26086403` and 27.3 MB in all six. All six runs end 1 on the strict 150 ms alone, before as after |
| S3 · the bank with nine lines | [Item 120](STATUS.md#open-items) and B-2; the long games of B4 | Over the budget of a month. For the owner |

## A. Every line of business

### A1. The 42 numbers of 12 §3

`packages/sim/test/acceptance-lines.test.ts` holds a list copied by hand from 12: 42 numbers, 60 lines and add-ons, 47 steps of the add-on trees. A line left out, added or counted twice fails it. For each of the 60, on an invented group and on the terms the game proposes, it checks:

- its config read by its schema, its name, its owner and its advice with 12's size in it;
- the ways in: each of the four is there, or the catalog gives one reason why not; each way but a purchase has its study;
- that it is approved, set up and at work, with its costs in a row of the accounts, all rows adding up to net income to the cent;
- its measure, its break-even or why there is none, and its page;
- that closing it is allowed, that handing it over is open or refused with a reason, and that a business closed as soon as it stands is over within a year;
- that a price may be asked for the 27 lines that have customers by then, and that until Phase 10 nothing comes of it.

29 numbers have lines of their own, 8 are the bank's own books, 2 (12 and 28) are parts of other lines' agreements, 39 and 41 are not built, and 42 is the bank's boxes, books and what is left out, all by the owner's 9.P1b. The ten that are no line of their own are held by play too:

- *The eight books* (1, 2, 7, 8, 9, 14, 16, 22): a small bank with borrowers for each is played for eighteen months. Each book's products stand under it and no other, each has one row that earns, and the rows add up to the income statement to the cent.
- *12 and 28:* their steps are looked up in the add-on trees and shown to act. Government loans are refused before the approval, then made, pooled and serviced; annuities are placed and earned on with their step, and not without it.

P partner, B build, L lift-out, B* a purchase, proposed only: it closes in Phase 10 (9.P1a). W wind down, H hand over to a partner. Selling a business is a price told and an offer noted, for every line that has customers; no sale closes before Phase 10. "A1" under income means the new test plays the line until its own row earns.

| No. | 12 §3 | In the game | Ways in | Where its own income is proved | Ways out |
|---|---|---|---|---|---|
| 1 | Consumer deposits and debit | the bank's book |  | A1: its row; `fees.test.ts` | — |
| 2 | Business deposits, basic cash management | the bank's book |  | A1: its row; `fees.test.ts` | — |
| 3 | Treasury management | treasury + 9 services | P B L B* ; services P B | `--treasury-example`: $20,805 in twelve months; each service charged, $21 to $70 a month; `treasury-management.test.ts:133`. Integrated payables: `issuing.test.ts:183` | W H; services W |
| 4 | Merchant services | merchant, merchantSub, merchantCompany | P B L B* | A1; `--merchant-example`: all three owners | W H |
| 5 | Agent credit cards | agentCards | P B L B* | A1; `--cards-example` | W, H refused at work |
| 6 | Own credit cards | ownCards | P B L B* | A1; `--issuing-example` | W, H refused at work |
| 7 | Consumer lending | the bank's book |  | A1: its row | — |
| 8 | Auto loans through dealers | the bank's book |  | A1: its row | — |
| 9 | Home loans kept | the bank's book |  | A1: its row | — |
| 10 | Mortgage banking | mortgage, mortgageOffice | P B L B* ; office B L B* | A1 for the bank's desk. The office earns nothing in a row of its own: finding 3 | W H ; office W |
| 11 | Mortgage servicing | servicing, servicingOffice | P B L B* ; office B L B* | office: A1 and `servicing.test.ts:212`; desk: `servicing.test.ts:125`, a fee of $113.12 in the first month | W H ; office W |
| 12 | FHA, VA, USDA; Ginnie Mae | within 10 and 11 | by their agreements | A1: pooled, sold and serviced; `mortgage.test.ts:171`, `servicing.test.ts:278` | with 10 and 11 |
| 13 | Mortgage warehouse | warehouse_lending | P B L B* | `--warehouse-example`; `warehouse.test.ts:91` | W H |
| 14 | Commercial lending | the bank's book |  | A1: its row | — |
| 15 | SBA and USDA | sba | P B L B* | `--sba-example`; `sba.test.ts:255` | W H |
| 16 | Farm lending | the bank's book |  | A1: its row | — |
| 17 | Asset-based lending | abl | P B L B* | `--abl-example`; `abl.test.ts:152` | W H |
| 18 | Equipment leasing | equipment, leasing, leasingCompany | P B L B* | `--equipment-example`; the bank's company $20,843 and the holding company's $5,756 of interest in twelve months (`probes/variants.mts`, `leaseco.mts`); `equipment.test.ts:140, 296` | W H |
| 19 | Fund finance | fund_finance | P B L B* | `--ndfi-example`; `ndfi.test.ts:209` | W H |
| 20 | Syndications | syndications | P B L B* | `--syndications-example`, whose participants are invented; `syndications.test.ts:252`. With the real other banks see finding 1 | W H |
| 21 | Customer swaps | customerSwaps, swapOffice | P B L B* | both owners $2,841 in the month of two swaps (`variants.mts`); `customer-derivatives.test.ts:36` | W H |
| 22 | Public finance | the bank's book |  | A1: its row | — |
| 23 | Correspondent banking | correspondent_banking | P B L B* | A1; `--correspondent-example` | W H |
| 24 | Trust department | trust + 5 services | P B L B* ; services B | A1; `--trust-example` bills each of the five services; `trust.test.ts:123` | W H ; services W |
| 25 | Wealth management | privateBanking, ria, advisory | B L B* | A1, all three owners | W; H for the bank's own desk, refused for the two companies |
| 26 | Brokerage with an outside broker | networking | P | A1 | W; H is what it is already |
| 27 | Own broker-dealer | brokerDealer | B L B* | A1 | W; H refused: a company's desk |
| 28 | Annuities | within 26, 27 and 30 | by their agreements | A1: placed and earned on; `agency.test.ts:313` | with them |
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

26 of the 46 lines that stand alone earn in the new test, 19 in the example, test or probe named. One, the mortgage office, earns nothing in a row of its own. Of the 14 add-ons the nine of treasury and the five of trust each bill in the test or example named; their income and costs are in their host's row, as 9.P1 has it for services of one desk.

### A2. Break-even against the ranges

**The spec gives no range for a break-even.** 12 §3 gives a recommended size for each line, and 12 §1 says it locks nothing. Appendix B gives prices and costs of single items. 9.P1e filled the gap: a band was written into each config with a reason, before its study was run or after a rough sum where the stage said so, and was to be kept. The table sets each study beside its band (9.36.27).

The studies' prices were compared by eye with appendix B §§6 and 9 and lie inside its ranges. "Own costs" is what the game tells the player before a launch, on the invented group of A1 with $53M of assets, or the study's base case where the line has one. "With common costs" is the study run now by its command. Two figures there are by revenue and by risk weight.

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
| 20 Syndications | `--syndications-example` | $30M–120M placed a year | $3B of assets | $32M at $1B; $48M at $3B | $80M at $1B; $144M (revenue), $96M (risk weight) at $3B | in / in part above | the band was set on the desk's own cost. The volumes are conditional: finding 1 |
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

- **On own costs, inside the band and within reach, 13:** treasury with a partner, merchant referral, servicing, warehouse, SBA, asset-based lending, fund finance, syndications, correspondent banking, the insurer, community funds, title, processing. Servicing and SBA are told with common costs in them. The investment bank breaks even inside its band and is never earned back; closings alone likewise.
- **Inside the band, out of reach of the smallest team, 3:** wealth, the full agency, the municipal department. The municipal dealer that is a company needs 28 issues of the 36 it can close, $280M, and is inside.
- **Outside, or no break-even at any size the team can carry:** treasury built, merchants beyond referral, both credit cards, mortgage banking at the usual margin, leasing, customer swaps, trust, the broker-dealer, securitization, program cards, the yield of new markets funds. The outside broker and health savings are a little below their bands, which is kinder.
- **With the bank's common costs** only servicing, SBA, the insurer by risk weight, processing by risk weight and syndications at some sizes stay inside.

Two causes explain most of it. The studies are of the smallest team at a small bank, whose common costs are spread over little; and some bands were a rough sum made before the costs of the desk were written. No figure was changed (W8). The studies say so before a launch, and 12 §1 lets a player go on. The figures and bands are Phase 12's.

Twelve results were worked again by hand from the figures of the config, with none of the game's code: title with policies 8 files and alone 40, servicing 1,237 loans, wealth 483 clients, the investment program 60, agent cards 990 accounts, treasury 24 and 88 clients, mortgage banking 13 files at 250 bp and none in 16 at 100 bp. All ten agree. For municipal issues (39) and mandates (9) only the cost was done by hand, and it agrees.

### A3. Six games on the supplied data

**W8 allows six games. More were played.** All units together, from their records:

| Games on the supplied data | Unit A, businesses | Unit B, long histories | Unit C, screens |
|---|---:|---:|---:|
| Trials of a script | 9 (34 to 50 months) | 15 (12 to 72 months) | — |
| Games judged | 6 (144 or 180 months) | 3 (240 months) | 4 groups in debt, three of them measured (34 to 48 months) |
| The same games again, to see causes or times | 3 whole; 3 in part | `desk-1`, whole or in part, once at other prices | the three groups |

So 24 trials and 13 games where six are allowed, beside the diagnostics 9.P1 prescribes and the banks the two tours found. **No figure was tuned on any of them** (9.36.31).

The trials changed the plan before a planned seed was played. In games 1, 2 and 6 the bank keeps a quarter of its assets in cash, since under the Balanced style no cash was free and the municipal desk signed nothing. In games 4, 5 and 6 every fixed 30-year home loan is sold, since the style kept them all. Game 2 became a $100M bank with syndications alone, since a $60M bank could open nothing. Games 3, 4 and 6 run 180 months, since financial standing waits for a first community reinvestment rating. **So the games show what the lines do when the player makes room for them, not how often a player will.**

Opening capital: $150M, $100M, $300M, $200M, $200M and $300M. All six played whole, 972 months, no fault. Millions of dollars over the whole game. "Own" is income less the line's own costs; the last two columns of figures take the bank's common costs off as well.

| Line | Game | Months at work / stopped | Largest year's volume | Study, own costs | Own result | By revenue / by risk weight | Agrees with the study? |
|---|---|---|---|---|---|---|---|
| Syndications | 1 | 86 / 45 | 0 led | 2 credits, $32M, at $1B | −3.3 | −6.1 / −6.1 | the loss yes, the volume **no**: finding 1 |
| | 2 | 130 / 1 | 0 led | the same | −3.3 | −7.1 / −7.1 | the same |
| | 6 | 156 / 11 | 0 led | the same | −4.2 | −7.7 / −7.7 | the same |
| Municipal department | 1 | 85 / 45 | 23 issues, $222M | 39 issues, $390M | −14.0 | −23.2 / −22.7 | yes, but for one year (below) |
| | 6 | 147 / 11 | 29 issues, $340M | the same | −17.2 | −27.8 / −27.3 | yes, but for two years (below) |
| Municipal company | 3 | 123 / 9 | 9 issues, $21M | 28 issues, $280M | −15.6 | −26.8 / −26.7 | yes |
| Investment bank | 3 | 85 / 37 | 8 mandates; $4.2M of fees | 9 mandates, $4.5M | −17.4 | −35.5 / −34.7 | yes: the year of $4.2M made $0.5M, all others lost |
| Insurer | 4 | 38 / 97 | $8.1M earned | $9.8M with one team | −17.0 | −37.7 / −36.4 | yes, a little kinder (below) |
| | 6 | 40 / 94 | $9.5M earned | the same | −14.5 | −30.8 / −29.3 | the same |
| Community desk | 1 | 88 / 45 | $20.0M held | $20.85M paid in | −14.0 | −19.9 / −20.7 | worse: no tax to use the credits on (below) |
| | 6 | 139 / 11 | $26.6M held | the same | −10.8 | −17.3 / −18.1 | yes, once the credits are counted (below) |
| Community company | 5 | 96 / 5 | $0.1M lent | no size of loans alone | −2.3 | −5.6 / −5.6 | yes |
| Title company | 4 | 30 / 107 | 5 files a year | 8 a month | −2.0 | −5.9 / −5.9 | yes |
| | 6 | 35 / 101 | 6 files a year | the same | −2.0 | −4.9 / −4.9 | yes |
| Settlement company | 5 | 87 / 23 | 5 files a year | 40 a month | −1.6 | −3.4 / −3.4 | yes |
| Processor | 5 | 112 / 0 | 387,144 accounts | 129,318 accounts | +2.7 | −62.7 / −55.6 | own: later than the study. Common costs: **no**, finding 2 |
| | 6 | 141 / 7 | 364,410 accounts | the same | +8.6 | −120.6 / −112.7 | the same |
| Mortgage banking | 4, 5, 6 | 460 / 7 | under one loan a month | 13 a month at 250 bp | −17.8 | −38.8 / −38.7 | yes |

**No line in any game earned anything over the game once common costs are taken off.** On its own costs only the processor did.

What did not agree at first sight was looked into:

- *Municipal department, game 6, eleventh year, −$7.0M.* $6,505,047 of it was lost in November 2036, in account 7189, as the ten-year Treasury went from 5.14% to 7.22% in one month: the rate shock of 04 §3. A dealer signs at the last close's rates and sells at the month's. Right by the spec.
- *Municipal department, good years under its break-even.* 20, 28 and 29 issues in a year made $0.2M, $0.4M and $1.1M, with larger issues than the study's $10M and gains as yields fell.
- *Insurer.* It made $0.05M to $0.4M in three years at $8.1M to $9.5M earned, where the study asks for $9.8M of one team. Close, and a little kinder.
- *Processor on its own costs.* It lost with up to 205,000 accounts and paid its way from about 300,000, since each new client's move is paid at once. It was earned back 9 to 10 years after it opened, against 75 months in the study.
- *Community desk, game 1, −$18.0M on the study's basis.* The bank earned too little to use the credits, which the study assumes it can, and $6.15M was written down on two funds bought with lapsed credits (account 8391). That is right by 9.30.24, and the page warns before signing.
- *Long stops of the insurers and the investment bank.* The group lost its financial standing: 97 and 94 months of the insurers' lives, 35 of the investment bank's (item 121). Nobody closed them, by the plan.
- *Title and settlement.* A bank of one to a few offices makes under one home loan a month, so there is no work. Part of the title company's long stops is the script's, which offered round sums the rule refuses.

### Findings on businesses

None was mended in the acceptance. All three are since, on 29 December ([after the acceptance](#after-the-acceptance-three-repairs)). What follows is what was found.

**Finding 1 · a syndications desk cannot place a loan made at the market's rate** (item 155). Three desks were at work 372 months and led nothing. In game 2's first nine years 28 of 202 requests, $109M, were over the desk's hold. None was led, for two causes, fourteen each:

1. *No other bank takes a piece.* A piece is placed at face (the owner, 9.27.2). The other banks value it as any bought loan: its rate less the 0.25% the agent keeps, against the market's, less a 2% discount for a loan hard to sell on.
2. *The bank's own check.* The piece it keeps must fit in what has closed of that product, while a loan is brought forward once half of it has closed. So a led loan is refused, and the bank makes the whole of it alone.

| Loan | Worth to another bank at the market's rate | Must be over the market by, points | Most a player may charge over it | Worth then |
|---|---|---|---|---|
| Business term loan | 97.50% of face | 1.26 | 0.42 | 98.34% |
| Owner's own premises | 96.63% | 0.62 | 0.42 | 98.93% |
| Offices, shops, industry, hotels, other | 96.09% | 0.51 | 0.42 | 99.30% |
| Apartments | 95.93% | 0.49 | 0.42 | 99.42% |

At the dearest price 63% fewer borrowers come, and one or two property loans in nine years might be led. It came with Stage 27, when real banks took the place of an invented panel that always took its pieces. No cent is wrong: the desk costs $0.6M to $0.7M a year with its common costs and earns nothing.

**A desk can lead now and then, at a price.** The long game `desk-1` asks the dearest of the five prices for every property loan, offers no business term loans and keeps cash for the piece it holds. It led 5 of 20 requests in 240 months, $13.4M with $9.0M placed. Its bank held $16.4M of property loans at month 120, against $73.7M for the same bank at the market's price, which led none of 44. That bears the finding out and is no way round it.

| Way out | What | Size | Risk |
|---|---|---|---|
| **A, recommended** | A piece taken as the loan is made is valued without the 2% discount and without the agent's 0.25%, which the borrower pays on top. What is still short of face, up to the arrangement fee, is paid to the banks out of it. The kept piece is held to the same half as any loan | Three places: `loan-bids.ts`, `loan-subscriptions.ts`, `lending.ts`; their tests, the study and the launch's words | Face stands. Desks begin to lead, so the study must be read again beside a game. Games with no desk do not move |
| B | A price of its own for led loans, up to 2 points over the market | A new setting with its preview, demand for it, a raised save version | Few borrowers would pay it; it treats the sign, not the cause |
| C | Keep the rule, and say in the study, at the launch and on the page that loans at market rates find no takers | Words and one figure | Line 20 stays one that earns nothing |

**Finding 2 · a processor carries most of the bank's account costs for accounts that are not the bank's** (item 156). 9.34.49 weighs the bank's pools by each company's people and work, and hosted accounts count beside the bank's own. In the twelfth year of game 5 the processor was charged $13.0M, and in the fifteenth of game 6 $24.9M, where the study's shares are of a small bank, $2.2M a year. So its break-even with common costs is of a bank of the example's size and no other. It came with Stage 34. No company's books, cash, tax or capital move. For the owner: weigh hosted accounts at nothing, or keep the rule and say so.

**Finding 3 · the mortgage office of a holding company has no result of its own** (item 157). After its setup its people, fees and gains are all in the bank's row: in twelve months at work, $54,955 of fees and $424,762 of costs there and nothing in its own. 9.6.2 has the bank underwrite, fund and deliver, and does not say that the office's people are the bank's cost. It came with Stage 6. 12 §1.5 asks for a result of each business, so for this line it does not hold as written. For the owner: say so on its page, or charge the office for its people and pay it for its work.

### The studies' items and the older open items

| Item | Judgment |
|---|---|
| 9 Syndications study | Read, stays. With common costs 54 (revenue) and 42 (risk weight) of 102 break-evens are over $120M a year. No new band was set, since one set after the result tests nothing (9.36.28). Beside the old overline: of the $179,317 a year one $25M credit brings, $99,317 is servicing the bank earns with no desk. Phase 12, with item 155 first |
| 10 Sizes of led credits | Closed: supplied-data games have reported them. Three desks at the usual prices led $0, one at the dearest $13.4M in twenty years. The cause was not size; see item 155 |
| 32, 39, 75 Capital markets, insurer, title | Read beside the games, which agree. Stay for Phase 12 |
| 52 Community development | Agrees where the bank has tax to pay. With none the desk loses most of what it pays in, and the study does not say so. Phase 12 |
| 89 Processing | Agrees on own costs, some years later. With common costs its figures are of one small bank (item 156). Phase 12 |

STATUS had 154 items, 80 closed. Each of the other 74 is judged there, with why it is safe, where it lands and how it closes. Sixteen test files that closed items name, chosen where money or capital is decided, were run again: 227 tests, all pass.

## B. Combined shocks, control modes, recovery, long histories

Fifteen long games ran on GitHub, one machine each, with every invariant of the engine and a reckoning of their own beside it. `bin/own-books.ts` adds up the journals of the bank, its holding company and each company, and calls no total of the engine: each entry, account, cash, equity, what an owner carries a company at, the group's balance sheet and result, and each loss once. Seven false books made on purpose are each found, among them a cent of the participants' money kept as a fee. **All 15 ended without a fault of the books.**

### B1. Shocks together

| What | Where | Result |
|---|---|---|
| Led, titled and guaranteed loans, an insurer, a title company, an agency; storm, run, fraud, recession, consent order, a failed bank and a branch sold **in one month**, and the year after | `parted-loans-all-shocks.test.ts`, 9 tests | Every book ties to the cent each month |
| The same kinds with shocks at random, 144 months, four seeds, invented | `shocks-1` to `-4` | With all three kinds of loan open: 324 months, 26 with a storm at an office, 18 runs, 9 recessions, 5 frauds, 11 orders, 4 failed banks, 5 branches sold, 11 suppliers failed |
| Several lines on the supplied data, Florida, 240 months | `coast-1`, `coast-2` | Nine lines at work at once in month 48 of the first, seven in month 60 of the second; 9 and 4 months of repairs after storms, 1 and 3 failed suppliers |

Two insurers at work at once cannot be: the game refuses the second while the first is not over (9.36.39). Most lines stood suspended from about month 105 in `coast-1` and 130 in `coast-2`, and led nothing. So several lines met storms at work for eight to ten years, not twenty.

### B2. Who decides

`reserved-acts.test.ts` (12 tests) puts 38 lines to work in four invented groups, hands every area to policies and to department heads for a year each, and signs nothing. No launch, closing, renewal, conversion, add-on, payment, office or share issue happens. The player's settings stay as they were, but deposit rates, which follow the rule. People and pace stay inside the player's bounds, and each desk names in the digest who decided. Taken back and given away again, each has the terms it had, through a save.

| Lines | Mode | Values kept by hand, limits, taking back |
|---|---|---|
| Treasury, cards (agent, own), merchant (three owners), sponsor banking, fund finance, asset-based, warehouse, correspondent, private banking, adviser, advisory, dealer, agency (three), trust | their own, by desk | `rule-and-back`, `terms-by-hand`, `one-term`, `terms-in-force`, `reserved-acts` |
| Swaps, securitization, municipal dealer (two owners each), syndications, investment bank, insurer, community (three), title, settlement, processing | their own, by desk | `desk-policy-by-hand`, `syndication-lifecycle`, `insurer-policies`, `community-book`, `capital-markets`, `title-company`, `data-services-group`, `reserved-acts` |
| Guaranteed loans, equipment leasing (three owners) | none: they follow loan pricing | `sba`, `reserved-acts` |
| Mortgage and servicing (two owners each) | none: they follow mortgage sales | `mortgage`, `servicing`, `reserved-acts` |
| Add-ons of treasury and trust | none: part of their host's desk | their host's |

Not at work in the new test, since they share a desk with one that is: mortgage and equipment at the bank, merchant at the holding company, credit insurance and the local agency, integrated payables, payroll and health accounts, networking, the add-ons. 26 §5's take-over button and 26 §8's templates are Phase 11's.

### B3. Recovery

A save opened as the same game and went on as it did in all 15 games, each month in the shocks and each third or sixth in the others. In a month whose shock was set by hand (a run, an order, a failed bank) the game played beside it is a copy in memory and not an opened save: no game stands so between two months, and a save of it is rightly refused. Older, damaged and foreign saves are refused (`save.test.ts`). Interrupted writes and late answers are held by `recovery.test.ts` and `forecast-client.test.ts`, and on screen by C2.

| Years | Forecast of 24 months from the bounded packet, equal to the whole game's to the last bit | Credit years open |
|---|---|---|
| 10, 20 | `desk-1`, `coast-1`, `-2`, `agent-1`, `-2`, `insurers-1`, `processor-1` to `-3`, `economy-1`, `packets-1` | 7, then 17 in `packets-1` |
| 30 | `packets-1`, `economy-1` | 21; 2 |
| 50 | `economy-1` at 600 months; `kept-1` | 0; 21 |

`packets-1` was to reach year 50 and its bank failed in month 542. That is right by the rules: in an economy held still its interest stood at $0.9M a month while its costs grew from $0.4M to $1.7M. Two replacements were played afterwards on this session's machine and are named as such (9.36.40).

### B4. Long histories

| Item | Result |
|---|---|
| 15 | `desk-1`, supplied data, a syndications desk for 240 months. Year 10: a month 2,188 ms, save 28.4 MB, opened in 0.9 s. Year 20: a month **8,198 ms** (1,500 allowed; slowest 14,274), save 35.3 MB (40), opened in 2.5 s, forecast 97 ms (150). Save within budget, month not. Stays open |
| 120 | `coast-1` and `coast-2` at year 20: a month 5,466 and 4,378 ms (1,500 allowed), save 34.6 and 32.4 MB (40). **Their forecasts are over the 150 ms too:** 276 and 288 at year 10, 222 and 235 at year 20. So are those of eight of the invented games, 156 to 241. Stays open |
| 21 | `syndication-held.test.ts` plays a seed whose piece misses by its own draw; 42 payments were missed so in the long games, five in `desk-1`. Closed |
| 45 | `insurers-1`: the first wound down in month 72 and over in 120 with nothing owed; the second open in 139 and paying claims from 143. Closed |
| 94 | `processor-1` to `-3`, 300 months: a year's profit for 182, 191 and 224 months on end. Closed |

### B5. No line at work

The two pins stand, 22 and 12 tests. Both backtests pass on the supplied data.

### Faults of the engine

**B-1, mended · a bank with a little equity left could stop the game.** What a bank owns of a financial company, and some tax assets, come off its regulatory capital, so a bank with $0.6M of equity and $2.0M taken off has total capital of −$1.1M. It is not closed that month. A desk of fund finance, asset-based or warehouse lending then set its limit for one borrower under nothing, which its own check refuses. With the invariants on, the month stopped. In a player's build the month was played and **the save was refused when it was opened**. Since Stages 19 to 21; no cent was wrong. The two limits are now never under nothing, where they are reckoned and where a save checks them. No schema was loosened. No save with such a month at one of these three desks opened before, so none plays on otherwise. Correspondent banking and customer swaps played on, but their pages told a limit under nothing; both now tell nothing, in the page alone, and an older save of a correspondent desk plays on to the same bits. `capital-under-nothing.test.ts` (14 tests) plays 42 lines so; five fail without the mend (9.36.38).

**B-2, not mended · with a syndications desk a month is played about four times over** (item 161). Where a trade among the other banks cannot be paid for, a bank with no desk clears it again inside the month. With a desk the whole game is copied and the month played again from its start, once for each round of refusals: 3.7 times for each month the desk was there, 12 at the most. What is played grows with the years, since the other banks hold 2,000 parts of one another's loans after a year, 20,900 at year 10 and 99,300 at year 20 (item 26). It is so in every month a desk exists, though `desk-1` led in four of 240. Since Stage 27. No figure is wrong; only time is lost. A month in which nothing is led, open or ordered could perhaps be played once. That it would come out the same to the last bit was not shown. For the owner with item 120.

## C. Screens, accessibility, platform

Linux, Chromium 159 with no graphics card. **None of this proves anything of the laptop, of Edge or of Windows fonts.** Measurements are of machines of GitHub on the base, before the mends of C1, and were not taken again.

### C1. Every screen

`all-screens.spec.ts` (10 tests) opens 97 pages of a game with five businesses at work, 12 of them again for a listed bank, the title and the eight steps of founding, each in Vault and Ledger comfortable, Vault compact, Ledger touch, and Ledger comfortable at 200% text, at 1280 × 800.

| Asked by 19 | Held on | By |
|---|---|---|
| Both themes, three densities | every page, title, founding (each theme with two densities, not all six pairs) | `all-screens`; `interface` has all six pairs on 14 pages |
| Names of controls, reached by keyboard; a part that scrolls is a stop with a name | every page, title, founding | `all-screens` |
| Guidance of each setting | the deciding tabs | `walkSection` in `game`, `treasury`, `operations`, `risk`; `walkPage` on business pages |
| Focus kept or given back | the 36 deciding screens; dialogs, menu, launch | `focus-kept`, `looks`, `interface` |
| AA contrast of text, of drawn charts, of chosen rows | every page, title, founding, reckoned from computed colors | `all-screens`, `looks` |
| The same where a chart is a canvas, and of the map | not on screen: the colors come from the tokens | `packages/ui/test/tokens.test.ts` |
| A cue beside color | every page | `all-screens`; forced colors in three places, `looks` |
| A table beside each chart, opened by keyboard | the 13 pages that draw one in that game | `all-screens`; the map has Markets > List |
| Announcement | the lines "No changes to apply" and "Signed for …" of the 36 deciding screens; the month closed; a save that fails | `focus-kept`, `just-signed`, `playMonth`, `interrupted`. No test reads all 110 status and alert places, and no screen reader was used |
| Stillness when asked for | every element of every page | `all-screens` |
| 200% text | every page: nothing cut, over the window or over other text; as many rows of a table | `all-screens`, `every-screen` |

One test makes ten such faults on purpose and holds that each is told.

**Looked at by eye:** 302 of the 462 pictures of the visual tests (all 231 of Ledger, 71 of Vault), the 116 of the Vault tour and 32 of the Ledger tour's 116, and 114 whole pages. Nearly all on contact sheets: such a look finds what is cut, empty or out of place, not a pixel.

| Fault | Now |
|---|---|
| Founding, "How it opens", at 200%: a way's costs lay under the card beside it | mended: the cards stand under each other when the text needs it |
| Founding, "Name and charter": the window scrolled with its bar, at 200% and in touch | mended, one line |
| Marketing > Overview: "Reach this county too" ran out of its button, every size | mended |
| Lending > Material loans, and property held on Workouts: "1 months ago" | mended |
| Credit quality, Pipeline, Portfolio, Material loans: a figure worth a look was amber and no more | mended once, in the table: a warning mark as tall as the text stands beside it, named "Worth a look" |
| Settings > Save and load: "Autosave #1 · This game" | mended: "Autosave #1, this game" |
| Plan > Capital plan: "Bank LEVERAGE", "Bank TIER1", "leverage" | mended: "Bank tier 1 leverage", "Group common equity tier 1", in a column as wide as before |
| 79 tables of 31 older screens could be scrolled by keyboard only because this browser allows it, without a name or a word that they go on | mended once: they use the scroll box the newer screens have, which now takes its panel's title as its name |
| Lending > Products in touch: the heading "Offer" is a little wider than its cell | left. Phase 12 |
| Reports: five headings cut short, on Per share, Changes in equity and the holding company's schedule | mended, one line of widths, and held by a test over every report of a listed bank |

**What the mends changed at 100%:** of 93 pages in both themes compared to the pixel before and after, 82 are the same. Four show a mend above, and seven now say "More columns across" over a table that already ran past its panel (9.36.34). The five headings of Reports were mended after that comparison.

### C2. Recovery on screen

| What breaks | Held by |
|---|---|
| The engine stops as an order is signed, before or after it has it; during a month; the forecast's worker | `interrupted`, `save-list`, `corporate`, `forecast` |
| A save cannot be written; a load is refused; the list's record fails | `interrupted`, `recovery`, `save-list` |
| A late answer | `interrupted`, `just-signed`, `corporate` |
| Reload, export, import, the same game to the last bit | `interrupted`, `recovery`, `save-list` |

**Item 154, closed.** On the base, Continue pressed before the engine had the settings went on saying "without them" once they were in force. The first mend said "Your changes are in force", and the review showed two cases where that is false. Now the question says whether changes wait on the screen and what Continue plays, a month, 12 months or to the quarter's end, and never that a change is in force. `on-its-way.spec.ts` has 5 tests, the review's two cases among them. `after-signing.spec.ts` holds the three things no test held.

**Known and left, older (item 162).** What is changed on a deciding screen after Apply and before the engine's answer is dropped by the answer, and the screen says only "No changes to apply". Rare; nothing false is said.

**Item 153, kept.** In 48 presses on eight screens at 200%, the line that says a change is applied is in full view wherever the button is whole or cut at its foot (32 of 32). With two fifths of the button left at the top edge the line stands 24 to 67 px above the window (16 of 16). It has the focus and is announced.

### C3. The production build on the supplied data

Two tours exited 0 with no console error and no page error: Vault and Ledger, 116 pictures each (106 before). A ten-year game, one cold and one warm visit at 3, 10 and 30 saves, times in ms, median / slowest:

| Measured on Linux | Budget | Phase 8 | Now |
|---|---:|---:|---:|
| 75,000 rows, sort, seven trials | 150 | 50 to 111 | 33 to 55 |
| 75,000 rows, filter | 150 | 32 to 75 | 26 to 45 |
| Compressed bytes through Home (local gzip) | 15 MB | 12,343,487 | 13,516,506 |
| Title, cold | 4,000 | 466 / 508 | 500 / 525 |
| Open the ten-year game, cold | | 3,701 / 3,849 | 4,231 / 4,243 |
| Save | | 3,008 / 3,026 | 2,441 / 2,494 |
| Preview of an edit | | 925 / 992 | 869 / 869 |
| Continue, cold; warm | | 1,438; 900 | 2,355; 2,387 |
| Plan; range of outcomes, cold | | 321; 7,479 | 283; 5,383 |
| Capital plan, cold | | 2,483 | 2,400 |
| Engine's worker, largest sample, MB | 600 | 307.35 | **597.16** |
| Forecast's worker, largest sample of the memory pass, MB | 600 | 182.71 | 180.36 |

**Memory.** The engine's worker came within 3 MB of its limit. At that sample 508 MB were buffers. Opening a ten-year game leaves some 452 MB of buffers. They fell to 206 MB at the first save and to 237 at the next month, but not at a second save (496), so most of it seems to wait to be let go. A sample is no peak: 600 MB may be passed between two samples. The cause was not looked for. In the timing pass the forecast's worker reached 218.47 MB. New item 158, for the memory trace of Phase 12.

Continue takes 0.9 to 1.5 s longer than in Phase 8, with Phase 9's rules in it. The map drew 23 to 25 times a second in software, which says nothing of a graphics card.

### C4. Companies in debt (item 146)

| Group | Engine, median ms | Page whole, median (slowest) ms | Here |
|---|---:|---:|---:|
| Holding company past its bills, Structure | 221 | 238 (431) | 644 (1,198) |
| Three companies whose bills wait, Structure | 282 | 337 (592) | 981 (1,548) |
| Two companies closing in debt, Structure | 62 | 118 (219) | |
| Three companies whose bills wait, Home, first visit of a month | 235 | 438 | 1,113 |
| The same, Home again in that month | kept | 41 (56) | 199 (259) |

The first panel is drawn in 9 to 22 ms on Structure and in 10 to 30 on Home. "Here" is this session's machine under load. Item 146 is closed: these are under the 0.8 to 2 s that STATUS named.

### C5. What only the owner's machines can show

- **Images.** 106 are committed. The visual tests now ask for **462**, 231 a theme: comfortable 204 at 1280 and 1 at 1440, compact 11 and 2, touch 11 and 2. All 106 names are still asked for; **356 are new**, and nearly all 106 differ, for the bar at the top. Commands: [README](../../denovo/README.md#windows-edge-reference-refresh-w12).
- Two pictures were taken while the page still said "Calculating" (`business-approval-ran-out`, `corporate-parent`). Their tests should wait for the answer before Windows takes them.
- **Laptop.** 60 frames a second in drag and zoom, a county picked within 16 ms, the first screen within 4 s, and memory with native allocations: [README](../../denovo/README.md#accelerated-laptop-evidence-01-8).
- 8.15.11 names the backlog of 18 December. It does not name the screens Phase 9 added since, so their wait was asked and not assumed. The owner gave it on 28 December (9.36.26): one refresh in Phase 12 for all.

## D. Six strategies and matched experiments

Each command ran once, whole, on tree `53f00bdf`, and exited 0; played again on the joined version the strategies are the same to the byte, but for the seconds printed. The figures were reckoned again from the raw rows, apart from the code that prints them. In all 60 July to June years pretax less tax is net, and provision is net charge-offs plus the change in reserves, both to the cent. All six banks are open after ten years. $M, stocks at month 120, flows over ten years, holds in months. **Phase 8's figure is in brackets.**

| Strategy | Assets | Loans | Deposits | Equity | Net | Provision | Deposit interest | Year-five return | Leverage | Held |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Consumer | 391.766 (383.330) | 208.667 (207.338) | 354.460 (345.268) | 36.128 (36.888) | 8.343 (9.101) | 15.270 (13.900) | 11.759 (11.686) | 1.294% (1.267%) | 9.465% (9.854%) | 0 (0) |
| Growth | 674.367 (842.481) | 341.465 (422.174) | 635.289 (800.397) | 37.492 (40.113) | 10.043 (12.990) | 22.106 (22.590) | 21.281 (22.150) | 0.792% (0.771%) | 5.760% (4.954%) | 17 (0) |
| Commercial | 315.964 (294.802) | 190.080 (189.727) | 281.676 (263.281) | 33.568 (30.982) | 5.374 (2.695) | 9.701 (11.959) | 11.478 (11.201) | 2.248% (0.930%) | 10.784% (10.664%) | 0 (0) |
| Conservative | 341.244 (334.020) | 169.438 (169.755) | 303.156 (295.674) | 37.250 (37.537) | 9.339 (9.604) | 9.474 (8.482) | 9.252 (9.325) | 1.231% (1.207%) | 11.135% (11.434%) | 0 (0) |
| Above | 762.972 (777.828) | 327.746 (327.315) | 729.872 (744.013) | 31.340 (32.152) | 3.301 (4.155) | 21.744 (19.641) | 32.146 (32.737) | 0.878% (0.854%) | 4.174% (4.205%) | 11 (9) |
| Manual | 597.897 (607.523) | 211.211 (222.184) | 577.266 (586.126) | 19.192 (19.985) | −9.268 (−8.488) | 19.701 (17.959) | 43.881 (44.217) | 0.570% (0.555%) | 3.217% (3.295%) | 25 (24) |

Year-ten efficiency, in that order: 64.27%, 68.72%, 66.75%, 67.13%, 74.90% (77.81%) and 107.54% (109.63%).

### What moved since Phase 8

The same command was run at the commits of Stage 32, Stage 33 and Stage 34 part 1. Change in ten-year net, $M:

| Step | Consumer | Growth | Commercial | Conservative | Above | Manual |
|---|---:|---:|---:|---:|---:|---:|
| to Stage 32 | +0.115 | +0.212 | +4.458 | +0.088 | +0.231 | +0.143 |
| Stage 33 | −1.122 | −3.505 | +0.361 | −0.567 | −1.379 | −1.287 |
| Stage 34, part 1 | +0.259 | +0.361 | −2.093 | +0.224 | +0.307 | +0.368 |
| Stage 34 to 36 | −0.009 | −0.015 | −0.047 | −0.010 | −0.014 | −0.004 |

By the stages' records: up to 32 the other banks trade loans (27); 33 brings storms; 34 part 1 a reserve on loans one payment behind and all missed interest paid; after that the other banks' fees by business. That nothing else in a step moved the other five strategies is inferred from Consumer.

- **Growth is held 17 months from growing, none in Phase 8.** The holds begin at Stage 33. Year seven, with the storm of month 78, takes $0.44M more provision, and leverage at month 84 is 4.81% where it was 4.99%. The two last years are $3.41M of the $3.51M lost. A formal agreement after an exam is the cause by elimination and not by sight; what tipped the rating is not known.
- **Commercial's net doubled, and it is luck more than a trend.** A few large loans decide it. At Stage 34 part 1 one $2.7M property loan falls behind and loses $1.0M. In the last step $1.9M of business loans fall behind and part of a provision moves from year four to year five, whose return goes from 1.81% to 2.25%. Which stage up to 32 raised its net is not shown.
- **Consumer and Conservative are further over 1.1% in year five.** 16.7 of 19.4 bp and 10.7 of 13.1 were there in Phase 8. Storms add 1.3 and 1.9, the repairs 1.4 and 1.1.

### The diagnostics

- **Deposit volume,** 58 rows, no failure. New money rises with the rate in all six fixed fields, as in 22 §3.2. At the market's rate and at 225 bp over it, month 24 holds $31.33M and $73.67M (31.32 and 73.69), and two years of net income come to −$2.658M and −$3.826M. A year after the reset, $44.76M and $72.48M are left. The banks differ from Phase 8 by up to $0.02M; no record says which stage did it.
- **Matched credit,** 86,400 rows, 1,200 books of 72 months. Net charge-offs over what was lent, player / other banks: flat 1.530% / 1.249%, mild 2.034% / 1.647%, severe 5.655% / 5.212%, prolonged 9.203% / 8.607%. All are Phase 8's. The player's highest reserve is a little higher (home loans, severe: 23.09% of what was lent, from 22.79%), which fits Stage 34's reserve on loans one payment behind; no run sets the two apart.
- **Profitability,** 558 records of 98 paths, all tying to the cent. 95 end active. Three end when the board removes the chief executive, all Manual: month 93 of the H5-A game and month 57 of both falling-rate paths. Every count and month is Phase 8's.
- **Group example.** Assets $13,400, debt $2,000, equity $11,400, the parent's cash $1,070, as in Phase 8. Every sheet balances.
- **History profiles.** All ended with every check passed: annual statements after a reload, the reload's hash, the full and the packed forecast, and a month more on each side. Bytes, and the save's growth since Phase 8:

| Book | Year 10 | Year 30 | Year 50 |
|---|---:|---:|---:|
| Standalone | 385,217 / 76,955 (+19.9%) | 950,342 / 76,823 (+21.9%) | 1,486,124 / 76,630 (+22.5%) |
| Holding company | 451,601 / 79,186 (+15.3%) | 1,136,681 / 79,144 (+16.0%) | 1,793,492 / 78,855 (+16.1%) |
| Rated group with dividends, debt and shares | 467,725 / 79,752 (+12.8%) | 1,216,027 / 82,115 (+13.0%) | 1,921,321 / 82,601 (+12.7%) |
| Premier listing | 414,313 / 81,580 (+16.4%) | 1,009,742 / 80,005 (+13.9%) | 1,581,953 / 79,103 (+12.2%) |
| Repeated share sales | 442,255 / 90,767 (+14.0%) | 1,103,031 / 89,187 (+11.1%) | 1,721,423 / 79,368 (+9.7%) |
| Its orders / registers | 33 / 34 | 113 / 113 | 170 / 169 |

A save grows by a few thousand bytes a year more than it did: the history of every close by business (Stage 5) and 34 more accounts. How much is each is not measured. Orders, registers, reviews, postings and dividends are identical to Phase 8's.

### Against 22 §5

| Reference | Result |
|---|---|
| Conservative consumer bank, a profit by month 18–36 | **Held.** First profitable quarter ends in month 21, for Consumer too. Losses return until month 33. The quarter to month 36 earns $45,748 (Consumer $60,405) |
| The same, return on assets of 0.6–1.1% by year five | **Missed, too high.** 1.231%, 13.1 bp over (Phase 8 10.7). Consumer 1.294%, 19.4 bp over (16.7). Margins are 4.52% and 4.68% where the median peer has 4.16%, and provision only 0.18% and 0.32% of assets. No tax release falls in the year. The median peer earns 1.40%, itself over the range. It does not last: both lose money in year seven and earn 0.76% in year ten |
| Aggressive rate buyer, commercial: grows faster | **Held in 13 of 14 invented paths** against Commercial. Missed in the H5-B game, $75.8M of deposits against $84.8M, with growth held for 40 months |
| The same, fails more in downturns | **Missed.** Neither fails in any path, so no difference in failures is seen. In the six falling-rate and adverse paths the buyer loses $0.10M to $0.29M more and ends with 1.9 to 3.3 points less leverage, but still 26% or more. A $30M start over five years is too much capital to fail, and 14 paths give no odds. Phase 12 |
| Mortgage banker without staffing discipline | **Not tested.** The business is there since Stages 4 to 7. No scripted player runs it. Phase 12's scripted strategies (23) |
| Serial acquirer; failed-bank buyer | **Not testable.** Buying banks is Phase 10's |

**Distinguishable, and none best at everything: held.** On the supplied data Growth leads in net income and loans, Above in deposits and assets, Conservative in leverage, CET1 ratio and the mildest worst year, Commercial in return in years five and ten, Consumer in margin, efficiency and return on equity in year ten. Manual leads in none of these. Over the 14 invented paths the highest net income falls to Above in four, Commercial in four, Consumer in three and Manual in three. One supplied economy and two invented seeds are few: this rules out no dominant strategy elsewhere.

## E. The industry panel

`pnpm sim:calibrate --layer failures --markets --seeds 30 --years 20 --earnings --detail`: 30 economies, July 2026 to June 2046, 4,249 banks, an idle player's bank that lends nothing, every invariant in each of 7,200 months. **One run, exit 0, PASS**, 16:28 to 18:46 UTC. SHA-256 of its log: `41aad1bb3f372f7957afa6933d545cef89f3c8af12aa1cd32ff517a501399f96`. The same seeds played in ten parts of three give the same rows to the byte. On the joined version the ten parts are the same again, but for the seconds printed. The whole panel in one run on that version, 20:28 to 23:31 UTC: exit 0, PASS, and the same but for the seconds printed.

**What ties.** 600 `H5` and 600 `Capital` rows. Opening banks less closures are the open banks in all 600 years, and the 1,400 listed failures match the counts by seed, year and month. Income less costs, provision and tax is net income within 1 cent; the eight sizes add up to the industry; provision is net charge-offs plus the reserve's change. All 18,623 offers of capital closed a quarter after filing, at or under what was asked.

| Gate | Limit | Now | Phase 8 | Phase 7.5 |
|---|---:|---:|---:|---:|
| Quiet years, mean failures (336 years) | 6 | **1.101** | 1.083 | 1.354 |
| 58 mild recessions, worst year: most / median | 50 | **5** / 2 | 5 / 2 | 5 / 2 |
| 15 moderate recessions, worst year: most / median | 50 | **17** / 3 | 18 / 3 | 23 / 3 |
| $100M to $10B, largest gap from efficiency as filed | 5 points | **2.4** (year 2, $1–3B) | met | met |

Under $100M, outside the gate, efficiency is over 5 points off in years 16 to 20 and ends at 81.4% against 73.0% as filed. Severe recessions are shown, not held (6.13.7):

| Seed, kind, years | Worst year | Share of banks | Phase 8 |
|---|---:|---:|---:|
| 16, housing, 10–11 | 253 (year 13) | 6.21% | 252 |
| 13, housing, 18–19 (the panel ends one year after) | 97 (year 20) | 2.30% | 98 |
| 24, commercial real estate, 9–10 | 85 (year 11) | 2.02% | 83 |
| 19, inflation, 5–6 | 65 (year 7) | 1.53% | 63 |
| 30, pandemic, 17–18 | 1 | 0.02% | 1 |

**Ranges shown, not held.** Margin 2.612% to 4.409%, return −0.468% to 1.931%. No year is under either range. **141 years are over 1.5% return, and 5 of them also over 4.2% margin** (Phase 8: 198 and 7). The cause is net interest and low provisions, not fees. The five are seed 12, years 17 and 18, and seed 25, years 18 to 20. Five years make a loss, all in or just after a severe recession.

### By seed

| Seed | Closed (Phase 8) | Worst year | Open | Fund, $M | Offers: filed / funded / net $B | Five of $1–3B, year 20 | Return over 1.5%, years | Phase 8 had |
|---:|---:|---:|---:|---:|---:|---:|---|---:|
| 1 | 19 (19) | 5 | 4,230 | 63.7 | 220 / 155 / 106.6 | 21.6% | 3, 6, 9–11, 14, 16, 20 | 11 |
| 2 | 23 (23) | 5 | 4,226 | 36.5 | 243 / 179 / 2.8 | 34.6% | — | 0 |
| 3 | 23 (21) | 5 | 4,226 | 37.2 | 354 / 271 / 19.9 | 24.7% | 5, 14, 18–19 | 6 |
| 4 | 19 (18) | 5 | 4,230 | 37.5 | 152 / 112 / 134.3 | 33.7% | 9, 14–15, 17, 19–20 | 8 |
| 5 | 21 (21) | 5 | 4,228 | 37.3 | 238 / 164 / 152.4 | 24.6% | 2, 4, 6, 8, 10–11, 13–14 | 7 |
| 6 | 21 (21) | 5 | 4,228 | 43.2 | 219 / 146 / 6.5 | 32.3% | 5–6, 9–10, 13 | 8 |
| 7 | 49 (51) | 17 | 4,200 | 48.3 | 1,653 / 1,349 / 378.5 | 21.3% | 17, 19 | 8 |
| 8 | 22 (23) | 5 | 4,227 | 42.9 | 204 / 155 / 2.7 | 30.9% | 9–12, 14–16 | 8 |
| 9 | 25 (25) | 5 | 4,224 | 92.8 | 262 / 181 / 13.9 | 25.4% | 10–11, 15, 18 | 6 |
| 10 | 20 (20) | 5 | 4,229 | 41.8 | 200 / 143 / 4.3 | 30.9% | 5, 20 | 7 |
| 11 | 22 (23) | 5 | 4,227 | 37.7 | 289 / 208 / 116.0 | 32.0% | 7–8, 11, 16, 18–19 | 7 |
| 12 | 18 (19) | 5 | 4,231 | 37.4 | 185 / 133 / 94.1 | 30.0% | 2, 10–13, 16–20 | 12 |
| 13 | 128 (131) | 97 | 4,121 | 2,319.9 | 1,237 / 704 / 97.7 | 25.1% | 3, 14–15, 18 | 5 |
| 14 | 19 (17) | 5 | 4,230 | 40.3 | 304 / 257 / 5.8 | 22.3% | 4–5, 7, 9, 11, 16 | 9 |
| 15 | 21 (21) | 5 | 4,228 | 44.0 | 279 / 222 / 11.5 | 26.4% | 4–5 | 4 |
| 16 | 437 (425) | 253 | 3,812 | 22,778.5 | 5,766 / 4,547 / 580.5 | 26.8% | — | 2 |
| 17 | 18 (18) | 5 | 4,231 | 37.5 | 176 / 126 / 1.6 | 28.1% | 2, 8–9, 12–14, 18 | 10 |
| 18 | 24 (25) | 5 | 4,225 | 54.5 | 234 / 142 / 106.6 | 30.2% | 6–7, 9–10, 12–17, 20 | 12 |
| 19 | 109 (109) | 65 | 4,140 | 1,153.9 | 1,533 / 1,084 / 66.1 | 24.0% | 4, 8–10, 13–16 | 11 |
| 20 | 18 (18) | 5 | 4,231 | 86.1 | 150 / 103 / 3.6 | 32.9% | 5, 9, 11–12, 17 | 8 |
| 21 | 37 (38) | 7 | 4,212 | 148.0 | 683 / 557 / 184.4 | 21.1% | 4, 7, 16–19 | 7 |
| 22 | 20 (21) | 5 | 4,229 | 52.8 | 193 / 140 / 1.7 | 32.1% | 8 | 2 |
| 23 | 20 (23) | 5 | 4,229 | 37.6 | 229 / 169 / 5.1 | 27.0% | 10 | 2 |
| 24 | 128 (120) | 85 | 4,121 | 1,721.2 | 1,615 / 1,211 / 91.8 | 23.8% | — | 0 |
| 25 | 33 (31) | 7 | 4,216 | 100.3 | 607 / 475 / 57.1 | 18.6% | 15, 17–20 | 6 |
| 26 | 23 (21) | 5 | 4,226 | 43.9 | 387 / 314 / 184.0 | 20.6% | 5 | 2 |
| 27 | 20 (20) | 5 | 4,229 | 39.1 | 184 / 125 / 1.7 | 31.3% | 3, 6, 17 | 4 |
| 28 | 20 (22) | 5 | 4,229 | 40.6 | 215 / 151 / 116.8 | 20.9% | 4, 13–18 | 9 |
| 29 | 24 (24) | 5 | 4,225 | 37.9 | 328 / 259 / 7.5 | 23.6% | 20 | 5 |
| 30 | 19 (19) | 5 | 4,230 | 54.8 | 284 / 205 / 18.0 | 30.1% | 5, 8–16, 19 | 12 |
| All | 1,400 (1,387) | 253 | — | 29,347.2 | 18,623 / 13,987 / 2,573.5 | — | 141 years | 198 |

"Five of $1–3B" is the five largest fee earners' share of the fees of the banks that opened at $1B to $3B.

### What the panel says

- **Failures did not fall in Phase 9: 13 more than in Phase 8.** Four seeds hold 802 closures and $27.97B of the cost, all in and after their severe recessions: 16, 13, 24 and 19. The other 26 close 598 banks, and only 71 different ones. By seed the change runs from −3 to +12. No record names a cause for seeds 16 and 24.
- **One very large failure:** seed 7, month 185, bank 103, $603B, for liquidity, sold whole on a single bid. Phase 8 had two of that bank.
- **Consolidation is far under 22 §4's 3% to 4% a year:** 0.055% on average. Failures are the only exit and nobody enters. Mergers are Phase 10's, so this panel cannot judge the target (item 160).
- **Concentration.** The median county's index goes from 1,764.5 to 1,785.0 in twenty years, and moves 19.9 at most in a year. Phase 8 ended at 1,764.7; why it now ends higher was not traced.
- **No deposit war.** The spread of the middle 80% of banks' rates narrows on checking, money market and savings by some 20 bp. It widens on small and large time deposits, from 127 to 146 and from 125 to 143 bp.
- **Credit.** Provision is 31 bp of assets in quiet years, 47 in mild, 70 in moderate and 119 in severe recessions. The rows hold no loss by product or region, so 22 §4's correlation across those is not shown by this command.
- **Fees, item 4 stays closed.** The five largest earners of the $1B to $3B group hold 18.6% to 34.6% in year 20, where one fault had given them 75% to 82%. **In the $3B to $10B group they go from 22.9% to 37.2%**: bank 2801 grows from 9.7% of its group's fees to 21.6% on average and leads on all 30 seeds. All its filed fees but $1M are "other" income, still a share of assets. That this is the cause is inferred, not tested. Phase 12, with item 115.

| 600 years | Phase 7.5 | Phase 8 | Now |
|---|---:|---:|---:|
| Closures (years 1–10 / 11–20) | 1,558 (698 / 860) | 1,387 (665 / 722) | **1,400 (657 / 743)** |
| For capital / for liquidity | 849 / 709 | 752 / 635 | 773 / 627 |
| Assets of the failed / cost to the fund, $B | 2,363.5 / 28.3 | 3,117.1 / 24.86 | 2,633.1 / 29.35 |
| Offers funded of filed | — | 12,626 of 17,094 | 13,987 of 18,623 |
| Return, mean / efficiency, mean | 1.402% / 55.04% | 1.401% / 55.05% | 1.365% / 55.29% |
| Return of the $1B to $3B group, mean | 1.927% | 1.931% | 1.487% |
| Year 20: loans / securities, $T | 31.48 / 18.60 | 31.48 / 18.50 | 30.49 / 19.42 |
| Year 20: leverage | 10.70% | 10.74% | 10.43% |

## Speed

`pnpm sim:run --months 120 --budgets --strict`, 15 samples for the forecast and the preview, nothing else running on the machine. The first five at tree `53f00bdf`; the chain's at `00e22c98`, as its twelfth step. The timed game runs none of the code changed between them.

| Machine | Mean month, ms | Slowest quarter-end | Forecast | Preview | Save, MB | Exit |
|---|---:|---:|---:|---:|---:|---:|
| *Budget* | 1,500 | 3,000 | 150 | 300 | 40 | |
| **This session's, Xeon at 2.10 GHz, idle** | 1,209 | 1,924 | **210, over** | 275 | 27.3 | 1 |
| GitHub, Xeon Platinum 8370C | 879 | 1,254 | 146 | 172 | 27.3 | 0 |
| GitHub, EPYC 7763 | 905 | 1,229 | 141 | 168 | 27.3 | 0 |
| GitHub, Xeon 6975P-C | 662 | 918 | 116 | 132 | 27.3 | 0 |
| The session machine of the first part, same commit | 665 | 959 | 122 | 141 | 27.3 | 0 |
| **GitHub, Xeon Platinum 8573C, the final chain** | 889 | 1,231 | **163, over** | 193 | 27.3 | 1 |

The hash after 120 months is `51a5881f26086403` on all six. The chain's fifteen forecasts took 152 to 199 ms, none of them under 150. Later the same day the forecast took 179 to 185 ms here by a harness, and 165 to 173 in the six runs of W13. **The budget is missed on two machines of six and was not changed.** This stage made nothing slower: by W13 the forecast moved by 1.3%, within what one machine varies. The code sits near its budget, and whether it passes depends on the machine and the moment. The chain was not run again to get another machine. The owner accepted the miss as a listed exception (9.36.42).

**A faster engine was tried and not taken** (9.36.32). Seventeen files, every result the same to the last bit. On an idle machine three rounds turn about gave forecast medians of 184.8, 179.1 and 185.4 ms before and 191.0, 181.9 and 169.7 with it: no gain beyond the noise. The time is spread over some 1,500 functions, the largest of them 5%, and 150 ms is not in reach on this machine by such changes.

**The bank with many lines** (item 120), and any bank with a syndications desk (B-2), passes 1,500 ms a month in long games on the supplied data: 2.2 to 2.7 s at year 10 and 4.4 to 8.2 s at year 20, on GitHub's machines with every invariant on. With several lines a forecast takes 222 to 288 ms in the coast games, where 150 are allowed; in `desk-1` it took 97 to 121. The save stays under 40 MB. The budgets are measured on the standard bank, which has neither.

## Exceptions and what is owed

| What | Whose | Why it is safe to carry | How it closes |
|---|---|---|---|
| Break-even curves outside their bands (A2) | Accepted by the owner as an exception, 9.36.25; figures Phase 12 | Advice locks nothing (12 §1); each study tells the player before a launch | Each line's figures and band kept or changed in Phase 12 |
| **Strict forecast over 150 ms**, in the final chain (163) and on this session's machine (165 to 210) | **Accepted by the owner, 9.36.42.** Phase 12, with the laptop check | Only time: every result is the same, and the stage made nothing slower. Four other machines meet it; no budget moved | A strict chain that passes on the reference laptop |
| Windows Edge images, 462 (356 new); the laptop | Phase 12, on the owner's machines (9.36.26, 8.15.11) | Every screen was measured or looked at on Linux; no figure hangs on it | Images taken and compared on Edge, the laptop's checks recorded |
| Syndications desk places nothing (155); processor's common costs (156); mortgage office's result (157) | *Closed on 29 December 2026* | | [Three repairs](#after-the-acceptance-three-repairs) |
| The time of a month, and with several lines of a forecast, in long games with businesses (120, 26), most of all beside a syndications desk (B-2; 161, 15) | Phase 12, by the owner's word of 29 December (9.36.53) | Only time is lost. 9.34.94 accepts it for large groups unless the engine can be faster with the same game | The owner's word on how the budgets speak of it, or a month played once where the desk does nothing, shown the same to the last bit |
| Engine's worker at 597 MB of 600 (158) | Phase 12 | Mostly buffers waiting to be let go; no fault seen | A memory trace with its cause |
| Misses of 22 §5 (159): year-five return over the range; no more failures of the rate buyer; the mortgage banker not played | Phase 12 | Observations, not gates; Phase 8 had the first two | Scripted strategies over more seeds |
| Consolidation (160); acquirer and failed-bank buyer; purchases and sales of businesses (14) | Phase 10 | No bank can be bought yet | Phase 10's own tests |
| One bank's fees in the $3B to $10B group (115) | Phase 12 | Counted in the totals, no fault of a book | A driver of its own for "other" income |
| Source checks and raw data (items 2, 3, 7, 38, 51, 74, 111) | The owner | Each figure stands in one file | The owner's reading, recorded against each decision |
| A change made between Apply and the engine's answer is dropped (162) | Phase 12 | Rare; the screen says that nothing waits | The draft kept where it is no longer the one sent |
| Every other open item | As [STATUS](STATUS.md#open-items) says of each | There | There |

**Reviews**, by two reviewers who had built none of it, each with breaks of their own.

| | Found | Mended |
|---|---|---|
| Round 1, screens and lines: FAIL on two points | Continue's question said that changes were in force which had been left or dropped. Ten of the 42 numbers were held by words alone. Besides: a mark too small to see, a column too wide, the sale not asked of a line | All, with tests. Rechecked with eight orders of events and six breaks: PASS |
| Round 2, money, capital, saves, long histories, D and E: FAIL on two points | The floor stood in what correspondent banking saves, so an older save no longer played on to the same bits, its page still told a figure under nothing, and no test held it. And this record still said that no engine file had changed. Besides: the new reckoning did not see a cent of the participants' money kept; five tests fail without the mend, not four; the coast games' forecasts were not told as over | All: the floor is on the page alone, the test and the reckoning catch their breaks, the words are put right. W13 follows: S2 |

The second reviewer found the money and the capital right. Six long games played again came out the same to the line, and D and E agree where they were reckoned anew from the raw rows. The last word, on round 2 and the whole: passed, with two sentences of the documents put right after it. One older test was changed in this stage, `recovery.spec.ts`: two of its lines read a label of the list of saves, which has new words.

## What was not tested

- Windows, Edge, a graphics card, a screen reader; every pixel; 160 of Vault's pictures by eye (their Ledger twins were).
- Whether the strict budgets hold on the laptop of 01 §8.
- Any line at the size 12 advises where that is $3B or more at the opening: no game can start there.
- How often a player who changes nothing opens or profits from a line: the games were given room (A3).
- The ten-year effects of any way out of the findings.
- What held Growth, what raised Commercial's net before Stage 33, and what closes 12 more banks on seed 16. Each would take a run of its own.
- Losses by product or region in the 30-seed panel, and the size of its single largest bank.
- The measurements of C3 on the version with the mends; B-2 on the coast games by profile.
- Two insurers at work at once, and nine lines at work through storms for twenty years.

## After the acceptance: three repairs

29 December 2026, a commit of its own after the acceptance (9.36.43 to 9.36.54). For findings 2 and 3 this record named two courses and recommended none; the ones taken are the coordinator's choice.

| Finding | Built | Before | After |
|---|---|---|---|
| 1, syndications | Way A. A part taken as the loan is made is valued without the discount for resale and without the agent's 0.25%, which the borrower pays on top. What is short of face is paid to that bank out of the fee, never beyond it. The piece kept needs half of it closed, as any loan | Game 2: led none of 28 requests in its first nine years | The same orders played again: led 19 of 23 in twelve years, $39.9M placed, $199,358 of fees, $6,084 of them passed on |
| 2, processor | What it hosts for other banks weighs nothing in the bank's common costs | Break-even in the example 251,837 accounts by revenue, 238,396 by risk weight. Game 5, twelfth year: $13.0M charged | 197,853 and 188,254, inside the band. $8.8M charged, mostly for people |
| 3, mortgage office | Its page, Performance and Business health show what its work earned and cost, and whose books it is in | $0 | Equal to the bank's row to the cent; no money and no total moves |

- **The syndications desk still loses money at that size.** Game 2's lost $2.84M on its own costs in 144 months, where the bank's requests over its hold are two a year. The study's bands and misses stand (item 9). By the sizes of loans a larger bank would not help it, and the owner has put it to Phase 12 (item 163).
- **Later the same day**, also on the owner's word, the part of the fee that belongs to the piece the bank keeps is earned over that piece's life (9.36.55).
- **A game with no such line did not move.** Both pins, both backtests and every calibration of the chain; the six strategies and six of the panel's thirty seeds as in run [52379085449](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/52379085449) to the byte, but for the seconds printed. Of the 45 examples two moved, `--syndications-example` by the 0.25% and `--processing-example` by the share.
- **Saves** of an older version are refused (120, rule 62).
- **Reviewed** by one who had built none of it: passed, with seven small points, all mended.
- [Evidence](../../denovo/README.md#stage-36-repairs-verification).
