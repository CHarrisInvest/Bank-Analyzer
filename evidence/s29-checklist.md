# Phase 9 Stage 29 — Underwriting (catalog ID 31) — frozen checklist

Frozen 2026-12-24 before implementation. Base cff85516bb486de277ca68ca6dad3b2e50778869 (Stage 28, push run 51549347413, six jobs passed first time, check 159321430733).
Original inventory (git ls-tree SHA-256) 9b2f315af4f9a2707e3d1d033c3dcee4593d05e4c3ed983807b422596e1a09e3. Save 111, rule 54. Pins: ordered c289618f4252b11b / 4ca22b92c2ac768f; save c62f3c57eb6ef05e / a6519f3edd973694; economy-game babd537e526ea01c / 53a984cba11f6664.
Authority: the owner's run approval of 21 December, the approvals of 23 December (overlap of units, stages side by side from 29) and "Once stage 28 is done, proceed with stage 29" (24 December).

## Settled before freezing
- O1, the OWNER: the insurer's required statutory minimum is deducted from the group's regulatory capital and shown on a line of its own. Default to log: half from Tier 1 (all of it CET1), half from Tier 2, any shortfall in Tier 2 from Tier 1.
  The rule (recalled as 12 CFR 217.22(b)(3)) was not read: a source check stays with the owner.
- O2, the OWNER: the small holding company exemption stays a test of size alone, under $3B; an insurer does not end it. Guidance and records state the limit.
- O3, default told to the owner: one legal floor, the authorized control level, is the only hard limit. Company and regulatory action levels are warnings with a stated plan, not locks.
- O4, default: no state dividend gate. A distribution may use only what is over the floor and the player's own margin.
- M1, default told to the owner: property and casualty only, home state only. Life and health are explained as unavailable. M2, default told to the owner: a carrier's share of premium already in the market, never a second demand.
- M3: catastrophe events are drawn here for the insurer alone, with the loss function apart from the draw so that Stage 33 passes in its own events. M4: one figure for the insured share, in one config place Stage 33 reads.
- M5: earned premium net of ceded at HI 5.d.(4), losses and expenses at HI 7.d; gross, ceded and net kept in the insurer's own view. M6: book treatment for tax, 21% federal and 6% state, disclosed.
- Every silent figure is a W8 judgment with a reason, frozen in config before any result: minimum surplus; license cost and months; rates by line; attritional loss ratio and spread; reporting and payment pattern; reserve error; expense ratio and payout;
  retention, limit, price and default odds of cover; catastrophe severity, footprint and correlation; RBC factors; growth limit; float mix and yield; team; exit tail; study points and bands. "Very large" is shown in words: no number is invented for it.

## Sources, units and tolerances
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
