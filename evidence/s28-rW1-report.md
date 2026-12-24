# Stage 28, whole-stage review rW1 (engine): PASS

Reviewed: the 30 files of `w1-files.txt`, every changed line, in the uncommitted tree over 5baa4604. All stage files had the same hashes at the start and the end (`rW1/cand.sha256`). Nothing in the repository was edited.
Order: checklist, specs and config, then the code, then my own runs. Earlier reports were opened only to pick different mutations and to check that nothing was lost. Records and tests belong to the other reviewer; I read them only for context.
No blocking finding. Six non-blocking. Scripts: `rW1/cand/denovo/packages/sim/rw/`, `rW1/hand.py`, `rW1/mutate.py`, `rW1/idle.mts`. Outputs: `rW1/out/`.

## Findings, all NON-BLOCKING
1. **A conversion after the clearing agreement was renewed is refused, and the old desk is already wound down.** `businesses/lifecycle.ts:87`.
   The partner's application copies `priorDesk.terms.underwriter`, whose `expires` is the first agreement's. A renewal is kept on the desk (`Desk.expires`), so it is lost.
   Reproduced (`rw/convert.mts`): agreement to month 24, renewed to 120, converted in month 26. The order is accepted, the desk runs off, both reviews are granted, and in month 32 the application is refused with "Clearing agreement declined or expired". The outcome was certain when the order was accepted.
   If the first date has not passed yet, the partner starts on it and is suspended early. By reading, the investment bank has the same fault, and so do the inherited `syndication` and `swap` on that line; `agency` alone carries its renewed date.
   Why not blocking: no book, save or authority is wrong, the player can file a new launch, and no screen gives the order before Stage 35.
   Fix: take `expires` from the desk. Tried in my copy: the same script ends "authority effective" with 120. Lands: now (one line and a test), or Stage 34 with STATUS item 30, for all three kinds of desk.
2. **Four single-line breaks pass every `capital-markets*` test.** The code is right in each; I checked it separately.
   - `capital-markets-book.ts:141,149`, a department head's four fifths of the team ("House pace"): no test names it. `rw/pace.mts`: of 3 places it signs 2, a policy 3.
   - `profit.ts:504`, `alm.rwa-=h.rwa`: without it the bank's risk weight is counted twice. `rw/pace.mts`: the bank's rows add up to its reported risk-weighted assets, within a cent of rounding.
   - `entity-validation.ts:358`, `m % 3 === 0 ? 0 :` in the advance check: without it an advance in a month that pays a quarter's tax would stop the game. `rw/advance.mts`: 40 advances, 5 of them in such a month with tax owed, all settled and reloaded.
   - `books.ts:115`, the desk's history cut to the packet's length: `rw/packet.mts`, 127 closes in the game and 36 in the packet.
   Lands: four assertions, now or Stage 34. Closed when the four mutations fail.
3. **The group's capital test after a subsidiary's closing weighs another subsidiary's desk as an account if it has not settled yet.** `capital-markets.ts:292` with `childInventory` (`:455`), by reading only, not run.
   A municipal company that settles before the investment bank sees the bank's shares at 100% and not 300%. The month's reported capital is right, and the investment bank's own test comes after with the right figures. Lands: Stage 34.
4. **Two guidance texts type figures that config holds** (`selectors.ts`): 60 and 40 cents, 7% and 15%, a quarter and a half, three months. All are true today. A change in Phase 12 would make them false, and no test ties them. Lands: Stage 35, with the screens.
5. **A forecast or a month with no desk costs nothing measurable, but a desk's history is kept whole.** About 1.8 KB of plain JSON a month (501 KB after 280 closes, inside a 1.42 MB save). It is needed, since every close is worked again at load. Nothing to do.
6. **My soak put few securities through the investment bank** (three games of sixteen, about $21M). The hand example, the extreme rates and the 284-month game cover it further. No action.

Earlier findings: each of rA, rA2, rB and rC's is fixed or recorded (STATUS 30–34, 9.28.28–36). None was lost.

