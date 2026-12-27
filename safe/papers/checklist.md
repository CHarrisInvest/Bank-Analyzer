# Stage 35, dedicated screens: the frozen checklist
Frozen 26 December 2026, before any code, on `phase-9` a6495dfd (tree 5859d6cf). Sources: 9.P1 (row 35, "At 35 show ...", the common contract), 12, 19, 20, 21, 26, STATUS items 13, 23, 25, 44, 46, 56, 57, 79, 91, 96, 100, 119, and `docs/spec/STAGE_35_INVENTORY.md`, whose parts A1 to H2 are the units. Checked against the code: 60 lines (46 and 14 add-ons), owners 39/5/1/11/4, none of the seven read models reaches a screen.

## Every unit
| No. | Requirement | Proof |
|---|---|---|
| 0.1 | Every control has guidance: what it is, what it affects, projected effect over 12 months, peer or why none, risks and lags (19 §6, 9.P1) | `walkSection`, keyboard alone |
| 0.2 | Every figure in a guidance text that config holds is read from config | unit test: a changed figure changes the text |
| 0.3 | Money in words and dollars, dates as "July 2026", no id, no code name, no "cents", none of the marks 19 §10 bans | unit, browser |
| 0.4 | A refused order says why, in plain words, beside the control and at signing | browser |
| 0.5 | Pending and applied stand apart; a draft is discarded, applied, and undone until Continue | browser |
| 0.6 | Reserved acts (launch, exit, add-on, partner, application, money, contracts) are the player's in every mode | browser |
| 0.7 | Both themes, keyboard, focus return, table beside a chart, no meaning by color alone, 200% text, 1280 and 1440 wide | looked at; browser |
| 0.8 | No result of a game moves: no month, forecast, pin, saved field or `SAVE_VERSION` changes. If one must, stop and say so | `save.test.ts`, `economy-game.test.ts` untouched |
| 0.9 | `apps/web` imports only types from `@denovo/sim`; judgment figures live in config | lint, review |

