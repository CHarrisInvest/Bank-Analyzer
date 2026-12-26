# Stage 35 inventory — dedicated screens (preparation only)

Prepared on 26 December 2026 on the code and records of Stage 34. **Stage 35 is not begun**: it waits for the owner's word (9.34.10).
This is a reading of the specs and the code. Nothing was run: no test, build, game or browser. Paths are under `denovo/`; `sim`, `config` and `web` stand for `packages/sim/src`, `packages/config` and `apps/web`.
Sources: 9.P1 row 35 and "At 35 show ..."; the units A to H of `.claude/commands/run-phase.md`; [12](12_business_lines.md), [19](19_ui_ux_spec.md), [20](20_reports_metrics_analytics.md), [21](21_new_game_and_onboarding.md), [26](26_automation_and_delegation.md); the open items of [STATUS](STATUS.md).

## 1. Lines and families
`config/data/businesses/authority.json` registers **60 lines: 46 that stand alone and 14 add-ons** (9 of treasury management, 5 of trust).
Owners: the bank 39 (14 of them add-ons), a company of the bank 5, a financial subsidiary 1, a company of the holding company 11, of a financial holding company 4. So 21 lines are companies with books of their own.
A profile has an id, an owner, its routes and a note, and **no plain name**. The names below are proposals.

Every line shares these orders: `business` (launch, renew, restart, cancel, runoff, convert, offer, relicense), `allocation`, and `modes.staffing`. A company's money, and the first payment of every line, go by `entityOrders` (capitalize, commit, advance, distribute).
Every line shares these read models: `engine.businesses` (`profiles[]`, and `cases[]` with constraints, bars, reviews, entity) and `engine.profitability`. The table names what each family adds inside `cases[]`.
"Service desk" is `service.lines[].policy` (mode, producers, most producers, price, growth, utilization, posture).

