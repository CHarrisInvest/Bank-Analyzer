# Stage 28, correction round 3, review rY1 (engine and the inherited faults): FAIL, on one small finding

Candidate: tree 151e5e55 over 5baa4604. Copies of the candidate, of 9c9b9620 and of the base were made with `git archive` and installed offline, in `rY1/{cand,old,base}`. No file under `denovo/` changed while I worked, and nothing in its `node_modules` points into the scratch folder (`start.sha256`, `end.sha256`).
Order: brief, checklist, lessons, `fix3-faults.md`, the diff, the code, my own runs; then `u0-handoff.md` and `rX1-report.md`. Exception: I opened u0's `random.mts` and `mutate.py` before writing my own, so my play script borrows its shape. Scripts are in `rY1/p/`.

**One blocking finding: a check of saves became too lax. Every fault the round set out to mend is mended.**

## F1. BLOCKING (D8). A saved merchant renewal beside a runoff now loads, and then stops the game
`businesses/merchant.ts:102` (`badOrder`), used by `service-validation.ts:137`.
- The repair took "an instruction waits" out of `badOrder`, so that a renewal before a restart, and a reconciliation before a runoff, load. It let in one more pair: a **renewal** beside a waiting **runoff**. A conversion and an upgrade put the same runoff on the old desk. The engine refuses all three when they are signed (9.28.41, `lifecycle.ts`), so no such save is right.
- `p/lax.mts`: the renewal written into a save beside a waiting runoff, or beside an accepted runoff or conversion. Base: "Invalid subsidiary books, authority or settlement" on loading. Candidate: loads, then the next month stops with that message.
- `p/natural.mts`: not only altered files. 9c9b9620 accepts a renewal and then a conversion, and `save` writes the file. That build refuses to load it. The candidate loads it and stops within the month.
- No test holds it: with the pair refused or allowed, `desk-orders` and `merchant` pass alike.
- Size: no order the candidate accepts leads there, and no figure is wrong. Blocking because the round removed a guard that worked, and D8 asks that such books be refused.
- Mend, tried in `rY1/fix`: in `service-validation.ts:137`, `d.merchant.action==='renew'&&b.pending==='runoff'||badOrder(...)`. The four files are refused again; restart after renewal and runoff after reconciliation still work; `desk-orders`, `merchant` and `business-service` pass, 87 of 87. Needs a test with a runoff and with a conversion. **Lands: this round.**

## F2. NON-BLOCKING. Guards that no test I ran holds; the code is right in each
| Line | Why it matters |
|---|---|
| `swaps.ts:55`, `syndications.ts:149`: a desk running off takes no renewal | It matters more since this round. A renewal after the conversion would put the desk's date past the partner's, and `validation.ts` would refuse the save |
| `profit.ts:1136`: room under zero comes only from the bank's own subsidiaries, only when under nothing, and from that month's books | Three breaks pass: any subsidiary's equity, a holding company's subsidiary, the last month's books |
| `merchant.ts:106`: no renewal for a desk running off, or while a settlement is held | Inherited clauses in the function changed |
| `swaps.ts:52,67,62`: a discharged desk, a loan not eligible, replacing a hedge that is there | Inherited clauses in the function changed |

Lands: Stage 34, or with F1's test if that file is opened.

## F3. NON-BLOCKING. A trust's saved renewal is not checked, and `agreedUntil` now reads it
`securitization.ts:378`: a saved renewal to an earlier date, or by another trustee, loads on the base and here, and plays on. Inherited; the engine accepts neither. Lands: Stage 34, with STATUS 37 in the same function.

