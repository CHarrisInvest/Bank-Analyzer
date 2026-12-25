# Phase 9 Stage 33 — Shared shocks — checklist, FROZEN 25 December 2026, 16:40 UTC

Lands on Stage 32's commit. Coordinator fills in SHA, inventory, versions, pins. No game was run. Read beforehand, and to be said in the record (as 9.29.49 did): the shipped odds, an input (`s33/odds.py`). 299 county strikes a year over the nation, 7 of them destroying 5% or more. In San Benito, CA, which `run.ts` 670–683 would pick as the default home by my reading (deposits nearest $2.0B), 0.32 a year, 0.010 of them that large.

## For the owner
- **Q1. Should storms and failing suppliers be part of every game, the standard test game included?** Today no storm ever strikes; only an insurer's customers meet any. *Recommend yes, for every bank in a struck county, the player's and the others.*
  04 §5 describes them for the whole economy and row 33 asks for them "across exposed counties". Consequence: the standard ten-year game, whose result is pinned to the last digit to catch mistakes, comes out different for a real reason, for the first time since
  Stage 27. Its two pins are then set again once, with a before and after table, and this is the approval that needs. A fixed check, such as "the standard bank earns a profit by its 36th month", might fail through bad luck alone.
  Then we stop and show you; we do not soften the storms after seeing the result. *Other courses:* storms only for a bank with one of the new businesses (safe but odd), or an on/off choice at a new game (no spec has one).
- **Q2. May this stage be built in three parts instead of the four you approved, and the first two begin before Stages 31 and 32 are committed?** *Recommend yes.* Part 1, the storm and its counties. Part 2, what it does to the bank's own loans and offices.
  Part 3, suppliers, partners and the joint test; only this part needs 31 and 32. Parts 1 and 2 have no business line in them, and nothing is committed out of order. Part 2 decides how losses are reckoned, so it has the one early review.

No new hard gate is proposed.

## Ambiguous or missing, with the course recommended (defaults to log)
- M1. "Extend incidents": a storm is no kind of `INCIDENT_KINDS` (`config/src/incidents.ts` 15): its odds are the county's. Nor is a supplier's failure: a new kind lengthens `counts` in every save. Both have a record of their own, absent until something happens. Their losses go
  through the incidents' account, 8395, the month's operational loss.
