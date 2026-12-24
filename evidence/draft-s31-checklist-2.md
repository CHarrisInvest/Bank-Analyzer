# Phase 9 Stage 31 — Title (catalog ID 38) — DRAFT checklist, not frozen

Base: may be built beside Stage 30 from Stage 29's official commit; lands on Stage 30's. Coordinator fills in SHA, inventory, versions (expected 114 / 57) and pins at landing. One unit by the owner's approval of 23 December; it may hand over in two parts.
**Early review: no.** It sits under the parent and needs no change to the bank's money, tax or capital, and aims for no new account. The one thing to look at early is how files are read from the bank's closings (B1).

## For the owner (CLAUDE §2.9; not decided here)
- **Q3. What may a holding company without financial status do here?** 12 §3 row 38 says "F (H limited)" and nothing says what "limited" means, though it is a hard gate. Recommend: settlement and closing services only, for a limited BHC; selling title insurance as agent needs a full FHC. The one reading so far agrees: a limited BHC sells credit insurance alone (9.15.1). It is how the federal rule is recalled (12 CFR 225.28(b)(2)), not read: a source check stays with the owner.

## Ambiguous or missing, with the course recommended (defaults to log)
- M1. Agent or insurer? Row 38 is "title / settlement services", revenue at 5.l. Recommend: the company closes files and sells a policy of an outside title insurer, by label and number, keeping an agreed share. It never bears a policy's insured loss: underwriting is catalog ID 31's power, and Stage 29's insurer writes property and casualty only.
- M2. "Claims": therefore the company's own errors in search, closing or handling money: a deductible or whole loss with a reserve, paid over later months. The insurer's part is a memo, never the company's income or cost.
- M3. Whose files? Only the bank's own home loans that close, through the Stage 6 desk or without one. No outside buyers or other lenders: the shipped data hold no title market and row 31 asks for referrals tied to closings. "With mortgage scale" (12 §3) is then plain advice.
- M4. Eligible: first-lien home loans the bank itself closes, purchase or refinance. Closed loans bought from others are not: their title work is done. Loans kept, sold or sourced by the licensed office count once each, at the bank's closing.
- M5. Files are dollars closed ÷ the mortgage desk's own loan size ($400,000 in `mortgage.json`, its one owner), whole files with the rest carried. Where no desk splits purchase from refinance, use its shares.
- M6. Choice: borrowers may choose another provider, so part of eligible files is won, after disclosure; no fee is paid for a referral, to the bank or its officers. No spec states this rule: it is a design limit in config, not a new gate.
- M7. "By state": one license for each state in which files close, each with its cost, review and expiry; home state at launch, others where the bank has offices, on a signed order. A file in a state with no license goes to an outside provider. The agency line is home state alone (9.15.2); row 31 says by state, so this one is wider.
- M8. Money held for closings belongs to customers: kept at an outside bank, paid out in the month, a memo off every balance sheet, as custodial money is in 9.7.3. Not the bank's deposits.
- M9. Two scopes, one for each owner (`settlement` under a BHC, `title` under an FHC), one working at a time for a group. An FHC that loses its standing stops new title orders; files already open are finished (as Stage 29's line does). Moving from one scope to the other is a runoff and a new launch.
- M10. What the borrower pays goes to the title company, not to the bank: no change to the bank's gain, fee or $11–13k cost to originate (B §6).
- Entry: Partner (a joint venture with an outside title company), Build, Lift-out (a team, no clients: 9.28.34's course); Buy a proposal (9.P1a). Money after a wind-down: 9.28.28's course.
**Silent figures** (W8 judgment, reason in config, frozen before any result; B is silent on title): premium per $1,000 for purchase and refinance; the agent's share; settlement fee; search and closing cost a file; share of files won by channel; cancellation fee, if any; claim odds, size, delay and deductible; license cost, months and life; files a closer, team, pay (`loan processor`, `ops specialist` in B §9.1); study points and bands.

## Sources, units and tolerances
24 §7 9.P1 contract, row 31, "Evidence required"; 12 §§1, 2, 3 (row 38), 4.3, 4.5, 6, 7; 05 §3.2; 06 §§1, 2.3, 4.4; 07 §§3–4; 10 §§7, 7.1, 14; 13 §§1–2; 17 §§1, 3–4, 7–8; 20 §§2, 5; 26 §§1, 2, 4–6, 8, 10; B §§6, 9.1; appendix A (BusinessLine, §3);
9.P1a, c, e, f, W6–W9, W13, 5.9.14, 7.6.5, 9.2.1–5, 9.3.1–7, 9.5.1–8, 9.6.1–8, 9.7.3, 9.15.1–2, 9.15.14, 9.28.28, 32, 34, 39; STATUS open items 6, 8, 26, 31. † marks a planner's reading: confirm or drop.
Player books whole cents, exact, no plug; files are whole numbers; dollars per file from the one loan size; annual decimal rates; AI |diff| < $1; shares ±1e-9; replay bit-identical; W13 ≥20% slower fails; allowance 1.5× of 1,500 / 3,000 / 150 / 300 ms; save ≤ 40,000,000 bytes.

## A. Powers and licenses
| ID | Requirement [source] | Evidence |
|---|---|---|
| A1 | Limited BHC vs full FHC, by Q3's answer; the bank, a bank subsidiary and a group with no holding company refused [12 §3 row 38; 06 §1; 10 §7.1] | Each owner × each service, at order and settlement; agency and insurer powers grant nothing here, nor the reverse |
| A2 | State licenses: cost, delay, expiry, by state [row 31; M7] | Two states: licensed one works, the other's files go outside; last blocked and first effective turn; refusal, lapse, replacement by the inherited filing (9.15.14) |
| A3 | Notice 1–3 months, plan review while de novo, board consent, FHC activity veto; six turns new, three partner, plus reviews [10 §7; 9.P1; 9.2.1–4] | Timing, stale consent, cancel, expiry, suspension, explicit restart |
| A4 | Lost standing or license: no new files, open ones finished, claims paid [10 §7.1; row 2; 9.28.32] | Loss and cure of each |
| A5 | Funded from settled parent cash; own cash pays its bills. Any advance 10% / 20% of bank capital, collateral, market terms before elimination [row 3; 06 §4.4; 9.3.2–3] | Bank cash, deposits, liquidity identical with and without; late rescue fails |

## B. Files, fees, claims
| ID | Requirement [source] | Evidence |
|---|---|---|
| B1 | Referrals tie to closings: opened from the bank's locks, closed only with the bank's own closing; opened + open before = closed + cancelled + open after [row 31; 9.6.1, 9.6.8] | Files and dollars against the mortgage closes, month by month, with and without a desk, by channel |
| B2 | No second origination: loans, applications, county demand, TAM, officer commission, gain, cost and servicing the same with and without the line [row 31; row 4] | Whole-game comparison in cents, title company's own entity apart |
| B3 | Purchased closed loans, closed files and an outside provider's files earn nothing [M4, M6] | Correspondent month gives no file; files won ≤ eligible |
| B4 | Fees at closing, once: settlement fee, and the agent's share of premium; the insurer's part is owed and remitted, never income [12 §3 row 38, 5.l; M1] | One purchase and one refinance by hand to the cent; HI 5.l; remittance next month |
| B5 | Cancelled files: fallout of the lock closes the file; no closing fee; work done stays a cost; any cancellation fee once and only if collected [row 31] | Rate fall, rate rise, bank refuses to fund; cancel in the month opened and the next |
| B6 | Claims: incurred, reserved, paid later, deductible; opening + incurred − paid = closing; not also a bank loss (7.6.5) or a cost of the mortgage desk [row 31; M2] | Hand roll; at and over the deductible by a cent; both kinds of loss in one month |
| B7 | Capacity: files a team can close; overload waits or goes outside, never delays or cancels the bank's loan [12 §2; 13; 9.P1] | Last file that fits, first that does not; bank closings unmoved |

## C. Cycle, books, economics
| ID | Requirement [source] | Evidence |
|---|---|---|
| C1 | Cycle reversal: refinance boom, then a rate rise: files fall, the team stays through its lags, loss follows, claims go on [row 31; 12 §4.3; 13] | Same bank up and down; staff and cost by month; no result moved by hand |
| C2 | Company, parent, eliminations and group tie to cash, equity, tax, HC/HI by month, quarter, YTD, trailing; separate return, no pooling; no plug [9.P1; 9.P1f; 17 §8] | Independent recomputation from the journal |
| C3 | The bank's payment or receipt with the company, if any, is at market terms, on both books, eliminated; † none is expected [06 §4.4; M6, M10] | Reciprocal journals, or proof there is none |
| C4 | Line accounts: fees less direct cost, claims, shared costs, RWA × target plus the fee-business proxy; ROE and RAROC vs cost of equity [20 §5.3; 9.5.3–4] | Recomputed; both overhead methods; common costs as 9.28.39 |
| C5 | Break-even and ramp payback fully allocated at low, base, high price, volume and stress; every crossing; below any advised size; bands frozen; apart from the engine's sums [9.P1; 9.P1e] | Study worked again by hand; misses kept |

## D. Common contract
| ID | Requirement |
|---|---|
| D1 | Versioned JSON, strict Zod, registered family, state, decisions, events, selectors, projection, `pnpm sim:run --title-example`, focused unit, property, integration tests; no screens |
| D2 | Lock on prior information; the mortgage clears and closes first, then files, fees, claims and costs at 9–11; entity money at 11a before funding, tax, close, capital, failure; late orders refused; pre-action and funded pro formas |
| D3 | Partner, Build, Lift-out tested; Buy a proposal; the rest explained; funding, capacity and readiness shown apart |
| D4 | No activity (no closings; no mortgage desk), normal, overload, adverse, exit. Exit stops new files, finishes open ones, runs claims to the last, severance and termination once, capital home only after discharge; sale and partner conversion valued; no buyer, no early proceeds |
| D5 | Manual, Policy, Delegated at lock inside limits; staffing, price, share of files; cause and effect in the change list. Automation signs no launch, license, partner, capital, exit |
| D6 | Forecast by the same engine: open files, the bank's projected closings, expected claims, none drawn there or on a given economy; worker parity; active runs; no mutation |
| D7 | Layout and rules raised, no migration; altered, stale, corrupt books refused, files proved by the mortgage record; interrupted, duplicate, paired orders, also beside the mortgage desk's own orders; identical continuation; bounded packets; long histories |

## E. Integrity and gates
| ID | Requirement |
|---|---|
| E1 | CLAUDE §5 invariants each tick; no Math.random, Date.now, `**`, Math.pow/exp/log; config not constants; no company named but by label and number |
| E2 | With no title company the default game is unchanged; aim for no new account (HI 5.l, accrued expenses and other assets exist), so no pin moves. If one is needed, removing it returns every pin first. Inherited examples byte for byte, all mortgage and servicing ones above all |
| E3 | No existing test, fixture, pin, budget or timeout changed to pass; the two exact save-version lines are the expected edits |
| E4 | Handed on in writing: joint shocks to 33; other banks' and outside title income to 34; screens to 35; purchase of a title company to Phase 10 |
| E5 | Coordinator after PASS: W13 against the commit it lands on, one chain, discovery, ten-year report, one commit "Phase 9, Stage 31: Title", push run, exactly-once. W8: six supplied games for the stage |

## Owner's answers, 24 December 2026 (they stand over anything above; `owner-answers-s30-s31.md`)
- A holding company without FHC standing may have settlement (closing) services only. Selling title insurance needs full FHC standing.
One unit, no early review. Another word than `title` in code: it already means a loan bought from another bank.