| Family (catalog ID) | Lines: id, plain name, owner | Read model in `cases[]` | Family's own orders |
|---|---|---|---|
| Treasury management (3) | `treasury` Treasury management, bank | `desk`, `economics`; top level `treasury` (boxes too) | service desk; `treasury` terms, transfer |
| Its add-ons, all the bank's | `achOrigin` ACH origination; `remoteCapture` Remote deposit capture; `positivePay` Positive pay; `lockbox` Lockbox; `reconciliation` Account reconciliation | as above | `treasury` terms (a tariff for each module) |
| | `domesticWire` Domestic wires; `internationalWire` International wires; `sweep` Sweeps; `integratedPayables` Integrated payables | as above | as above |
| Safe boxes (42) | no line of its own; an order of the bank's | top level `treasury.boxes` | `treasury` boxes |
| Cards (5, 6) | `agentCards` Agent card program, bank; `ownCards` Own card issuing, bank | `cards`, `issuing` | service desk with `issuing`; `cardTransfer` |
| Merchant services (4) | `merchant` bank; `merchantSub` the bank's company; `merchantCompany` holding company's | `acquiring` | service desk with `merchant` (renew, reconcile, transfer); an upgrade by launch terms |
| Sponsor programs (35, 36) | `baas_sponsor` Sponsor bank; `prepaid_payroll` Prepaid and payroll cards; `hsa_custodian` Health savings custody; all bank | `program` | service desk with `program` (bid, decline, renew, verify, transfer, terminate and others), `digital` |
| Correspondent (23) | `correspondent_banking` Services to other banks, bank | `correspondent` | service desk with `interbank` |
| Mortgage banking (10, 12) | `mortgage` bank; `mortgageOffice` holding company's | `mortgage`, `mortgageQuote` | `mortgage` policy, purchase |
| Servicing (11) | `servicing` bank; `servicingOffice` holding company's | `servicing`, `servicingQuote` | `servicing` policy, contract, transfer |
| SBA desk (15) | `sba` Guaranteed lending desk, bank | `sba`, `sbaQuote` | `sba` policy, transfer; approvals on Lending > Programs |
| Secured credit desks (19, 17, 13) | `fund_finance` Fund finance; `abl` Asset-based lending; `warehouse_lending` Mortgage warehouse; all bank | `ndfi`, `abl`, `warehouse` | service desk with `ndfi`, `abl`, `warehouse` (notices, successor) |
| Equipment leasing (18) | `equipment` bank; `leasing` the bank's company; `leasingCompany` holding company's | `equipment` | `lease` policy, successor |
| Securitization (34) | `securitization` bank; `securitizationOffice` the bank's company | `securitization` | `securitization` issue, policy, successor, renew |
| Trust (24) | `trust` Trust department, bank; add-ons `estate` Estate settlement, `custody` Custody, `institutional` Institutional custody, `retirement` Retirement plans, `collective` Collective funds | `trust`; top level `trust` | service desk; `trustTransfer` |
| Wealth (25, 26, 28) | `networking` Investment program with an outside broker, bank; `privateBanking` bank; `ria` Registered adviser, holding company's; `advisory` Adviser under a national bank, financial subsidiary | `wealth` | service desk with `brokerage`, `linkedDeposits`; `wealthTransfer` |
| Broker-dealer (27) | `brokerDealer` holding company's | `wealth.dealer`, `wealth.brokerage` | service desk with `brokerage`, `delivery`, `receipt` |
| Insurance agency (29, 30) | `protection` Credit insurance, bank; `localAgency` Small-place agency, bank; `limitedAgency` holding company's; `agency` Full agency, financial holding company's | `agency` | service desk; `agencyTransfer`; `business` relicense |
| Customer swaps (21) | `customerSwaps` bank; `swapOffice` the bank's company | `swaps` | `swaps` policy, tickets, renew, replace, close |
| Syndications and purchases (20) | `syndications` bank | `syndications`; top level `syndications` | `syndications` policy, renew, rule; `participationOrders` for each purchase |
| Municipal dealer (33) | `muniDealer` bank; `muniDealerCompany` holding company's | `underwriting` | `underwriting` policy, takes, clear, renew |
| Investment bank (32) | `investmentBank` financial holding company's | `banking` | `underwriting`, as above |
| Insurer (31) | `insurer` financial holding company's | `insurer`; `engine.insurerCover` | `insurer` policy, appointment, cover |
| Community development (37) | `communityDesk` bank; `cdc` the bank's company; `cdcCompany` holding company's | `community` | `community` policy, takes, renew |
| Title and settlement (38) | `settlement` holding company's; `title` financial holding company's | `titleCompany` | `titleCompany` policy, license |
| Processing (40) | `processing` holding company's | `dataServices` | `dataServices` policy, signs, step, stop |

Not lines: catalog 1, 2, 7, 8, 9, 14, 16 and 22 are the bank's existing books (`productAttribution` in `sim/businesses/selectors.ts`). Catalog 12 is inside `mortgage`, 28 inside wealth terms. 39, 41 and the rest of 42 are left out by 9.P1b.

## 2. What exists today
**On screen.** No Businesses section: `web/src/sections.ts` and `router.tsx` have 18 sections and not this one. What a player can see of a business now:
- Lending > Products and Deposits > Products and rates say a product "opens with the ... business" (`screens/LoanProducts.tsx`, `DepositRates.tsx`) and lead nowhere.
- Every business event is an alert of kind `organization` (`log` in `sim/businesses/lifecycle.ts`), shown word for word (`labels.ts`, case `organization`): "treasury #1 ... cents". It is a change of area Corporate too.
- The change list shows a business change by its raw control id (`changeLine` falls back to `change.control`), its text as it is kept.
- Corporate > Structure draws the bank and one parent; the group's other companies are not on it (`screens/corporate/Workspace.tsx`; `entityName` in `display.tsx` knows two names).
- Bank > Capital lists the lines' risk-weighted items under raw ids. Economy > Disasters has odds and one sentence.