- M2. One place for the insured share: `insurer.json` `catastrophe.insured` 0.6 (9.29.57). Owners bear 40%. Buildings of a county: `values` 140 × the property part of `poolInsurance`, as the insurer has it. No second value.
- M3. The bank's loans are held by product, not by county. Share of a product in a county = `guest.loans` (as `game/credit.ts` 139–145 weighs drivers). Named loans and properties held one by one have a county of their own (`material.ts` 45, `workouts.ts` 36) and are struck only there.
- M4. Three separate causes, each once: destroyed buildings lower the collateral; owners who were hit miss payments; lost jobs raise the odds of default through the county's unemployment (`credit/conditions.ts` 121). No fourth add-on to the odds.
- M5. "Forbearance common" (04 §5): struck loans enter the inherited stages, most as "missed a payment, catches up" (`delinquency.ts` 8–12); those 60 days late are offered the program the bank already chose. No new decision.
- M6. House prices "may rise": left out, logged. It would hide the damage in the same index.
- M7. Deposit aid is new money in the county, to every holder, never to the bank directly. It leaves in full later.
- M8. Other banks: deposits and rebuilding loans through the common clearing; late loans by the same shares for what they lend in the county. Their collateral has no county, so it takes no damage; nor have they offices' costs. 34 reads it.
- M9. Community holdings (item 54): left out by decision. A holding is in no county (9.30.34), and its odds of failure already stand for every cause; a storm on top would count one twice. Test: same to the cent.
- M10. Agency: a struck county's customers claim, so its contingent bonus for that month is not earned there. Premium levels stay (item 47, Phase 12).
- M11. Suppliers: the bank's three platforms, and the outside company each line names in its signed terms. One name is one company wherever it is signed: it fails once, for all. A successor takes the contract over on the same terms; nothing is signed for the player.
- M12. Merchant, sponsor-bank programs and the reinsurer already draw such a failure (`merchant.ts` 178, `baas.ts` 104, `insurer-cover.ts` 96). They keep their draw, and the new one leaves them out.
- M13. Small storms (item 47) stay undrawn for every owner, as for the insurer.
- M14. The Disasters screen says "No disaster strikes yet" (`Disasters.tsx` 162), false after this stage. Correct that sentence alone; the tracker is 35's.
**Silent figures** (W8 judgment, reason in `shocks.json`, frozen before any result; first values): half of insurers' payments pass through local accounts, the rest goes straight to builders and lenders; federal aid 10% of the damage; in over months 1–9, out over 10–36; households and small businesses by their balances;
a quarter of the damage borrowed to rebuild over months 3–36, by loan market; unemployment +0.5 point and income −1% for each 1% destroyed, at most 5 points and 10%; loans on property fall behind at 3× the share destroyed, others at half that, at most 25%, a tenth of them in real trouble;
offices closed a month from 2% destroyed, three at 20%, clean-up $25,000 each; a supplier fails 1% a year (under B §13's 4% outage), stops 1–3 months, costs a quarter's fees, satisfaction as an outage.

## Sources, units, tolerances
24 §7 9.P1 contract, row 33, "Evidence required"; 03 §§1–2; 04 §§4–5; 05 §3; 07 §§7–8, 10; 13 §§4, 7, 9; 18 §4; 26 §§1–2; B §13; 5.9.14, 7.6.5–9, 7.6.13, 7.P7, 9.29.42–45, 57, 9.30.34, W6–W9, W11–W13; STATUS items 41, 47, 54.
Player books whole cents, exact, no plug; county money in dollars; damage a share 0–1; AI |diff| < $1; shares ±1e-9; county deposits = TAM; aid in = aid out to $1 a storm; replay bit-identical; W13 ≥20% slower fails; allowance 1.5× of 1,500 / 3,000 / 150 / 300 ms; save ≤ 40,000,000 bytes.

## A. The event [part 1]
| ID | Requirement [source] | Evidence |
|---|---|---|
| A1 | The nation's events drawn once a month, before the county economy, on `disasters` 0; every reader takes that one list [04 §5; 03 §2; STATUS handoff 29] | A counter: one draw a month with 0, 1 and 2 insurers; each county's yearly rate and mean as shipped, by hazard and season |
| A2 | The insurer takes the list in place of its own draw; its claims, cover, expected cost and first estimate reckoned as before [9.29.57] | Where the invented nation is its state, storms equal to today's; a storm outside its state costs it nothing and moves no other draw |
| A3 | A storm that crosses a state line is one event with one hazard, in the same month [9.29.42] | Two states, one event |
| A4 | County jobs and income dip once and fade by the county's own persistence [04 §§4–5] | One county by hand against the twin with no storm; no other county moves but by the nation's population growth (`step.ts` 140, 153) |

## B. Deposits and rebuilding [part 1]
| ID | Requirement [source] | Evidence |
|---|---|---|
| B1 | Aid in months 1–9, then drawn down to nothing [04 §5; 05 §3.1; row 33] | One storm by hand, 36 months; two overlapping; first and last month; sums to $1 |
| B2 | Deposits by county tie to TAM each month; the player's gain is its cleared share; a bank whose growth is held refuses its part and others take it [CLAUDE §5.5; `clearing.ts` 805–840] | Held and unheld twin; bank with no office there gets nothing |
| B3 | Rebuilding loans by county and market over their months, once; borrowed total as set [04 §5] | By hand; markets not named unmoved |
| B4 | The other banks' balance sheets, shares and late loans tie; a failed bank and its buyer [M8] | Industry invariants with a 100% strike in a one-bank county |

## C. The bank's own part [part 2, early review]
| ID | Requirement [source] | Evidence |
|---|---|---|
| C1 | Collateral of loans on real property falls by damage × 40% × the share of loans there, never under nothing [04 §5; 07 §7.2] | Cohort by hand; vehicles, farm output, unsecured untouched; damage of 1; no loans there |
| C2 | Struck loans fall behind: most catch up with their interest, some go the usual way; a loan late already is not made late again [04 §5; 07 §8] | Balance by stage by hand; interest missed = paid; two storms running |
| C3 | Named loans by their own county and draw, out of the pool's part; a sold or led part tells its holders once [M3] | County hit and not; led, titled, SBA |
| C4 | Foreclosed property, single and pooled: value down, write-down once, no second loss at sale [07 §8.3] | Ledger; both kinds; property carried under its value |
| C5 | Allowance follows from C1–C3 alone; no storm overlay [07 §9] | Rebuilt by hand; roll-forward ties |
| C6 | Offices: closed, repaired at the bank's 40%, clean-up, fewer customers won, one satisfaction shock by the county's part of deposits; owned and leased; main office; an office closing, moving or opening that month [04 §5; 13 §7] | Journal by hand; cash short; book value unchanged |

## D. Suppliers and partners [part 3, after 31 and 32]
| ID | Requirement [source] | Evidence |
|---|---|---|
| D1 | Register of who depends on whom, from signed terms; every line in it or named as having none [row 33; M11] | Table of all lines against the register, by test |
| D2 | One failure stops every line that uses the company, and no other line; one loss, one satisfaction shock, one finding count on `thirdParty` [M1, M11] | Company shared by three lines, by one, by none; core platform |
| D3 | The bank's core or digital platform fails: the processor of Stage 32 that shares it is down, its clients credited once by its own contract and no second outage drawn that month [9.32.11 as drafted] | Both sides; shared and not |
| D4 | Obligations go on: customers' money, billed fees, claims, runoff, tax; every cure named is possible [lesson 23] | Every state of a line × every order, in the month of failure and the next two |

## E. Together [part 3]
| ID | Requirement [source] | Evidence |
|---|---|---|
| E1 | **One event costs each owner its part exactly once.** Rows: insurer, reinsurer, agency, pooled loans, named loans, sold and led parts, foreclosed property, offices, satisfaction, deposits, rebuilding loans, other banks, serviced and securitized loans, leases, funds, community holdings, title, processor. Each takes a stated part or none for a stated reason | One table, one test: a twin game with and without the storm; every ledger difference traced to its row, total to the cent; each row taken out makes it fail |
| E2 | Two storms in one county; storm and supplier in one month; storm beside a fraud, a run, a recession, an insurer's takeover, a consent order | Order of the parts does not matter where stated |
| E3 | Worst case: half of the home county destroyed. The bank fails or lives by its own numbers; no negative cash, collateral, rate or share | Every invariant monthly, 48 months |

## F. Common contract
| ID | Requirement |
|---|---|
| F1 | Versioned `macro/shocks.json`, strict Zod, state, selectors, alerts and log, `pnpm sim:run --shocks-example` (a storm by hand and the joint case), focused unit, property and integration tests; no screens. Entry routes, licenses, break-even and exit do not apply, since no business is opened |
| F2 | **Forecasts and given economies draw nothing**, and say so; no average is put in the bank's own part (as 7.6.9; the insurer keeps 9.29.44). What has struck goes on: aid leaves, loans cure, demand fades. A forecast must not repeat a storm month's county growth for ever (`guest.ts` 353, 365). Worker parity; no mutation |
| F3 | A replay, the severe recession and both backtests: byte for byte |
| F4 | Who decides: no new control. Pricing, lending, workout programs, offices and funding answer through inherited modes on last month's information; each mode played through a storm; cause and effect in the change list; nothing reserved is signed |
| F5 | Save: record proved by drawing its month again from the seed; altered, stale, corrupt refused; interrupted month, reload, identical continuation; bounded over 50 years; versions raised, no migration |
| F6 | Streams: `disasters` 0; new entities named in `parts.ts`, none taken (credit 0–24, events 0–7, 8–12 Stage 32, 13–22, 32–37). A supplier's draw hangs on its name, so a new line moves no other's |
| F7 | Speed: the year's strikes of 3,241 counties worked out once an engine; a month reads the list; a forecast reads only the bank's counties. W13, with the slowest first-year month shown |

## G. Integrity and gates
| ID | Requirement |
|---|---|
| G1 | CLAUDE §5 invariants each tick; no Math.random, Date.now, `**`, Math.pow/exp/log; config not constants; no company named but by label and number |
| G2 | **The default game is expected to change** from its first months: all counties' banks are struck, so industry balances move at once, and the player's by its own county. Shown: with the storms and suppliers turned off by config the ten-year game is the base's to the cent, and its hash with the new record absent. Then the two pins of `verification/pins.ts` once, on Q1's word, with net income, assets, CET1, failures before and after |
| G3 | **To the cent the same:** games with no counties (`save.test.ts`, `economy-game.test.ts` pins, unless a supplier fails in them: say if so), replays, every county not struck, every inherited example with no regional data. Expected to change and named: examples and tests with regional hazards (the insurer's market among them), and the calibrations that play the ordinary game (`failures`, `operations`) |
| G4 | No test, fixture, pin, budget or timeout changed to pass. A chain check that fails: stop, report; W8 forbids tuning. No new account is aimed for |
| G5 | Handed on: other banks' offices, collateral and suppliers, combined shocks over long games to 34; tracker, warnings, guidance to 35; general events, runs from rumour to 11; small storms, all figures to 12 |
| G6 | Coordinator after PASS: W13 against the commit it lands on, one chain, discovery, ten-year report, one commit "Phase 9, Stage 33: Shared shocks", push run, exactly-once. W8: six supplied games |


## The owner's answers, 25 December 2026 (they stand over the rest)
- **Q1: yes.** Storms and failing suppliers are part of every game, the standard one included, for every bank in a struck county. The standard game's two pins are set again once, with a before and after table. Switched off by config, the game matches the base to the cent. A fixed check that fails by bad luck stops the stage and goes to the owner; no figure is softened after a result is seen.
- **Q2: yes.** Three units; 1 and 2 begin before Stages 31 and 32 are committed; 3 after. Unit 2 has the one early review. Stages are committed in order.
- The switch in config is for proof (G2) and is no choice of the player's.
- M1 to M14 are defaults to log.
