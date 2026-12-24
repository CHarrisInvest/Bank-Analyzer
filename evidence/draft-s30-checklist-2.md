# Phase 9 Stage 30 — Community development (catalog ID 37) — DRAFT checklist, not frozen

Base: Stage 29's official commit (not made yet). Coordinator fills in SHA, inventory, versions (expected 113 / 56) and pins at freezing. Two units by the owner's approval of 23 December: [a] then [b]; run-phase's older table shows three.
**Early review: [b], yes.** It changes the shared tax calculation of every return, a capital deduction and saved tax state. Review its tax design and pure schedule before it is wired in. [a] sets one legal limit and new balance sheet items: ordinary review, but look first at Q2, the limit and the accounts.

## For the owner (CLAUDE §2.9; not decided here)
- **Q1. Whose tax do credits reduce?** Returns are separate and sharing losses between entities is reserved (9.P1f, 17 §8), so credits earned in a CDC subsidiary with no tax of its own could never be used. Recommend: tax credit funds are held by the bank directly, on its own return; the CDC does CDFI and other local investments, and nothing passes between returns.
- **Q2. Does the 15% limit bind a CDC owned by the holding company?** 12 §3 row 37 gives entities B and H and one limit; 17 and 10 §15 name no holder. Recommend: it binds what the bank and its subsidiaries hold. A holding company's CDC uses the parent's settled cash and existing group tests, and no second hard limit is added.