**Web app and engine.** `web/src/engine/api.ts` and `host.ts` pass none of these methods of `createEngine` (`sim/game/loop.ts`), and the forecast worker none:
- Read models: `businesses`, `profitability`, `entityStatements` (a company's own statements), `shocks`, `industryBusinesses` (`industryCosts` is passed and takes the businesses in), `loanMarket`, `insurerCover`.
- Previews: `previewAllocation` and the 20 of business orders (`previewBusiness`, `previewEntities`, `previewService`, `previewInsurer` and the rest).
- So **seven read models are read by no screen**, and what the worker does have is `previewImpact(patch)`: it takes any patch, and answers a refused one with null and no reason.
- **Orders no screen gives:** `business`, `entityOrders`, `service`, `treasury`, `mortgage`, `servicing`, `sba`, `lease`, `securitization`, `swaps`, `syndications`, `underwriting`, `insurer`, `community`, `titleCompany`, `dataServices`, `allocation`, the four transfers, and `loanActions` with `title`: 22 in all.
- **What works already:** `submitDecisions` takes any `DecisionPatch`, so the host needs no change to send one.

## 3. Unit by unit
Sizes: S is under half a sitting, M about one, L more than one. Tests: "browser" is `web/e2e`, "unit" is Vitest.

### A. Shared navigation, guidance, drafts and preview contracts — L, in two parts
- **A1** (M). Host and API: `businesses`, `profitability`, `entityStatements`, `shocks`, `industryBusinesses`, `loanMarket`, `insurerCover`. Section Businesses after Treasury (19 §2), its tabs, links to and from other screens. Plain names of the 60 lines. The frame of a business page.
- **A2** (L). Guidance read from config; money and dates in logs; refusals in words; preview with the reason of a refusal and the lines' own effects; browser fixtures with businesses at work.
- **Engine gaps.** (1) A line has no name for the player: `authority.json` lacks one. (2) `bars` mixes sentences with codes (`pca`, `formal`, `consent`) and ids ("Requires active treasury"): `powers` in `sim/businesses/powers.ts`.
- (3) Money stands as raw cents inside saved sentences, in some without the word "cents" ("fee 1234, kept 1234", `capital-markets.ts`). (4) Only `entityOrders` can give a refusal's `reason` (`refusedFor` in `loop.ts`); the 17 files that check the orders answer `notAllowed` alone.
- (5) `ImpactView` (`sim/game/views.ts`) has nothing by line, though `Forecast.businesses` has it. (6) Guidance is written in `selectors.ts` and `community-view.ts`, not in `ui/guidance.json` (127 topics, none of a business), against 19 §6.
- **Closes:** the ground of 13, 44, 57 and 79 (guidance from config, money) and 46 (the insurer's study kept until rates change). The families prove them in E.
- **Tests:** unit: a changed figure changes the text; every line has a name; every topic exists; the view timed. Browser: a refusal shows its reason. **Needs:** nothing.

### B. Catalog and Active businesses — L, in three parts
- **B1** (M). Catalog: every line, open or closed with its reasons, who may own it, what it asks (approvals, months, license), advice on size, break-even by route, the routes it does not have and why. Uses `profiles[]`.
- **B2** (L). Launch in steps: route, terms, what the board and the regulators must say, cost and dates, review, sign. Terms special to a family are a slot filled in E. Uses `business` launch, `previewBusiness`.
- **B3** (L). Active businesses: table (stage, next date, what it lacks, result, trend, who decides) with bulk edit of price, growth and posture; a page for each with renew, restart, cancel, close, convert, ask a price; the first payment. Uses `cases[]`, `service`, `entityOrders` commit.
- **Engine gaps.** (1) **No read model proposes terms.** `terms` in `config/src/authority.ts` asks for outside companies by name, costs in cents, shares, portable clients and expiry months; `templateQuote` uses reference figures for the curve alone. So a form starts empty (question 2).
- (2) `leadMonths` gives the build and not the reviews of a route before it is signed (`schedule` in `powers.ts` knows them). (3) Which of renew, restart, cancel, close is open now is not in the view (`available` in `lifecycle.ts`). (4) A signed order cannot be taken back (question 1).
- **Tests:** browser: launch to opening of one line, a refusal, a cancel, an expiry with renewal, a restart, a close. Unit: launch terms built by the form pass `businessCommandSchema`. **Needs:** A.

### C. Add-ons and Partnerships — M, in two parts
- **C1** (M). Add-ons: the trees of 12 §5 with what each needs, cost, months and effect. The 14 registered add-ons, and the elections that are terms of another line: brokerage services, payment modules, card tiers, merchant steps.
- **C2** (M). Partnerships: who, share, until when, what it earned, renewal, what follows if it leaves; offers waiting for an answer; the companies the bank relies on.
- **Read models:** `profiles[].addonOf`, `cases[].wealth.brokerage.schedule`, `profitability().partners`, `shocks().suppliers`, `programs()` for lending partners. **Orders:** `business`, `service` with `program`, the renewals.
- **Engine gaps.** (1) The tree is in no read model beyond `addonOf`: upgrades of merchant, cards and brokerage are only rules in code. (2) One list of agreements with expiry and notice is missing: expiry is kept differently by family. (3) `shocks().suppliers` does not say which lines will ask for a restart (item 100, 9.33.37).
- **Tests:** browser: an add-on blocked by its parent, a partner's renewal, a provider that withdraws. Unit: one agreement row for each family. **Needs:** A, B.

### D. Performance and Business health — M, in two parts
- **D1** (M). Performance: by line, company, segment, product, channel, partner; month, quarter, year to date, year; revenue, funds transfer, direct, allocated, provision, capital, pretax, net, ROE, RAROC against cost of equity.
- **D2** (M). Health: lines sorted by contribution and by trend, volume and price effects, distance to break-even; choice of how overhead is shared, both results beside each other.
- **Read models:** `profitability` (rows sorted by `sort`, `byRevenue`, `byRwa`, `unavailable`, `peer`). **Orders:** `allocation`.
- **Closes 96:** a processor's charge to the bank stands inside its revenue and price; show it apart, beside `dataServices[].service`.
- **Engine gaps.** (1) Break-even and distance are in the family views, in as many shapes as families; one row shape is needed for D2. (2) `profitability` throws where a month does not tie: the screen needs that state. (3) Peers are whole banks only (`peer.basis`); say so.
- **Tests:** browser: rows add up to the statements in all scopes, both sharing methods, the table beside each chart, export. Unit: the common break-even row. **Needs:** A, B.

### E. Onboarding, affected product and control screens, by family — L, in 13 parts
Each part fills B2's slot (launch terms), builds the family's panels and orders on the business page, its KPIs, its guidance topics, its closing and transfer, and its browser test. Each needs A, B and C1.

| Part | Lines | Own surfaces | Closes | Size |
|---|---|---|---|---|
| E1 | treasury and its 9 add-ons (10) | tariff table with set-all, sweeps, safe boxes, transfer | — | L: many settings |
| E2 | agentCards, ownCards, merchant, merchantSub, merchantCompany (5) | card tiers, credit rules, conversion; processor, held funds, claims | — | L: two books |
| E3 | baas_sponsor, prepaid_payroll, hsa_custodian, correspondent_banking (4) | offers and bids, proof of balances; client banks, notices | — | L: most kinds of order |
| E4 | mortgage, mortgageOffice, servicing, servicingOffice, sba (5) | channels, delivery, hedge, monthly purchase; rights, advances; guaranteed sales | — | L |
| E5 | fund_finance, abl, warehouse_lending (3) | files and their collateral, calls, audits, takeouts | — | M: one shape thrice |
| E6 | equipment, leasing, leasingCompany, securitization, securitizationOffice (5) | residuals, vendor; pool choice by tier and vintage, waterfall | — | L |
| E7 | trust and 5 add-ons, networking, privateBanking, ria, advisory (10) | assets by client, fees, officer, funds | — | L |
| E8 | brokerDealer, protection, localAgency, limitedAgency, agency (5) | net capital, sweeps, delivery of accounts; carriers, licenses by date | — | L |
| E9 | customerSwaps, swapOffice, syndications (3), and the loan market | tickets, dealer, collateral; led credits, purchase rule, proposals, sale of bought titles on Lending > Participations | 13 (purchases), 25 | L |
| E10 | muniDealer, muniDealerCompany, investmentBank (3) | mandates, inventory, net capital | 13 (capital markets) | M |
| E11 | insurer, settlement, title (3) | statutory capital, claims, cover, bonds; files, licenses by state | 44, 79 | L |
| E12 | communityDesk, cdc, cdcCompany, processing (4) | funds and their paper, the 15% limit; contracts, capacity, outages | 57 (the line), 91, 96 | L |
| E13 | no line | Lending > Products and Deposits link to the line; the credit table's community row; Risk > CRA's level set beside what is held; first-time explanations | 56, 57 (CRA) | M |

- **Asked by the items.** 13: the rule, proposals, orders, room and cash to hand; "suspended" as itself; why a bank below well capitalized cannot lead, even by hand; how a forecast holds a led credit that is behind (item 23). 25: a title sold, and why an order was not filled.
- 44: guidance from config, money, one instruction a month, words that fit a company closing. 79: the signed order that stands in the way is named. 91: each forecast row's own month; a contract dropped by a closing is told. 56: the table adds up to its total.
- **Engine gaps.** (1) `creditQualityView` (`sim/game/credit-views.ts`) puts community loans in `loans` and `byKind`, not in `products`. (2) `titleCompany` is refused as a control, with no order named. (3) `projectedBusinesses` keeps the last close of a closed company for all lines but processing (item 91).
- (4) Some orders carry the player's word for an outside fact: `notices`, `excluded`, `defaults` (`config/src/ndfi.ts`), `notice.status` (`correspondent.ts`), `verify` (`baas.ts`), `receipt` (question 3).
- **Tests of each part:** one browser journey (launch terms, one order, one refusal, the change in the list, closing), a walk by keyboard with guidance (`walkSection`), and a look at both themes. Unit: the form's patch passes the family's schema at its bounds.

### F. Corporate, Risk and Plan — L, in three parts
- **F1** (L). Corporate > Structure: all companies, their owner, cash, capital, result; money in, first payment, advance, home; board's most in one order. Closes 119 (`distributionBar`, `waiting`, `support`; an order's reason).
- **F2** (L). Risk: names of every risk-weighted item on Bank > Capital; concentrations and limits with the lines in; reviews and licenses beside applications; Economy > Disasters: counties struck, aid, rebuilding, offices shut, who is down. Closes 100, 57 (Capital).
- **F3** (M). Plan > Forecast: the lines' months ahead and what is conditional; Industry > Businesses: the other banks'. Closes 119 (rivals), 91 (forecast rows).
- **Read models:** `cases[].entity`, `organization`, `capital`, `shocks`, `industryBusinesses`, `Forecast.businesses`. **Orders:** `entityOrders`.
- **Engine gaps.** (1) `organizationView` knows bank and parent; the companies are in `cases[].entity` alone. (2) `forecastView` leaves out `businesses`. (3) `industryBusinessesView` counts banks starting and closing, and not whose clients they win (item 119).
- (4) `offices` in `shocks().shut` are numbers, to be joined with `network()`. (5) A promised payment that found too little room is in the community line's log alone (`missed`).
- **Tests:** browser: a company funded, refused with its reason, wound down and its money home; a struck county (a save made by the engine, since a storm placed by hand cannot be loaded). Unit: no risk item without a name. **Needs:** A, B3, E11 and E12 for their rows.

### G. Reports, exports, Home and Delegation — L, in two parts
- **G1** (M). Reports: each company's own statements; the returns grid with the amortization of funds; line results and the lines' schedules; CSV of each. Closes 57 (returns).
- **G2** (L). Home: businesses' result, next dates, what waits for the player; alerts and change list in words with money; Delegation: each business under Staffing with its mode, its page and set-all; the digest. Closes the lists of 13, 44, 57, 79, 91.
- **Read models:** `entityStatements`, `profitability`, `statements().returns[].credits.amortized` (present, not shown by `screens/corporate/Reports.tsx`), `businesses().digest`.
- **Engine gaps.** (1) An event has a month, an id and a sentence, no kind or figures. (2) `loop.ts` (`unsettled`) and `lifecycle.ts` read those sentences back, so rewording them can change behaviour. (3) Each piece of news is an amber alert; Home has no way to tell routine from urgent but the red flag.
- Quarterly and annual documents, walks and forecast against actual stay in Phase 11 (9.P1; [23](23_roadmap.md)).
- **Tests:** browser: returns add up to income tax; no raw id and no "cents" in Home, change list or digest with every family at work; export. Unit: `changeLine` for every business control. **Needs:** all of E for the words.

### H. Journeys across screens, interrupted writes, recovery, accessibility, visual inspection — L, in two parts
- H1 (M): launch to first month to closing across sections; every route, refusal, mode, bulk edit, revert, approval and exit at least once; a worker that stops while an order is signed; a stale answer; export, reload and going on alike.
- H2 (L): every new screen in both themes; dense ones in three densities; 1280 and 1440 wide; 200% text, reduced motion, focus return, chart tables, announcements; the list for the owner's reference screenshots. **Needs:** everything before it.

**Order:** A1, A2, B1, B2, B3, C1, C2, D1, D2, E1 to E13, F1, F2, F3, G1, G2, H1, H2: 29 parts. E1 to E12 do not need one another. E5 or E10 first would test the frame on a small family.

## 4. Shared pieces to build once in A
| Piece | Reuse | New |
|---|---|---|
| Guidance | `config/data/ui/guidance.json`, `config/src/guidance.ts`, `DecisionPage` | placeholders filled from config (percent, money, months), one function; a list of facts from the view for what depends on the game |
| Money and dates in lists | `formatMoney`, `cash` and `useDate` in `corporate/display.tsx`, `changeLine` | one describer of business changes and events. It formats on screen; the saved sentences stay (see 7) |
| Reason of a refusal | `refusalText` in `labels.ts`, `ValidationIssue.reason` | show `reason` first; a reason from every `submit...` of a family |
| Draft, preview, applying | `use-decision.ts`, `use-impact.ts`, `DecisionPage` with `preview` | dated orders stamped with the month when signed; the lines' own effect and the reason of a refused draft from the worker |
| Signing what is reserved | `corporate/Ticket.tsx` with `ForecastApi.review` | the same review for a launch, a closing and company money: terms, board, projection, sign |
| Lists with sentences | `components/noted.ts`, `decision-table.module.css`, `TableScroll` | nothing |
| Tables | `DataTable`, `SetAll`, `NumberField`, `ModeControl`, `PolicyPanel` | selection of several rows for bulk edit: `DataTable` selects one row (`selectedId`) |
| A business page's frame | `Panel`, `Figures`, `Sparkline`, `ChartFrame` | head (name, owner, stage, next date), five answers (allowed, funded, staffed, working, room), result, KPIs, orders, agreement, people, closing |

Do not copy from the Corporate screens the joined "A · B" strings or the arrows of their chart: 19 §10 bans both. Screens import types alone from `@denovo/sim` (CLAUDE §8.7).

## 5. Draft checklist of the stage
| No. | Requirement | Source | Proof |
|---|---|---|---|
| A1 | Section Businesses with its tabs stands in the rail in the order of 19 §2 | 19 §§2–3 | browser |
| A2 | Every control of a business has guidance: what, affects, effect, risks and lags | 19 §6, CLAUDE §6 | `walkSection` |
| A3 | A figure changed in config changes the text of the capital markets, insurer, community and title guidance | items 13, 44, 57, 79 | unit, each |
| A4 | A refused order says why in plain words | item 119, 19 §10 | unit by family, browser |
| A5 | The insurer's outlook is worked out again only when rates change | item 46 | unit, timed |
| A6 | A projection shows twelve months, its limits and what is conditional, and can be tried again | 9.P1, 19 §4.4 | browser |
| B1 | Every line of the catalog is listed, open or closed, with its reasons; size is advice and locks nothing | 12 §1, 9.P1 | browser, unit over 60 lines |
| B2 | Each route a line has can be signed, each it lacks says why | 12 §1, 9.P1 | browser by family |
| B3 | Funding, staff, capacity and readiness stand apart; break-even is shown, also below the size advised | 9.P1 | browser |
| B4 | Renew, restart, cancel, close and convert work from the business page | 12 §7, 9.P1 | browser |
| B5 | One change can be made to several businesses at once | 26 §8, row 35 | browser |
| C1 | An add-on shows its tree, needs, cost, months; a partnership shows its share, expiry, result and what follows a withdrawal | 12 §§1, 5, 9.P1 | browser |
| D1 | Each line shows what 12 §6 lists; rows add up to the statements; health sorts by contribution and by trend | 12 §6, 20 §5, row 35 | browser, unit |
| D2 | A processor's charge to the bank stands apart from what clients pay | item 96 | browser |
| E1 | Each of the family parts: launch terms, orders, KPIs, closing | row 35, 12 §4 | one journey each |
| E2 | The purchase guidance, money, suspension, and why a bank below well capitalized cannot lead | item 13 | browser |
| E3 | A title the bank bought can be sold, and an unfilled order says why | item 25 | browser |
| E4 | The insurer's screens: closing words, one instruction a month, money | item 44 | browser |
| E5 | The signed order in the way of new title terms is named | item 79 | browser |
| E6 | A contract dropped by a closing is told; a forecast's rows are read by month | item 91 | browser, unit |
| E7 | The credit table adds up to its total with community loans in; the act's screen shows the level set beside what is held | items 56, 57 | browser |
| F1 | Money that cannot come home says why, what waits, and what a stopped company needs | item 119 | browser |
| F2 | Struck counties, aid and rebuilding to come, offices shut, who is down, which lines will ask for a restart | item 100 | browser |
| F3 | Every risk-weighted item has a name | item 57 | unit |
| F4 | The other banks' businesses, how many start and close, whose clients they win | item 119 | browser |
| G1 | The returns grid adds up to income tax | item 57 | browser |
| G2 | No list shows raw cents or an id | items 13, 44, 57, 79, 91 | unit, browser |
| G3 | Each business can be Manual, Policy or Delegated, with cause and effect in the digest | 26 §§1–2, 5, CLAUDE §6 | browser |
| H1 | Every route, refusal, mode, bulk edit, revert, approval and exit is exercised | row 35 | browser |
| H2 | A write cut short, a stale reply, retry, export and reload | 9.P1 | browser |
| H3 | Both themes, contrast, keyboard, focus return, chart tables, announcements, reduced motion, 200% text | 9.P1, 19 §8 | browser, looked at |
| H4 | Changed screens are listed for the owner's reference images | CLAUDE §9.4 | STATUS |
| H5 | The standard game's results do not move, and nothing is added to a month or a forecast (the speed of a large group, item 120, is Stage 36's) | CLAUDE §§8.3, 8.6 | the two pins; the chain |