## Verdict by item
| Item | Verdict | Basis |
|---|---|---|
| A1 | Pass | Three-month registration for both entities, no FHC, no size lock. Launches, consents and renewals played in random games |
| A2 | Pass | Only general obligations always, and revenue while well capitalized, at submission and at lock. No check at 11a: what is signed is settled (9.28.5) |
| A3 | Pass | `permits` gives each line its own list; separate generators, one numbering |
| A4 | Pass | Hand arithmetic below, 0 differences |
| A5 | Pass | 7188, 7189, 1350, 4227 and 4228 on the lines stated; federal base below the state's by the exempt coupons, to the cent; carry and gross-up read them |
| B1, B3 | Pass | Gates and net capital read in `powers`, `settle`, `lifecycle`, `validation`, `choose`. Lost standing and suspension met in play |
| B2 | Pass | Firm bonds and shares by hand; placement and advice by reading and the tests |
| B4, B5 | Pass | A client reaches no register, instrument or loan. A placement posts a fee only. The group's own numbers are refused as clients. By reading and the stage's tests |
| C1 | Pass | Activity follows growth, yields, spreads and shares; wrong sign and wrong year both caught |
| C2 | Pass | Marks, tax, capital, RWA, trading test, rate positions and EVE all read the same positions. Each break caught but the double count in the management accounts (finding 2) |
| C3 | Pass | Team paid with no mandate, severance once |
| C4 | Pass, code only | Read in full; the study carries mandates through the engine's own `close`. rC's recomputation was not repeated |
| D1 | Pass | Registered families and strict config, selectors, projections; no stub or dead code found |
| D2 | Pass | Lock, clear, cost, 11a, funding, tax, close. Subsidiary before the month's entity orders, bank after them and the loan trades: the order is held by a test |
| D3 | Pass, with finding 1 | Routes, suspension, restart, relaunch after a closed desk |
| D4 | Pass | Runoff, severance, completion, money home. Also a subsidiary funded and never opened: $3M and $8M came back whole (`rw/never.mts`) |
| D5 | Pass | Bank rows add up to reported RWA; subsidiary figures tied to its ledger every month |
| D6 | Pass | Bounds open at zero; policy and delegated signed inside them in play |
| D7 | Pass | No generator in a forecast or a driven economy; packets projected in play without changing the game |
| D8 | Pass | Below |
| E1 | Pass | Invariants on throughout; no forbidden math, clock or unordered iteration in the changed files |
| E2 | Pass for speed; pins not repeated | Timing below. This stage's 183 tests pass in my copy |
| E5, E6 | Pass | A position is made in one place, the purchase of a signed issue. 1350 is in the 5% test; removing it is caught |
| E7 | Pass | No loan is made or traded |
| E8 | Pass | Nothing reserved was decided |

FHC standing: the same lines, moved after the regulatory calendar's reports. Nothing between the two places reads them, and saves check the same standing. Right.
Advance check: right in every month of the quarter (finding 2).

## Measured
- **By hand** (`hand.py`, exact decimals, coupon by coupon, reads the config and calls no engine code). From signature to last bond, every posting, balance, book value and tax base, 0 differences:
  department $5.5M in two issues, months 18–30; company $3.5M, months 28–40; investment bank $6M of bonds and $6M of shares, months 38–44.
- **Extreme rates** (`rw/extreme.mts`): 150 cases, three desks, yields of 0, 1e-9, −2%, −5% and 40% before and after signing, spreads at rest and at their widest. No stop, no negative value or proceeds, every book at zero 14 months later, a reload each month.
- **Past the 240 months kept** (`rw/long.mts`): an investment bank played to month 316, 284 closes, the oldest 40 months before the first month the economy still holds. Save, reload, packet, forecast and identical continuation at 20 points. About 27 ms a month.
  Also a department closed in month 19, saved and reloaded in month 280, then opened again and played to 312.
- **Random play** (`rw/random.mts`): 33 games, about 1,250 bank-months, all three lines, every invariant on; a save, reload, packet and twin each month. Four issuer failures with the odds raised. No engine fault.
  Three more games stopped with "Inconsistent ownership or holding company record": my script had changed the examiners' ratings by hand just before a packet. Corrected and played again.
- **Idle month** (`idle.mts`, 180 months, base and candidate turn about, machine shared): 16.5 and 17.1 ms at the base, 16.4 and 14.1 here. A 12-month forecast 90 and 91 ms, against 96 and 81. No cost seen above the noise.
- **Mutations** (`mutate.py`): 29, none on the lists of the earlier rounds. 25 caught, 4 survived (finding 2).

## Limits
- My mutations ran the `capital-markets*` tests, four of them with `investment-bank*` too, not the whole suite.
- Other reviewers' processes shared the machine, so times are only good for comparison.
- Not done: the 38 examples, pins, typecheck, lint, W13, browser tests, any game on the supplied data.
