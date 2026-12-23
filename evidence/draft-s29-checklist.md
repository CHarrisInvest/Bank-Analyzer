# Phase 9 Stage 29 — Underwriting (catalog ID 31) — DRAFT checklist, not frozen

Draft of 2026-12-23, read-only. The coordinator fills in base SHA, inventory hash, push run and pins after Stage 28.
**Flags, to settle before freezing.** **For the owner (CLAUDE §2.9: a hard gate, or what a hard gate is measured on)**
- O1 Group capital. 12 §4.5 says insurer capital is "not bank capital"; no spec says how HC-R treats it. As built, consolidation counts the
  insurer's equity in group CET1 and weights its assets as other assets. From memory, not checked: 12 CFR 217.22(b)(3) deducts the insurer's
  minimum (about 200% of authorized control level), half from Tier 1, half from Tier 2. Recommend the deduction, shown on its own line.
- O2 Small-company exemption. 10 §4.6 assumes "no current complex nonbank activities". Does an insurer end it under $3B? Recommend: keep the size
  test, state the limit, owner reads the source (as 9.25.3).
- O3 Row 31 names "statutory capital (RBC)" as a gate and gives no level. Recommend one legal floor: authorized control level. The higher action
  levels (company, regulatory) are warnings and plans, not locks. Making them locks adds gates.
- O4 State limit on insurer dividends: silent. Recommend no new gate: a distribution may use only surplus over the floor and the player's own margin.
**Ambiguous or missing**
- M1 Kind of insurance: no spec says. The shipped pool (`poolInsurance`, $1.04T a year) is property and casualty only. Recommend P&C, home state only
  (as 9.15.2); life and health explained as unavailable.
- M2 Carrier and agent share one policy. The pool is premium, and the Stage 15 agency already clears it for commissions. Row 29 does not say how
  the insurer gets policies. Recommend: a carrier share of premium already placed, through outside agents or the player's own agency by signed
  appointment. Never a second demand.
- M3 County disasters land in Stage 33 (04 §5, 7.6.13) but catastrophe losses are due here. Hazard odds, seasons and loss rates by county ship and
  nothing draws them (`regional/model.ts`; stream `disasters` unused). Recommend: draw events here for the insurer alone, no effect on the economy
  or the bank; keep the loss function apart from the draw, so that 33 passes in its own events and each loss is counted once.
- M4 04 §5's insured share has no figure or config. Stage 33 needs it too: put one figure in one place.
- M5 HI line: row 31 says "5.d.(4)-like". Gross or net of reinsurance, and where losses go, is silent. Recommend HI 5.d.(4) for earned premium net of
  ceded, HI 7.d for losses and expenses; keep gross, ceded and net in the insurer's own view.
- M6 Tax: insurers' reserve discounting, unearned-premium inclusion and premium tax are silent. Recommend book treatment, 21% + 6%, disclosed.
**Silent figures: a reasoned W8 judgment with a reason each, frozen before results.** Minimum surplus; license cost and delay (3 months in use); rates
by line; attritional loss ratio and spread; reporting and payment pattern; reserve error; expense ratio and payout; retention, limit, price and
default odds of reinsurers; catastrophe severity cap, footprint and correlation; RBC factors; growth limit; float mix and yield; team; exit tail; study
points; bands for units and months. The advised size is the words "Very large": show words, invent no number.