## 6. Questions for the owner
1. **Taking back a signed order.** 26 §8 promises a revert until Continue, but the engine keeps a signed business order, and many lines refuse a second (company money, the insurer, the service desks). *Recommended:* let the player withdraw this month's order before Continue. Why: row 35 asks for revert, and a slip now costs a month.
2. **Starting terms for a launch.** The engine asks the player to name the outside company and its price. *Recommended:* the screen proposes invented companies and reference terms from config, which the player may change inside the bounds. Why: an empty form cannot be answered.
3. **Outside events the player must report.** Some orders state that a borrower defaulted or a client bank gave notice. *Recommended:* the screens offer only what the last close shows, filled in, and leave the rest to tests. Why: a player cannot know them, and typing one makes it happen.
4. **How far ahead a launch is shown.** Twelve months end soon after a new business opens (six months, and reviews). *Recommended:* twelve months as 19 §6 asks, and five years on demand, as the branch planner does. Why: otherwise every launch looks like a loss.
5. **Who decides a single business.** 26 §1 allows a mode for each business; today the staffing area resets them all. *Recommended:* show each business under Staffing on Delegation with its own mode, and add no area. Why: the orders carry a mode already, and a new area moves every style.
6. **How much the browser must play.** Read to the letter, row 35 asks for every line by every route and mode. *Recommended:* each kind of thing once, and one whole journey for each family part; the engine's own tests keep the rest. Why: the full product is hundreds of journeys.
7. **One commit or several.** The stage has some 29 parts. *Recommended:* three commits with their checks: A to D, E, F to H. Why: Stage 34 went so on your word, and a fault is found nearer to its cause.