## By unit
| No. | Unit | Requirement | Proof |
|---|---|---|---|
| A1.1 | A1 | Section Businesses after Treasury with Catalog, Active businesses, Add-ons, Partnerships, Performance, Business health; no empty or placeholder tab reachable in a build | browser |
| A1.2 | A1 | The seven read models reach the app; plain names for all 60 lines, not in a file `saveIdentity` digests | unit |
| A1.3 | A1 | The frame of a business page: name, owner, stage, next date; allowed, funded, staffed, working, room; result | browser |
| A2.1 | A2 | Guidance filled from config by one function; one describer of money, dates and events; saved sentences are not reworded | unit |
| A2.2 | A2 | A refusal's reason reaches the screen; a refused draft shows its reason beside the projection | browser |
| A2.3 | A2 | The projection shows twelve months, five years on demand, its limits and what is conditional, the line's own effect, and can be tried again | browser |
| A2.4 | A2 | Item 46: the insurer's study is kept until rates change; the view timed before and after | unit, timed |
| A2.5 | A2 | Browser saves with businesses at work, made once by the engine on the browser's own data | used by later units |
| B1.1 | B1 | All 60 lines, open or closed with reasons; owner, approvals, months, license, scale advice (locks nothing), routes it has, and why it lacks the others | browser, unit over 60 |
| B1.2 | B1 | Break-even by route, below the advised size too, or that none is attainable | browser |
| B2.1 | B2 | Launch in steps: route, terms, board and regulators, cost and dates, review, sign; proposed terms (answer 2) that the player may change inside bounds | browser; unit: proposed terms of every line and route pass the schema |
| B2.2 | B2 | This month's signed order can be withdrawn before Continue (answer 1), and the game is then as if never signed | unit: same hash; browser |
| B3.1 | B3 | Table of active businesses; bulk edit of price, growth, posture; page with renew, restart, cancel, close, convert, ask a price, first payment, each only where open and said why not | browser |
| C1.1 | C1 | The trees of 12 §5: needs, cost, months, effect; the 14 add-ons and the elections inside other lines | browser |
| C2.1 | C2 | Each partnership: who, share, until when, earned, renewal, what follows a withdrawal; offers waiting; suppliers | browser, one row per family |
| D1.1 | D1 | Performance: what 12 §6 lists by line, company, segment, product, channel, partner; month, quarter, year to date, year; ties to the statements; the state where a month does not tie | browser, unit |
| D1.2 | D1 | Item 96: the processor's charge to the bank apart from what clients pay | browser |
| D2.1 | D2 | Health sorted by contribution and by trend, volume and price effects, distance to break-even in one row shape; both ways of sharing overhead beside each other | browser, unit |
| E.1 | E1 to E12 | Each family of the inventory's table (every one of its lines): launch terms, every order it accepts, KPIs, guidance, closing or transfer; one whole journey (answer 6) | one journey each; unit: the form's patch passes the schema at its bounds |
| E.2 | E3, E5 | Outside events: only what the last close shows, filled in (answer 3) | browser |
| E9.1 | E9 | Item 13: rule, proposals, orders, room and cash; "suspended" as itself; why a bank below well capitalized cannot lead, even by hand; item 23: how a forecast holds a led credit that is behind | browser |
| E9.2 | E9 | Item 25: sell a bought title; why an order was not filled | browser |
| E10.1 | E10 | Item 13: capital markets guidance from config | unit |
| E11.1 | E11 | Item 44: insurer guidance from config, one instruction a month, money, words of a company closing; item 79: title guidance from config, the signed order in the way named | unit, browser |
| E12.1 | E12 | Items 57 (the line) and 91: guidance from config; a contract dropped by a closing told | unit, browser |
| E13.1 | E13 | Item 56: the credit table adds up to its total; item 57: CRA level set beside what is held; Products link to the line; first-time explanations | browser |
| F1.1 | F1 | Corporate > Structure: every company, owner, cash, capital, result; money in, first payment, advance, home; item 119: `distributionBar`, `waiting`, `support`, and item 121's two rules said | browser |
| F2.1 | F2 | Item 57: a name for every risk-weighted item; concentrations and limits; reviews and licenses beside applications | unit, browser |
| F2.2 | F2 | Item 100: struck counties, aid and rebuilding to come, offices shut and until when, suppliers relied on and down, lines that will ask for a restart; what is shown while a company is down | browser |
| F3.1 | F3 | Plan > Forecast: the lines ahead by each row's own month (item 91), what is conditional; Industry > Businesses (item 119) | browser, unit |
| G1.1 | G1 | Item 57: returns grid adds up to income tax; each company's statements; line results; CSV of each | browser |
| G2.1 | G2 | Home, alerts, change list, digest in words with money for every business control; Delegation: each business under Staffing with its own mode (answer 5), page and set-all | unit over every control, browser |
| H1.1 | H1 | Each kind of route, refusal, mode, bulk edit, revert, approval and exit at least once; a write cut short, a stale reply, retry, export, reload and going on alike | browser |
| H2.1 | H2 | Every new screen in both themes; dense ones in three densities; 1280 and 1440; 200% text; reduced motion; focus return; announcements; changed reference images listed in STATUS | browser, looked at |

## At each of the three commits (answer 7: A to D; E; F to H)
One full review by two fresh reviewers, at most two correction rounds; the whole chain once on GitHub; W13 and the timed ten-year game here if the engine changed; records; `phase-9` pushed; six checks passed with exact counts. The commits after the first are titled "Phase 9, Stage 35 correction: ...". Then stop.

## The owner's answers (26 December 2026: "Handle the seven questions of the inventory as recommended")
1. A signed order can be withdrawn before Continue. 2. The screen proposes invented companies and reference terms from config. 3. Outside events: only what the last close shows. 4. Twelve months, and five years on demand. 5. Each business under Staffing on Delegation with its own mode; no new area. 6. Each kind of thing once in the browser, one whole journey for each family part; the engine's tests keep the rest. 7. Three commits. The inventory's two proposed defaults are taken too: saved sentences left alone; Business health a sixth tab.
