# v1: independent review of Stage 31 (Title, catalog 38), whole stage — candidate side/w31, 88e5690f

**VERDICT: FAIL.** Two BLOCKING findings, both in `lockTitleCompanies`, both this stage's own code. Money, files, authority and the study are right.
Neither the candidate nor the main tree was touched. Scripts and logs: `s31/v1/` (`run.sh SCRIPT ARGS`; `LIMIT` and `TREE` in the environment).

## BLOCKING
**F1. A hiring freeze stops the game while a closer is on the way.** `packages/sim/src/businesses/title-company.ts:210-213` and `:303`.
- Cause: the lock plans a hire as `d.change = {target, due}`. In the month it is due, line 210 skips the block when the freeze is on, so the change is neither done nor removed. At that month's end `d.change.due<next` (line 303) calls the book invalid. The check throws "[corporate.ownership] Invalid title company close", and a save of that month would be refused too. `d.change` is only cleared when the target changes.
- Reached by: one ordinary order, `staffing: {hiringFreeze: true}`, with staffing by hand or by policy (delegated ignores the freeze), in force at the lock of the month a hire falls due. No other order is needed. It is certain then, every time.
  - A new company with its own people (Build or Lift-out): commitment in month 26, hire due in 30. Freeze given in the second, third or fourth month after set-up: stops in month 30.
  - Any later rise in closers: ordered in 38, due in 42, stops in 42 (`freeze.mts`).
  - It plays on if the freeze stood before the hire was planned, or is lifted before the lock of the due month. Partner is not touched.
- Not inherited: the same freeze in the hiring months of the insurer, the municipal dealer, the investment bank and the mortgage desk plays on, and hiring resumes when it is lifted (`others.mts`, staffing by hand). The first three keep an overdue `hire` as valid. The mortgage desk drops the change and plans it afresh.
- GitHub's `pairs.mts 0|2|3|4 6 second` (28 BAD) and `random.mts 40 90` are this fault. No test of the stage gives a freeze: with the freeze ignored altogether all six of its test files pass (`mut.log`, "hiring freeze ignored").

**F2. While the company is stopped, an order on its closers is accepted and never carried out.** `title-company.ts:207` (`b.status!=='effective' ? d.seats`).
- Reproduction (`staff.mts`): standing lost, company suspended. Order `closers: 0` is answered ok. Twelve months later: policy 0, still 3 closers, $20,460 of payroll every month, `change` null. The change list says only "No new files: suspended, 3 closers". A layoff already on its way is dropped as well.
- Reached by: every stop. Lost standing; a home license that runs out (at least three months each time, since its replacement can only be filed afterwards); bills unpaid, where the payroll makes the debt grow. The only way to stop paying is to wind the company down. Policy and Delegated keep the idle people too.
- Against: D5 (staffing at lock, cause and effect told), C1 (people stay "through its lags", not without end), and the stage's own guidance, "By hand your terms stand" and "letting go two" months. The mortgage desk lets its people go when it is stopped. If keeping them is meant, the order must be refused and the guidance must say so.

## NON-BLOCKING
**F3. Eleven rules that no test holds.** I broke 19 lines not in `errors.json` (`mut.json`, `mut.log`); eight are caught by the stage's six test files and eleven live. The first below hides F1; in the others the code is right, by `edges.mts` and `right.mts` for eight and by reading for the last two.
| Rule | Where |
|---|---|
| hiring freeze (hides F1) | title-company.ts:210 |
| an incident stops new files | :187 |
| ramp of a new team, `room` below full | :219 |
| another state's license needs its fee in cash | :146 |
| places by limited branches and loan offices while there is no loan | :96 |
| the forecast's answer to a license | :198 |
| no commitment on a license that ends next month | settle.ts:104-105 |
| the most that may be paid out leaves out what is owed (the settlement refuses more in any case) | selectors.ts:88 |
| who decides staffing carried to the company | loop.ts:819 |
| closers shown in the management accounts | profit.ts:736 |
| audits stay with a partner, so are no saving, in the value of a conversion | title-company-economics.ts, `titleValuation` |

