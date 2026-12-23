# Phase 9 Stage 32 — Processing (catalog ID 40) — DRAFT checklist, not frozen

Draft of 2026-12-23 by a planner, read-only. Before freezing the coordinator fills in: base SHA (the commit it will land on), inventory hash, push
run, pins at that commit.

## Flags (settle before freezing)
**For the owner or the run's authority**
- O1 The runner's table splits Stage 32 into units A and B ("execute the units below"); the order here is one unit. Record who changed it. Rows are
  marked [a] and [b] so the split can be restored without rewriting.
- O2 Order. The runner takes 26–36 in sequence and accepts only a contiguous run of DONE stages. Building 32 early needs the owner's word; landing it
  before 30 and 31 needs it too. See side-by-side.
- No new hard gate is needed: row 40 names none (entity H, legal gate "—"). Contract, control or client minimums stay soft. $10B is advice.
**Ambiguous or missing**
- M1 Who the clients are. No spec says. Recommend invented banks by label and number, as Stage 18's respondents, sized from the shipped banks'
  sizes. Real game banks would change their costs, which 7.8.6 keeps in their filed costs and row 34 replaces.
- M2 "Affiliate charges" reads two ways: what the processor pays the bank for shared people and platform; or the player's bank as a customer. Recommend
  the first in full on both books. Keep the bank's own core with its present vendor ("apart from internal IT"); a signed charge from processor to bank
  only if the owner wants it, since it moves 7.2.4 and 7.6.1–3 costs.
- M3 `processing` already exists in `authority.json` (BHC subsidiary; Build and Buy only). `business-authority.test.ts` and `entity-books.test.ts` launch it
  with no contract and expect exact cents. A required mandate breaks them. Recommend an optional mandate on that id: with none, today's
  behavior to the cent; with one, the service desk.
- M4 Partner and Lift-out are not in that profile. 12 §2 says "most businesses" have four ways; 9.P1 wants applicable ones tested and the rest
  explained. Recommend adding Lift-out (a team with portable clients), and explaining Partner as unavailable or as resale; decide before the freeze.
- M5 "Outage credits": no figure, and no link stated to the bank's own outages. Recommend a draw of the processor's own at B §13's 4% a year as its
  base; the bank's outage gives clients nothing unless the platform is shared. Stage 33 owns linked vendor failures.
- M6 "Cancellation under stress" has no definition. Recommend three causes: after an outage, in a recession, at a client's own failure (fee unpaid).
**Silent figures: a reasoned W8 judgment with a reason each, frozen before results.** Contract term, minimum, notice, termination fee; client sizes
and arrivals; price (B §9.3 lists $15K a month + $2.00 an account at basic; 7.2.4 uses $6,000 for the player's own: say which and why); accounts per
capacity step and its cost; conversion price, cost and months (13 §3: 6–12; 7.6.2: 9 months, $150,000 + $8 an account); service target, credit rate
and cap; team (B §9.1: engineer $165K, operations $65K); payout; satisfaction to renewal; shared-service charge; bands; study points.

## Header to keep when frozen
Sources: 24 §7 9.P1 contract, row 32, "Evidence required"; 12 §§1–7 (row 40); appendix A (BusinessLine, §3); B §§9.1, 9.3, 13; 03; 04; 06 §§1–4 (4.4);
10 §§4.4–4.7, 7, 7.1; 13 §§1–4; 17 §§4, 7–8; 20 §§2, 5; 26 §§1–2, 4–6, 8, 10; 9.P1a–f, W1–W14, 5.9.14, 7.2.4, 7.6.1–7, 7.6.13, 7.8.6, 9.2.x–9.5.x, 9.18.x, 9.22.x,
9.23.x; CLAUDE §§2, 4–6, 8–9. One unit, one commit, chain and re-pin at most; two correction rounds.
Units and tolerances (inherited): player books integer cents, exact; AI |diff| < $1; shares ±1e-9; replay bit-identical; W13 ≥20% slower fails;
allowance 1.5× of 1,500 / 3,000 / 150 / 300 ms; save ≤ 40,000,000 bytes. Volume is client accounts and transactions a month, whole numbers.

## A. Entity, contracts, volumes [a]
| ID | Requirement [source] | Evidence |
|---|---|---|
| A1 | BHC nonbank subsidiary. Refused with no holding company; no FHC, no license [12 §3 row 40; 06 §1] | Authority both sides |
| A2 | Notice 1–3 months, plan review while de novo, board review; six turns new, plus reviews. Last blocked, first effective turn; refusal, cancel, expiry, suspension, restart [10 §7; 9.P1; 9.2.x] | Timing tests |
| A3 | Funded from settled parent cash; own cash pays its bills; no bank money. Reg W 10% / 20%, collateral, market terms before elimination [row 3; 06 §4.4] | Reg W limits; late rescue fails |
| A4 | Signed client contracts: price, term, minimum, notice, service target. The player signs each; stale, altered and duplicate papers refused [row 32; 26 §4] | Order and settlement refusals |
| A5 | External volume by client, conserved from arrival to departure. No client's accounts become deposits, customers or loans of the player's [row 32; row 4] | Counts tie; deposits and customers identical with and without |
| A6 | Billing from actual volume: minimum and per-account price; unpaid bills tracked and collected or lost once. HI 5.l [12 §3; 9.P1] | Hand invoice vs postings and balances, to the cent |

## B. Capacity and conversions [a]
| ID | Requirement [source] | Evidence |
|---|---|---|
| B1 | Capacity in steps: the last account that fits, the first that does not, the new step's cost and lag [row 32; 12 §2] | Step boundary by one account |
| B2 | Overload queues or refuses; service falls; people hired with lags, paid when idle [row 4; 13] | Overload and no-client tests |
| B3 | A client converts over months at a cost: cost before revenue; delay, overrun and cancel before live tested; billed only once live [row 32; 13 §3] | Hand schedule; half-done cancel |
| B4 | Apart from internal IT: the bank's core tier, conversion, age, vendor bill, incidents and staff are the same with and without the line [row 32; 7.6.1–3] | Bank operating lines identical in cents |

## C. Outages, affiliate charges, margin, cancellation [b]
| ID | Requirement [source] | Evidence |
|---|---|---|
| C1 | An outage earns clients a credit by contract, capped, taken from revenue once, with the cost of repair; repeat outages and an outage with nothing billed [row 32; B §13] | Hand example; cap by one cent |
| C2 | No loss twice with the bank's 7.6.5 incidents; both in one month tested | Duplicate check |
| C3 | Affiliate charges posted on both books at the signed terms, paid from actual cash, eliminated; unpaid ones stay as a claim on both; no one is paid twice [row 32; 06 §4.4; row 5] | Reciprocal journals; group totals unchanged |
| C4 | External service margin = external revenue − credits − direct cost, shown apart from affiliate charges and allocated overhead [row 32; 12 §6] | Independent recomputation from the journal |
| C5 | Stress: clients leave by M6's causes; notice, termination fee, refund, stranded capacity, unpaid bills. Fees recognized only when due and collectible [row 32] | Same book calm and stressed; client failure |
| C6 | † One client's share of revenue shown, and its loss tested (planner's reading of 9.P1 "adverse"; confirm or drop) | One-client and many-client cases |

