# Stage 28, whole-stage review rX1 (engine, after correction round 2): PASS

Reviewed: the 30 files of `x1-files.txt`, every changed line, and the engine part of `round2.diff`, in the uncommitted tree over 5baa4604. Nothing in the repository was edited. My copies match it but for three files that carry recording hooks (`exp/`).
Order: checklist, specs and config, then code, then my own runs. `fix2.md`, `f2-handoff.md` and `rW1-report.md` were opened only after that.
**No blocking finding. Four non-blocking.** Scripts are in `rX1/p/`, logs in `rX1/`. Run each from `rX1/exp/denovo` with `node_modules/.bin/tsx ../../p/<name>`.

## Findings, all NON-BLOCKING
1. **Half of round 2's trust fix has no test.** `businesses/settle.ts:288`, `receipts: prior.receipts`.
   The test "goes on while the bank keeps the servicing rights of a trust it sold" (`capital-markets-together.test.ts`) closes only in the month right after the sale, when the rights are still under `placed`. From the second month they are under `receipts`.
   With that line removed, all 13 test files of the stage pass (`mut2.log`, no. 3), and the game stops with "Unmatched subsidiary investment or pickup" in `e3.mts`.
   Why not blocking: the code is right. In `e3.mts` the bank keeps rights from two trust sales over 27 months, and all 118 trials of the group agree with my hand sum to the cent.
   Lands: one more month in that test, now if a test-only change is allowed, otherwise with STATUS item 35 in Stage 34. Closed when the mutation fails.
2. **Four other single-line breaks pass the tests I ran for them.** The code is right in each case.
   - `settle.ts:278`, `interest: 0, sales: []`: without it the trial would exempt last month's coupons of a waiting desk from tax. It matters only for a subsidiary that pays tax. All 13 files pass. By reading.
   - `capital-markets.ts:419`, `h.expires` of an old close: my altered saves are refused (`f1.mts`). No test alters it.
   - `capital-markets.ts:313`, orders and sales due kept in step when a closing fails: right in `f1.mts`, with two sales due in the month of a failed closing. No test has both at once.
   - `capital-markets-book.ts:170`, the `1e-9`: without it a share that comes to whole denominations can lose one (69% of $1.5M does).
   Lands: Stage 34, four assertions.
3. **STATUS item 35 is inherited, and also blocks its own cure.** Reproduced on the base (`i35.mts`): the swaps office owes $45,000, the order that gives it money is accepted, and the month stops with "Unmatched subsidiary claim or charge". The candidate does the same.
   In random play it stopped 67 months that carried an entity order; each was played again without the order. It is recorded and safe as recorded, since no screen gives these orders before Stage 35. It must be mended in Stage 34; `awaiting` is the likely mend, not tried here.
4. **`awaiting` is right only before the trusts have settled.** Called after `settleTrusts` it puts last month's rights back and throws. I met this only through my own hook. Its one caller, a subsidiary's closing, runs before them. Whoever reuses it for item 35 must keep that order. Lands: Stage 34, with item 35.

## Round 2's changes
**Renewed agreement** (`c1.mts`, 255 checks, 255 right; department, company and investment bank):
- The renewed date is carried whether the renewal came earlier or in the same month. An ordinary conversion carries the first date.
- Refused: a date altered by +1, −1, +100 or back to the first; another clearing firm; a second renewal; a renewal signed after the conversion; one patch with both.
- Saves, packets, forecasts and identical continuation hold in the month of the order, the next month, and with the partner's desk open. The partner's desk opens with the renewed date and plays past the old one.
- An agreement that lapses while the application waits is refused, on all three lines.

**Group capital test:**
- `e2b.mts`: investment bank and company close in one month, and the swaps office owes $60,000 to $105,000. The first trial is the last close plus the month's income of bank, parent and subsidiaries, to the cent. The second differs from the first by exactly the second desk's fee, interest, trading, costs and payout, and by its own risk weight, in four months of four.
- It equals the same trial run again once every desk has closed. Weights by hand: general obligations 20%, revenue 50%, corporate 100%.
- `e4.mts`: with a least ratio between the two trials the first desk keeps its bonds and the second is cleared. With one above both the first is cleared and the second then passes. No closing got through that should not have.
- One cent added to the swaps office's or the company's unpaid bill stops the trial. A true imbalance is not hidden.
- `e3.mts`: 16 lines in one group (agency, mortgages, servicing, SBA, cards, trust, wealth, leasing and the rest, with these three, swaps and securitization). 118 of 118 trials tie to the cent, and every subsidiary's weights agree.
- A group without this stage's desks: `groupStands` and `awaiting` have one caller, a capital markets subsidiary's closing. No effect.