Proposed defaults: money is put in words on the screen and the saved sentences are left alone; Business health is a sixth tab, since 19 §3 names five and row 35 names it too.

## 7. Risks
| Risk | Rests on |
|---|---|
| Rewording a saved event moves the hash of games with businesses, and may break the code that reads the sentence back | `unsettled` in `sim/game/loop.ts`, `lifecycle.ts`; CLAUDE §8.6. Which recorded results hold such games was not checked |
| Any new field kept in the state raises `SAVE_VERSION`; a change to `authority.json`, such as names, makes older saves unreadable. Keep names and guidance in a file of the screens' | CLAUDE §8.6; `saveIdentity` in `sim/save/identity.ts` digests all of `bankConfig`, `authority` with it and `ui/guidance.json` not |
| `businesses` is slow to read: 115 ms with one insurer (STATUS 46, not measured again). It clones the whole view and studies every profile, and each screen asks again at every change. Signing a company's money plays a month ahead (not timed) | `businessView`, `use-view.ts`; `unsettled` |
| Fixture data: without county markets the wealth, insurance, treasury and merchant desks have nobody to win. Use `markets: true` (three counties) | `web/e2e/support.ts`, `web/test/fixture-data.ts` |
| Saves with a business at work must be made on the browser's own data. The engine's benches (`packages/sim/bin/every-line.ts`, `company-lines.ts`) build their own engines | `fixtureAssets` in `e2e/support.ts` against `test/macro-fixture.ts` |
| Browser time: a line opens after six to twelve months, and a month waits for its save. Make saves with the engine, as `corporate-fixture.ts` does | `playMonth`; two browser shards on GitHub |
| 29 parts share `labels.ts` (1,237 lines), `guidance.json`, `sections.ts` and `api.ts`: work in parallel will collide | build in order, or one owner for these four |
| Bundle size: terms checked with the config's schemas pull config in, and a value import of the engine would add it whole | CLAUDE §8.7; `vite.config.ts` warns at 1,200 kB; 01 §8: 15 MB first load |
| Screenshots are compared on the owner's machine alone. New rail and lists touch nearly every image: 106 are committed | CLAUDE §9.4, `playwright.config.ts` |
| A forecast in the worker has no other banks, draws nothing and holds rivals still: a launch looks steadier than the game | `createForecastHost`, 9.34.87 |
| Long sentences in narrow columns and guidance of a page's length | `noted.ts`, 19 §1.4 (75 characters a line) |

**Not checked:** how the screens look; the speed of `profitability`; whether each family accepts a mode of its own that differs from Staffing's in every case; whether the browser's market data has money in every fee pool; contrast of any new color.