**F4. The guidance promises money the owner may not give.** `selectors.ts:228`: unpaid bills, mistakes and tax "may be paid in by the holding company". While an FHC's standing is lost it may not, in a runoff either (handoff, default 18; it follows 9.29.13). With every closing wrong, a company in runoff owed $26,718.57 at first and $513,599.42 three years on, unpaid, and no closing company could be launched. Once the standing was back it was paid and closed (`staff.mts`). Say so in the guidance.

**F5. Altered fields that still load, beyond the handoff's one.** `change.due` a month either way, `change.target` one lower, a dropped `change`, a license's recorded odds, unknown extra keys in a desk or a month, and a pending order's own terms (which are the player's). At most a hire or a layoff moves by a month; no money or right comes of it. The handoff's list was made on a company with no change, order or license pending.

**F6. Two study figures have no reason in the config's text**: `horizon` 120 and `most` 200 (`title-company.json`, lessons 8).

**F7. A test that does not do what it says.** `title-company-authority.test.ts:57`, "a stale consent": `sentiment*=1` changes nothing. The rule itself works (a consent ran out and was renewed in my games).

Known and inherited, no finding: the bank pays the $27,500 of filings for its holding company's subsidiary, as it does for every line (`none.mts`). So "the bank's books are the same" holds from the company's first month on, with and without files, and not against a game that never applied.

## The money, by a script of my own (`money.mts`)
Files from the bank's applications, closings and pipeline, by each loan's place in the queue; fees, premiums, the insurer's part, mistakes, the partner's part, bills, unpaid bills, advance and its fee, dividends, and tax by return with losses and quarters (the script also handles an April refund; I did not note whether one fell). Then parent, eliminations and group. Figures typed from the design, not read from the config.
| Game | Months | What it met |
|---|---|---|
| Policies, no desk, drawn | 34 and 30 | rates 6.4% to 4.9%, 635 files, stop and restart, advances, capital |
| Closings alone, no desk, drawn | 34 | $129,349 of mistakes borne whole, unpaid bills, suspension |
| Policies, mortgage desk, fall of 2 points then rise of 3.2 | 40 | 265 files, 17 cancelled, three channels, loans bought closed |
| Closings alone, mortgage desk, the same path | 40 | 135 files, 10 cancelled |
| Policies, mortgage desk, thin money, drawn | 40 | unpaid bills for two years |
| Partner, mortgage desk, drawn | 40 | 508 files, $14,454.47 of tax paid |

**258 months, 0 cents of difference** in the company, the parent, the eliminations and the group. The insurer's money was whole at every close and never in the collateral of an advance or in a dividend. Every month was saved and loaded.

## Verdict per row
| Row | Verdict | Evidence |
|---|---|---|
| A1 | PASS | Owner by kind; standing lost beside capital, commitment, advance, dividend, restart: nothing settles for policies, all goes on for closings (`edges.mts`) |
| A2 | PASS | NV refused, granted, lapsed, renewed; home license gone and replaced |
| A3 | PASS | Dates, expired consent, renewal, an order whose license ends |
| A4 | PASS | Lost, cured, restarted; open files finished. See F2 for its people |
| A5 | PASS | Own cash; advance, fee and collateral to the cent |
| B1–B6 | PASS | `money.mts`. No partner program sells home loans, so its deduction is never used in play |
| B7 | PASS | Room and overflow; ramp 25, 31, 37 … 75 right but untested (F3) |
| C1 | PASS | Boom and rise by month; F2 is about a stopped company |
| C2, C3 | PASS | Above; bank's ledger, loans and staff equal with and without files |
| C4 | PASS | Month, quarter, year to date, trailing, both methods; capital 15% of fees; RAROC, spread over cost of equity (`health.mts`) |
| C5 | PASS | `study.py`, 144 cases (72, on two cost bases): 0 differ. 8 and 40 files; 54 within, 6 below, 12 above; payback 25 within, 6 soon, 4 late, 37 never. With $5,000 of common cost: 11 and 49. Misses are kept |
| D1, D2, D3, D6 | PASS | Forecasts from the game and its packet agree in every pair and random game |
| D4 | PASS | Ends by runoff, conversion, before set-up, with debts; money home to nothing left |
| D5 | **FAIL** | F2 |
| D7 | **FAIL** | F1: orders a month apart stop the game. Altered fields: F5 |
| E1 | **FAIL** | F1. Otherwise invariants held; no gate beyond those every line has (review, compliance, incident) and M9's one company |
| E2 | PASS | No new account. Insurer (50 months, forecast, runoff), a small insurer, mortgage with servicing, plain bank: same hashes as 204a2564 (`same.mts`). GitHub: 40 examples unchanged |
| E3 | PASS | No inherited test touched; 4,198 pass |
| E4 | PASS | Handed on in the handoff |
| E5 | not mine | A month and a forecast of the insurer's game took about as long as on the base, on a busy machine: no measurement |