## Header to keep when frozen
Sources: 24 §7 9.P1 contract, row 29, "Evidence required"; 12 §§1–7 (row 31, §4.5); appendix A (BusinessLine, §3); B §§6–9, 12; 03; 04 §5; 05 §3.3;
06 §§1–4 (4.4); 10 §§4.4–4.7, 7, 7.1, 14; 13; 17 §§3–4, 7–8; 20 §§2, 5.3; 26 §§1–2, 4–6, 8, 10; 9.P1a–f, W1–W14, 5.9.14, 7.6.5–7, 7.6.13, 9.2.x–9.5.x,
9.15.x, 9.17.x, Stage 28's decisions; CLAUDE §§2, 4–6, 8–9. † marks a planner's reading, not a source's words: confirm or drop. Units run A, B, C, D; one commit, chain and re-pin at most; two correction rounds.
Units and tolerances (inherited): player books integer cents, exact; AI |diff| < $1; shares ±1e-9; replay bit-identical; annual decimal rates; W13
≥20% slower fails; allowance 1.5× of 1,500 / 3,000 / 150 / 300 ms; save ≤ 40,000,000 bytes. Premium and loss ratios are shares of earned premium.

## A. FHC insurer, license, statutory capital, separate funding — unit A
| ID | Requirement [source] | Evidence |
|---|---|---|
| A1 | FHC subsidiary only. Refused for a bank, bank subsidiary, national-bank financial subsidiary and a BHC without FHC election [12 §3 row 31; 06 §1; 10 §7.1] | Refusal of each, all modes, at order and at settlement; agency powers (IDs 29–30) grant nothing here, nor the reverse |
| A2 | New FHC activity: board review and veto, notice, plan review while de novo, home-state license with cost and delay. Six turns new, three partner, plus reviews. Last blocked and first effective turn [15 §10; 9.P1; 12 §1] | Timing, veto, stale consent, refusal, cancel, expiry tests |
| A3 | Losing FHC standing, license or statutory capital stops new policies; policies and claims in force go on; cure needs an explicit restart [10 §7.1; row 2; 9.17.3] | Loss and cure of each |
| A4 | Statutory risk-based capital from the insurer's own books: assets, credit, reserves, premium, catastrophe. Tested at and one cent under the floor (O3) [12 §4.5; row 29] | Hand calculation not using engine formulas; cent boundary |
| A5 | Funding separate: starts on settled parent cash. Premiums and reserves are not deposits, bank liquidity or parent capacity. No bank money pays claims. Any advance obeys 10% / 20% of bank capital, collateral and market terms before elimination [row 3; 06 §4.4; 9.3.2–4] | Bank cash, deposits, liquidity, funding room identical with and without; Reg W limits; late rescue fails |

## B. Premiums, expenses, reserves, claims — unit B
| ID | Requirement [source] | Evidence |
|---|---|---|
| B1 | Written premium earned over the policy term; the rest is unearned. Written = earned + change in unearned, by cohort [12 §4.5; row 29] | Hand schedule of one policy year vs postings, to the cent |
| B2 | Claims incurred, reported, paid over later months. Reserves roll: opening + incurred − paid = closing. Reserve error goes to income once [row 29] | Roll by accident month; adverse and favorable development |
| B3 | Loss, expense and combined ratios from posted cents; team, producers' payout and platform paid with no policies written [12 §§2, 4.5] | No-activity and normal cases |
| B4 | Demand from the shipped P&C pool within legal reach. Policies, premium and providers are conserved through churn and refusal. With the player's agency as agent: one premium, one commission, group part eliminated (M2) [row 4; 05 §3.3; 9.15.x] | TAM and duplicate checks; agency alone, insurer alone, both |
| B5 | Capacity: premium bound by surplus and team; overload queues or is refused; pricing presets move volume [12 §2; 26 §2; 9.P1] | Overload and price tests |

## C. Reinsurance, recoveries, float — unit C
| ID | Requirement [source] | Evidence |
|---|---|---|
| C1 | Signed cover, invented reinsurers by label and number: ceded premium, retention, limit. At, under and over retention and limit by a cent [12 §4.5; row 29] | Boundary tests; one hand example |
| C2 | A recovery is an asset due from the reinsurer, never a cut to the gross claim. Paid later or defaulted: each once [row 29] | Gross, ceded, net roll; default test |
| C3 | Float is invested by the insurer in its own books. Income from actual balances and known rates, no bank FTP credit counted as cash [12 §4.5; 9.5.2; 9.23.15]. † Losses on early sales reach income once | Independent interest arithmetic; rate-rise test |
| C4 | † Running with no cover and with expired cover. † Buying or renewing cover needs the player's signature: 26 §4 does not list it, 9.P1 reserves partner commitments | Mode and expiry tests |