## Ambiguous or missing, with the course recommended (defaults to log)
- M1. "Capital and surplus": use total capital at the last close, as the lending limit does for the same words (05 §4.4; `lendingLimits` in `bank/material.ts`). The rule as recalled also adds the allowance left out of Tier 2: source check for the owner.
- M2. What counts to 15%: 12 §4.7 lists LIHTC funds, NMTC and CDFI deposits and loans under the limit, so all count, with unfunded commitments, once, at carrying amount. A bank's money in its CDC counts; what the CDC then buys does not count again. Real rules may leave loans and deposits out: disclose.
- M3. Rejected above the limit at signature and at settlement. If capital falls later nothing is sold and signed installments are paid; only new commitments stop. A lower limit needing prior approval (5% as recalled) is in no spec: not a gate, told in guidance.
- M4. Timing and limits of credits are in no spec. Recommend: ten equal years for LIHTC and seven (5, 5, 5, 6, 6, 6, 6% of the investment) for NMTC, federal tax only; the general credit limit of about 75% of federal tax; 20 years forward, none back, as 17 §1 has none for losses. All recalled law, one config place, owner source check. Renewable credits (17 §2) are not in row 37: explained as unavailable.
- M5. "Other tax benefits": include the fund's passed-through tax losses in the proportional schedule, since a price per credit makes little sense without them. If [b] grows too large, credits only and say so.
- M6. The impairment loss: 17 §2 puts amortization alone in tax expense. Recommend a separate noninterest expense, not deductible, never reversed; a source check on its line.
- M7. The act's community development setting already costs 2% a year on a notional 5% of Tier 1 and is no asset (6.5.5, 7.5.10). Recommend: real holdings meet the level first, the paid setting covers only the rest, so no dollar counts or costs twice; with no holdings every cent is as today. It amends 7.5.10: tell the owner.
- M8. Community brand: through the existing 0 to +3 driver (11 §2.1; `perLevel` in `game/satisfaction.ts`) fed by M7's one figure, not a second brand stock.
- M9. A CDFI deposit is due from a bank and a CDFI loan is credit to a nonprofit fund: named institutions by label and number, never a bank of the game, on this line's own register; no new loan product and no demand taken from counties.
- M10. An ownership change (17 §4): old credits use only what is left of the annual limit, at 21%. If not built, the omission is disclosed.
- Entry: Partner (a share of a syndicated fund), Build (own desk), Lift-out (a team, no clients: 9.28.34's course); Buy a proposal (9.P1a).
- No legal gate but Q2's limit and existing powers, notice and plan review: evidence on a fund is a condition of its credits, not a new gate.
- Money after a CDC winds down: 9.28.28's course, as Stages 29 and 32; the other lines stay with open item 31.
**Silent figures** (W8 judgment, reason in config, frozen before any result): price per credit; loss schedule; installment pattern; sizes and flow of offers; CDFI rate discount, term, default and recovery; allowance; compliance failure odds and loss of credits; recapture; county test for NMTC on the county income proxy (6.P6); team, seats, fees; study points and bands (B is silent on this line).

## Sources, units and tolerances
24 §7 9.P1 contract, row 30, "Evidence required"; 12 §§1, 2, 3 (row 37), 4.7, 6, 7; 06 §§1, 2.3, 3.1, 4.4; 10 §§2, 3, 4.4–4.7, 7, 7.1, 13, 14, 15; 11 §§2.1, 4.3; 17 §§1–4, 7, 8; 20 §§2, 5; 26 §§1, 2, 4–6, 8, 10; appendix A (BusinessLine, §3);
9.P1a, e, f, W6–W9, W13, 5.9.14, 6.5.1–9, 7.5.10, 7.6.5, 9.2.1–5, 9.3.1–7, 9.5.1–8, 9.18.3–8, 9.28.28, 34, 39; STATUS open items 6, 8, 26, 31. † marks a planner's reading: confirm or drop.
Player books whole cents, exact, no plug; limit = floor(15% of total capital) in cents; credits and tax round to cents, half away from zero, each schedule summing to its total; annual decimal rates; AI |diff| < $1; shares ±1e-9; replay bit-identical;
W13 ≥20% slower fails; allowance 1.5× of 1,500 / 3,000 / 150 / 300 ms; save ≤ 40,000,000 bytes.

## A. Routes, CDFI money, the limit [a]
| ID | Requirement [source] | Evidence |
|---|---|---|
| A1 | Direct at the bank, CDC under the bank, CDC under a BHC; no FHC needed, no license [12 §3 row 37, §4.7; 06 §1] | Each accepted; wrong owner, no holding company, activity bars refused at order and settlement |
| A2 | Notice for a holding company subsidiary 1–3 months; plan review while de novo; board consent; six turns new, three partner, plus reviews [10 §7; 9.P1; 9.2.1–4] | Last blocked and first effective turn; refusal, cancel, expiry, suspension, restart |
| A3 | Accepted at 15% of capital and surplus, rejected above, in cents, all kinds and unfunded commitments together [row 30; 10 §15; M1–M3] | Limit −1, 0, +1 cent by hand; two orders in one month; bank and its CDC together; capital falls between signature and settlement; zero and negative capital |
| A4 | Funded from the holder's own settled cash; a CDC never uses bank money but by signed, collateralized advance within 10% / 20% of bank capital on market terms, before elimination [row 3; 06 §4.4; 9.3.2–3] | Reg W limits; late rescue fails; short cash refuses the whole order |
| A5 | CDFI loans: principal, interest, ACL, late, charge-off, recovery, maturity. Lending limits still hold. Its loans tie to the balance and are no county or product loan [12 §4.7; CLAUDE §5.3; 05 §4.4] | Hand roll to the cent; county demand and closings identical with and without |
| A6 | CDFI deposits: asset due from a domestic bank, 20% weight, interest on the actual balance; cash only on return; a failed CDFI holds or loses it once [10 §3; 9.18.4–5, 8] | Statements, RWA, liquidity, funding room; failure test |
| A7 | New balances reach every reader: statements, margin, earning assets, RWA, CBLR, liquidity, rate positions, EVE, HC reports, attribution [lessons 4] | One test per reader, or the reason it reads nothing |
| A8 | Demand is an offered list, finite and seeded; an offer is taken once, no one else's business is reused [row 4; 9.P1] | Counts tie; refused and expired offers |

## B. Credits, tax, impairment [b]
| ID | Requirement [source] | Evidence |
|---|---|---|
| B1 | LIHTC and NMTC eligibility: signed fund evidence, location, in-service date; no credit before it, and none for a wrong or stale paper [row 30] | Last ineligible and first eligible month for each |
| B2 | Credits used once: earned = used + carried forward + lost + expired, by year of origin; used only against that holder's federal tax, after losses [row 30; 17 §§2, 8] | Hand schedule over credit years; year end; a later loss in the year restores use without a second credit; reload |
| B3 | Credits lower federal current tax and the estimated payments and refunds that follow; state tax does not move [17 §1] | YTD, quarter payment, December close, April refund by independent arithmetic |
| B4 | Unused credits are a deferred asset reserved unless §4's evidence supports it; the recognized part leaves CET1 in full, at bank and group [17 §4; 10 §2] | Fully reserved, partly supported, released; CET1, RWA, leverage in cents |
| B5 | Proportional amortization: cost × benefits of the period ÷ all expected benefits, in income tax expense; ends at exactly zero [row 30; 06 §2.3; 17 §2] | Hand table to the last cent; pretax and taxable income unmoved by it; change of expected benefits |
| B6 | Unfunded installments are a commitment paid when due, once; a missed one stops credits, no free credit † | Schedule, short cash |
| B7 | Impairment when remaining benefits no longer cover the carrying amount; once, before later amortization; † lost credits and recapture taken once [row 30; M4, M6] | Threshold by a cent; two months running; after it, remaining schedule still ends at zero |
| B8 | A bank with no tax to offset, a loss year, and a holder that changes owners [17 §4; M10] | Three cases against hand figures |

## C. CRA, brand, group [b]
| ID | Requirement [source] | Evidence |
|---|---|---|
| C1 | Real holdings feed the act's development measure in each size's tests, in the game alone; a small bank's can only lift a satisfactory record [10 §13; 6.5.1, 6.5.9] | Same bank with and without, by size; a rating moved by hand figures |
| C2 | No double count or cost with the paid setting (M7); none held = today to the cent [6.5.5; 7.5.10] | Level by hand at none, part, all, over; default game unchanged |
| C3 | Brand through the community driver, once, held to its 0 to +3 range [12 §4.7; 11 §2.1] | Score with and without; at the cap |
| C4 | Bank, CDC, parent, eliminations and group tie to cash, equity, RC/RI, HC/HI, tax, HC-R by month, quarter, YTD, trailing; no pooling, no loss or credit moved between returns [9.P1; 9.P1f; 17 §8] | No plug; all entities open together |
| C5 | The line's accounts show credits, amortization and impairment as its own after-tax result, RWA × target, ROE and RAROC vs cost of equity [20 §5.3; 9.5.4] | Recomputed; both overhead methods net to zero cents |

## D. Common contract (unit in brackets)
| ID | Requirement |
|---|---|
| D1 | Versioned JSON, strict Zod, registered family, state, decisions, events, selectors, projection, `pnpm sim:run --community-example`, focused unit, property, integration tests; no screens [a, b] |
| D2 | Lock on prior information, clear before booking, credit losses and accruals at 9–11, purchases and entity money at 11a before funding, tax, close, capital, failure; late orders refused; pre-action and funded pro formas [a, b] |
| D3 | Partner, Build, Lift-out tested; Buy a proposal; the rest explained; funding, capacity and readiness shown apart [a] |
| D4 | No activity, normal, overload, adverse, exit. Exit stops intake; installments, credits and loans run to their end; severance and termination once; sale and partner conversion valued; no buyer, no early proceeds [b] |
| D5 | Break-even and ramp payback fully allocated at low, base, high price, volume and stress, all crossings, any size; bands frozen; arithmetic apart from the engine's [b] |
| D6 | Manual, Policy, Delegated at lock inside limits; cause and effect in the change list. Only the player signs a launch, a tax credit fund, partner terms, capital, exit [a, b] |
| D7 | Forecast by the same engine: signed holdings go on, no new offer, expected losses, none drawn there or on a given economy; the tax outlook counts no credit twice; worker parity; active runs; no mutation [b] |
| D8 | Layout and rules raised, no migration; altered, stale, corrupt books refused, credit years included; interrupted, duplicate, paired orders; identical continuation; bounded packets keep every open credit year; long histories [a, b] |

## E. Integrity and gates
| ID | Requirement |
|---|---|
| E1 | CLAUDE §5 invariants each tick; no Math.random, Date.now, `**`, Math.pow/exp/log; config not constants; no fund or CDFI named but by label and number |
| E2 | With nothing held the default game is unchanged but for explained empty accounts: remove them and every pin of Stage 29 returns before any re-pin; every other entity's tax identical to the cent; inherited examples byte for byte |
| E3 | No existing test, fixture, pin, budget or timeout changed to pass; the two exact save-version lines are the expected edits |
| E4 | Handed on in writing: county disasters on funded projects to 33; other banks' investments to 34; screens to 35; purchase of a business to Phase 10 |
| E5 | Coordinator after whole-stage PASS: W13, one chain, discovery, ten-year report, one commit "Phase 9, Stage 30: Community development", push run, exactly-once. W8: six supplied games for the stage |

## Owner's answers, 24 December 2026 (they stand over anything above; `owner-answers-s30-s31.md`)
- The bank itself holds tax-credit investments (LIHTC, NMTC); nothing moves between tax returns. A CDC subsidiary earns no credit anyone else uses.
- The 15% public welfare limit covers the bank and the bank's own subsidiaries. There is no second limit on the holding company: show its holdings, refuse nothing for them.
- Decision 7.5.10 is amended: real community development holdings are counted first against the level the bank already pays for in its CRA program, so it does not pay twice. Its own row, marked as the owner's, with 7.5.10 kept and pointed to it.
- The credit rules (years, yearly use, carryforward, recapture) are from memory, in one config file, and are owed the owner's source check.
Unit [b] has an early review (tax, a CET1 deduction, saved tax state); unit [a] has none.