## Verdict by item
| Item | Verdict | Basis |
|---|---|---|
| A1 | Pass | Registration filed alike for both entities, no FHC asked; launched and played for each |
| A2 | Pass | `permits` at the order and at the lock; settlement honours what was signed |
| A3 | Pass | Separate lists, generators and cases; three lines suspended, converted and closed apart in play |
| A4 | Pass | Journal read; subsidiaries' closings tied in every trial; the stage's hand-journal tests pass |
| A5 | Pass | Accounts, federal base, carry and gross-up read; the stage's tests pass |
| B1 | Pass | Gates read; loss of standing and suspension met in play |
| B2 | Pass | Bonds, shares, placements and sales closed and fallen through in play |
| B3 | Pass | `netCapital` read; boundary tests pass |
| B4, B5 | Pass | By reading and the stage's tests; no client served twice in 470 months |
| C1 | Pass | Read; recessions in play |
| C2 | Pass | One set of positions read by tax, capital, trading test, rate positions and EVE; 19 issuer failures in play |
| C3 | Pass | Read; the stage's tests pass |
| C4 | Pass, code only | Read; the study's figures are the other reviewer's |
| D1 | Pass, with findings 1 and 2 | Strict config, registered families, selectors |
| D2 | Pass | Subsidiaries before the month's entity orders, bank after |
| D3 | Pass | Build and partner played, conversion on all three lines; lift-out by the tests, buy refused by reading |
| D4 | Pass | Runoffs, completion and 8 payments home from both kinds of subsidiary |
| D5 | Pass | Group figures by hand to the cent, above |
| D6 | Pass | Bounds open at zero; the engine works every signature again at each load |
| D7 | Pass | Worker's forecast the same as the game's; no change to the game |
| D8 | Pass | Below, and nine fields altered in two old closes each, 18 of 18 refused |
| E1 | Pass | Invariants on throughout; no forbidden math or clock in the 30 files |
| E2 | Pass | `save`, `economy-game` and `syndication-reconciliation` tests pass; same net income as the base on an idle group over 84 months. Supplied-data hashes are the coordinator's |
| E3, E4 | Not mine | The 38 examples were not run; inherited tests I ran pass |
| E5, E6 | Pass | A position is made only from a signed issue; 1350 is in the 5% test |
| E7, E8 | Pass | No loan is traded; nothing reserved was decided |

## Measured
- **Random play** (`play.mts`; logs of B, C and D kept, A ran first, on lower rates of asking, and its figures are from its output): 470 bank-months, four seeds. Three lines, ID 27, a swaps office and a syndications desk; every invariant on; save, reload, packet and twin every month; the worker's forecast every fifth. Rates of asking and of failure were raised.
  The investment bank bought about $967M in 191 deals and worked 40 months as a partner. Nine conversions, renewals on all three lines, runoffs, 8 payments home. 513 trials of the group, 0 out by a cent. The only stops were item 35, and earlier ones of my own making (ratings changed by hand before a save).
  Swap tickets were written into the last seed but its office never opened, so no client swap was signed beside these desks. None of the 513 trials refused a closing; refusals were shown in `e4.mts` instead.
- **Mutations** (`mutate.py`): 22 in changed code. 15 caught, 7 passed. Two of the 7 change nothing: the group's minimum is also in `plan.deficient`, and altered terms are also caught by another check (`c1.mts` still 255 of 255). The other five are findings 1 and 2.
- **Tests**, clean copy: the stage's 13 sim files, 181 of 181; ten inherited files (save, economy game, syndications, entities, securitization, swaps, dealer and policies), 175 of 175.
- **Idle month**, four turns about on a shared machine: base 22.4, 24.6, 25.1, 25.4 ms; candidate 21.9, 25.7, 23.6, 23.3. A 12-month forecast: 81, 91, 98, 87 against 83, 81, 85, 83. No cost seen.

## Not done
The 38 examples, typecheck, lint, W13, `pnpm verify`, browser tests, any game on the supplied data.