## The faults
| Fault | Before | Candidate | Verdict on the repair |
|---|---|---|---|
| 30a, saves and packets | Base refuses 11 of 11 sequences (`repro.mts`) | All load, forecast alike and continue identically | Right for swaps and syndications. What loads now is what the engine accepts: an order put into a save after the runoff is the same state as one signed before it |
| 30b, renewal lost | Base files month 24 and refuses the partner, or refuses the save: 6 of 6 | Files 120 and opens the partner's desk, 6 of 6 | Right. `agreedUntil` covers the four lines whose desk holds its own date. Merchants and wealth take fresh terms at conversion, agencies their licence's date; the rest cannot renew. None left out |
| 35, entity orders | Base stops; 9c9b9620 stopped in 3 of 3 of my random games | Settles. $500,000 to the owing office clears its arrears a month later; $10,000 leaves part, as it should | Right. The plan's unpaid bill moved by one cent either way still stops the trial |
| 36, unpaid for years | Base refuses from month 116 of my game | 120 months load | Right. Ledger balances, capital, risk-weighted assets and tax agree with 9c9b9620 in every month (`owe.mts`) |
| Trust, renewal lost | Refused, 2 of 2 | Opens, 2 of 2 | Right |
| Merchant: restart after renewal, runoff after reconciliation | Save refused | Load and are carried out | Right, but for F1 |
| Merchant: conversion after renewal | Accepted, then the game stops | Refused when signed | Right beside the runoff rule: both end the desk the same month, and the partner's terms are the player's own |

- **`awaiting` before and after the trusts close:** right in both. The new condition does nothing where a desk had no trust, since last month then holds no rights. Its only two callers run before the trusts settle.
- **Treasury under zero** (`bound.mts`): with the office owing $2,715,000 above what it has, the lowest figure accepted is that amount less 44 cents, one for each row. The other row I tried (`legacy`), and Treasury when nothing is owed, stop at 4 cents, which is rounding; the code gives no other row any room. Overhead by risk weight goes from −$317.45 to nothing on that row, and all shares still sum to zero.
- **Decisions of Stages 23 to 26:** I read the rows on renewal, conversion, arrears and runoff (among them 9.23.3, 9.23.14, 9.24.15-16, 9.25.2, 9.25.14, 9.25.21, 9.26.20-21). None is changed; 9.28.40 and 9.28.41 record the two choices made.
- **Laxer checks, all of them:** F1, and Treasury's row within its bound. The check of a conversion's date is new and stricter for three lines. It lets the first date pass so that older saves load, as STATUS 30 says. For a renewal given in the month of the conversion it also lets another later date pass once the desk is wound down: the save no longer proves it.

## Checklist items touched
| Item | Verdict | Basis |
|---|---|---|
| A3, D3, D6 | Pass | Conversions, restarts and renewals on every line in play |
| B3, B5, C2 | Pass | Stage tests pass; deals and inventory in play |
| D2, D5 | Pass | Entity orders settle beside desks that owe; group trials tie to the cent |
| D4 | Pass | Runoffs and conversions in play |
| D7 | Pass | Worker's forecast the same as the game's every month, and the game unchanged by it |
| **D8** | **Fail** | F1. Otherwise save, reload, packet and continuation hold |
| E1, E2, E4 | Pass | Invariants on throughout; both pin files pass. Supplied-data hashes are the coordinator's |
| E3 | Pass | 38 of 38 exit 0; 33 byte for byte, five add only zero rows of the new accounts |

## Measured
- **Random play** (`play.mts`, `play-*.log`): 610 bank-months, seven seeds, no fault. Lines: 32, 33 at the bank and as a company, 27, swaps at bank and office, syndications, trusts at bank and office, merchant at bank and subsidiary, mortgages, servicing. Every month: invariants, save, reload, packet, forecast in both, identical continuation.
  Client swaps were signed in 40 desk-months, 120 trusts placed, and there were 237 desk-months with underwriting deals and 390 with a led credit. An entity order waited in 84 months with a desk owing and in 123 with rights kept. A bank subsidiary stood under nothing 270 times, counted by month.
  Ratings were set and interruptions switched on by hand; dealer failures were raised.
- **Saves of 9c9b9620:** 48 from three random games of that build (which then stopped at fault 35). All load and play the next month to the same hash.
- **Breaks:** 20 tried, each against the tests nearest to it and not the whole suite. 8 caught, 12 passed. Of the 12, two change nothing (`agreedUntil` with no desk, `placed` alone in `awaiting`), one is F1's mend, nine are F2.
- **Full Vitest**, eight parts: 278 files, 3,772 of 3,772 passed, none skipped.

## Not done
Typecheck, lint, W13, `pnpm verify`, browser tests, any game on the supplied data. The records were not reviewed beyond the rows and STATUS items named here.