## Play
- Random orders in three counties and two states, 7 games, 254 months, 0 bad: beside an investment bank, an agency and a mortgage desk; an insurer and a mortgage desk (never insurer and investment bank together: the parent had no money for both). An eighth game stopped by my own script's fault, a CRA rating changed between closes; it was mended for four of the seven.
- Pairs of 18 orders with a mortgage desk and county markets, two months on, each month saved, loaded and forecast: 406 accepted and played from six saves (just formed, first month, standing lost, short of cash, winding down, closed), 0 bad. The three working-month saves were still running when I wrote this and are not counted.
- Not done: pairs from the later saves with my own orders beyond those named; GitHub's set covers them (over 5,000 taken; all of its BAD pairs are F1).

# Recheck: correction round 1 — candidate side/w31b, ce0f23e5

**VERDICT: PASS.** F1 and F2 are mended, and F3 to F7 are answered. No new finding, BLOCKING or not. Limited to the repairs and what they touch; scripts `v1/r1*.mts`, logs `v1/r1/`. The machine was busy: two of my runs reached their time limit, and I count only what they had printed.

| Looked at | Result |
|---|---|
| F1, by hand and by policy: freeze from each of five months, on a new company and on a later rise in closers, lifted after one to five months, set again, with a second order (fewer closers, none, capital) while the hire is held | 100 games of 14 months, 0 stopped, before the time limit. Nobody is hired under a freeze. A held hire comes in the month after it is lifted; one not yet due keeps its date |
| F2, stops by lost standing, review, incident; closers 0 to 3 ordered; cured, wound down or left as it is after one to five months; three modes | 118 games, 0 faults. People hired = people paid off + people still there in every one, so notice is paid once. Nobody is hired while stopped. 14 more lines say BAD "not stopped": my own script, since a department head always keeps the reviews |
| Stops by unpaid bills and by a home license run out | Layoff in the second month after the order, 9 months' pay for three, owed where the cash is short; paid in, restarted, three hired again after three months. Cost of idle people ends |
| Stop cured as a layoff falls due, three closers wanted again | Cured before or in the month it falls due: all three stay and nothing is paid. A month later: two have gone, and two are hired afresh |
| Runoff 0 to 3 months after two are ordered out | Each is paid notice once, at the end or when they left, never twice |
| Partner, stopped and frozen | One office throughout; restarts |
| Saves from the middle: hire held, hire overdue, just arrived, leaving, leaving under a freeze, just gone, winding down, partner | Every good save loads; five months on alike from two loads; the packet forecasts the same |
| `frozen` and `change` altered, in the desk, the month, or both; dropped, added; seats, notice, unknown keys | All refused, but for `frozen` of a month before the last where it changes nobody's coming or going. The builder says so; it is harmless |
| Insurer and other lines | No other line's file changed (`selectors.ts` only in this company's own two places). Insurer, small insurer, mortgage with servicing and plain games: same hashes as 204a2564 |
| My eleven surviving lines | All eleven are now caught, and so is taking F2's repair away again. Two were first caught by a time limit on the busy machine; run again without one, each fails its own test |

GitHub's suite on this commit was not looked at here.