## D. Catastrophe, capital stress, group reconciliation — unit D
| ID | Requirement [source] | Evidence |
|---|---|---|
| D1 | One event hits many policies at once: seeded, seasonal, by county hazard and neighbors; heavier than independent losses of the same mean [04 §5; row 29] | Same bank with and without; mean and tail vs a separate calculation; replay |
| D2 | Capital stress: surplus falls through the floor, intake stops, the parent may add settled cash or not, run-off or failure of the insurer follows. Bank CET1 is unmoved by insurer surplus or loss, except through cash the bank or parent really paid [row 29] | Bank CET1, RWA, category identical in cents; group effect by O1 |
| D3 | Bank, insurer, parent, eliminations and group tie to cash, equity, tax, HC/HI, statutory view; separate return, 80% limits, allowance, no pooling of losses [9.P1; 9.P1f; 17 §8] | Month, quarter, year to date, trailing; no plug; ROE and RAROC on statutory capital, not RWA, recomputed vs cost of equity [20 §5.3] |
| D4 | No loss counted twice with 7.6.5 incidents, credit losses, premises or the agency; the interface for Stage 33 is written down (M3) | Duplicate checks; handoff |

## E. Common contract (unit in brackets)
| ID | Requirement |
|---|---|
| E1 | Versioned JSON, strict Zod, registered family, state, decisions, events, selectors, projection, `pnpm sim:run --insurer-example`, focused unit, property, integration tests; no screens [A–D] |
| E2 | Lock on prior information, clear before booking, claims, accruals and costs at 9–11, settle at 11a before funding, tax, close, capital, failure; late orders refused; pre-action and funded pro formas [A–C] |
| E3 | Partner, Build, Lift-out tested; Buy a proposal (9.P1a); unavailable combinations explained; separate funding, capacity, readiness [A] |
| E4 | No activity, normal, overload, adverse, exit. Run-off to the last claim, severance and termination once, capital released only after discharge; sale and partner conversion valued; no buyer, no early proceeds [D] |
| E5 | Break-even and ramp payback fully allocated at low, base, high price, volume and stress, all crossings, below any advised size; frozen bands; arithmetic apart from the engine's [D] |
| E6 | Manual, Policy, Delegated at lock inside limits; cause and effect in the change list; automation signs no launch, cover, capital, dividend, exit [B, C] |
| E7 | Forecast by the same engine: expected losses, no event drawn, open claims go on; none drawn on a given economy; worker parity; active runs; no mutation [D] |
| E8 | Layout and rule versions raised, no migration; altered, stale, corrupt books refused; interrupted, duplicate, paired orders; identical continuation; bounded packets; long histories [A–D] |

## F. Integrity and gates
| ID | Requirement |
|---|---|
| F1 | CLAUDE §5 invariants each tick; no Math.random, Date.now, `**`, Math.pow/exp/log; config not constants; no company name in config |
| F2 | With no insurer the default game is unchanged but for explained empty accounts: remove them and every pin and figure of Stage 28 returns before any re-pin; inherited examples byte for byte |
| F3 | No existing test, fixture, pin, budget or timeout changed to pass; the two exact save-version lines are the expected edits. New accounts go right before 1350 (see side-by-side) |
| F4 | Reserved: CLAUDE §2.9, W6, pooling of entity losses, material policy or scope. Open items 6, 8, 26 checked; 3, 4, 16, 27 to 33–34 and others carried as in STATUS |
| F5 | Coordinator after whole-stage PASS: W13, one chain, discovery, ten-year report, one commit "Phase 9, Stage 29: Underwriting", push run, exactly-once. W8: six supplied games for the stage |