## D. Common contract
| ID | Requirement |
|---|---|
| D1 | Versioned JSON, strict Zod, registered family, state, decisions, events, selectors, projection, `pnpm sim:run --processing-example`, focused unit, property, integration tests; no screens |
| D2 | Lock on prior information, clear before booking, costs at 9–11, settle at 11a before funding, tax, close, capital, failure; late orders refused; pre-action and funded pro formas |
| D3 | Build, and Lift-out if M4 so decides, tested; Buy a proposal (9.P1a); the rest explained; separate funding, capacity, readiness |
| D4 | No activity, normal, overload, adverse, exit. Wind-down stops new clients, gives notice, moves them off, pays severance and termination once; sale and partner conversion valued; no buyer, no early proceeds |
| D5 | Month, quarter, year to date, trailing: line and entity tie to statements, cash, equity, tax, HC/HI, Treasury, eliminations; separate return, no pooling; no plug |
| D6 | ROE and RAROC on RWA × target plus the operational-risk proxy for a fee business [20 §5.3] |
| D7 | Break-even and ramp payback fully allocated at low, base, high price, volume and stress; every step's crossing; below $10B too; frozen bands; arithmetic apart from the engine's |
| D8 | Manual, Policy, Delegated at lock inside limits; cause and effect in the change list; automation signs no launch, client contract, capacity commitment beyond the player's bound, exit |
| D9 | Forecast by the same engine: live contracts and conversions go on, no new client, no outage drawn (expected credits only), none on a given economy; worker parity; active runs; no mutation |
| D10 | Layout and rule versions raised, no migration; altered, stale, corrupt books refused; interrupted, duplicate, paired orders; identical continuation; bounded packets; long histories |

## E. Integrity and gates
| ID | Requirement |
|---|---|
| E1 | CLAUDE §5 invariants each tick; no Math.random, Date.now, `**`, Math.pow/exp/log; config not constants; no client named in config but by label and number |
| E2 | With no processor the default game is unchanged. Aim for no new account (HI 5.l and data processing exist), so no pin moves; if one is needed, removing it returns every pin first. Inherited examples byte for byte, and a `processing` case with no contract as today (M3) |
| E3 | No existing test, fixture, pin, budget or timeout changed to pass; the two exact save-version lines are the expected edits |
| E4 | Handed on in writing: vendor and partner links and joint events to 33; real banks as clients, their replaced costs and their AI policy to 34; screens to 35; purchase of a processor to Phase 10 |
| E5 | Reserved: CLAUDE §2.9, W6, pooling of entity losses, material policy or scope. Open items 6, 8, 26 checked; the rest carried as in STATUS |
| E6 | Coordinator after PASS: W13 against the commit it lands on, one chain, discovery, ten-year report, one commit "Phase 9, Stage 32: Processing", push run, exactly-once. W8: six supplied games for the stage |
