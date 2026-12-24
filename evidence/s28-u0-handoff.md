# Correction round 3, part 2 — inherited faults

Work in `/tmp/claude-0/s/672673455311/scratchpad/side/u0`. Nothing committed. Nothing written to `/home/user/Bank-Analyzer`, `docs/spec` or `denovo/README.md`.
Patch: `s28/u0-src.diff` (nine engine files, two of this stage's test files changed, one new test file). A dry run of `patch -p1` applies to the main checkout, where part 1 has meanwhile changed `bin/capital-markets.ts`, `bin/investment-bank.ts` and `capital-markets-study.test.ts`; none of those is in the patch. Scripts and logs in `s28/u0/`.
No config, version, pin or inherited test touched.

## The faults
All reproduced on `base28` first (`u0/base-repro.log`, `trust-base.log`, `merchant-base.log`), then run again on the repair (`u0/new-repro.log`).

| Fault | Cause | Repair | Test |
|---|---|---|---|
| 30a. Save or packet refused after a desk's order and then a runoff, conversion or restart: swaps (bank, office), syndications | The load ran the whole submission again, with its rule that no instruction waits | `acceptable` in `swaps.ts` and `syndications.ts`, as in `capital-markets.ts`: every rule of the order; only the submission also asks that nothing waits | `desk-orders.test.ts`: every order × runoff, conversion, restart, offer, in both sequences; with money orders at the office; altered saves still refused |
| 30b. A renewal is lost at conversion: swaps (bank, office), syndications | The application copied the terms as first signed | One rule for all four lines that renew at the desk: `agreedUntil` in `lifecycle.ts`. It replaces `clearingExpiry` (gone from `capital-markets.ts`) | Same file: renewed months before, and in the month of the conversion; the partner's desk opens with the date |
| 35. An entity order stops the game while the swaps office owes, or while the bank keeps a trust's servicing rights | The trial closes the group before those desks have closed | `awaiting` around the draft in `settleEntities` | `capital-markets-together.test.ts`: money for the owing office itself (its arrears are gone a month later), for two other subsidiaries, a bank department's payment, and two orders with rights kept, one and five months after the sale |
| 36. An office owing for years makes saves refuse to load (base: month 100) | Its negative equity is a negative asset of the bank; Treasury's row carries the bank's remaining weight and fell under zero | `managementProblem` lets that one row fall under zero, by no more than the bank's own subsidiaries owe above what they have. `allocate` gives no share of overhead for a weight under zero | Same as the first: ten years, more than four of them below zero, the load's checks every month and a real load each year, both allocations tie, altered figures refused |

rX1's notes: `awaiting` now leaves a trust desk alone once it has closed its month, so its place in the month no longer matters. `groupStands` is tested before and after `settleTrusts`, with rights in what was placed and in what was remitted.
rX2 F2: the servicing-rights test plays at one and at five months. F3: in `capital-markets-authority.test.ts`.

## The same four kinds elsewhere
| Line | Found | Done |
|---|---|---|
| Trusts (24) | 30b: desk renewed to 120, partner refused in month 31 | `agreedUntil`, tested |
| Merchant (23), restart after a renewal; runoff after a reconciliation | 30a: save and packet refused | `badOrder` no longer asks whether an instruction waits; `editServices` does. Tested |
| Merchant, conversion after a renewal | Worse: **the game stops** at the month's end | Refused at submission, as a runoff after a renewal already was; an upgrade too. Tested |
| Any other subsidiary of the bank with negative equity (leasing, merchant, trust office, advisory) | 36 | The same repair covers it; only the swaps office is tested |
| Mortgages, servicing, SBA, both leasing lines | None: 15 pairs of a policy order and an instruction played (`others.log`) | — |
| Programs, NDFI, ABL, warehouse, correspondent, agency, wealth, cards | None, **by reading only**: their submissions run the load's check again, or their terms cannot be renewed at the desk | — |

**Found, of another kind, not mended.** A trust mandate that runs out before the player renews a spent consent stops the game: file with `expires: 11`, consent spent in month 9, renew it in month 11 ("Invalid business mandate, review or effective date"; `u0/late.mts`, on the base). `validation.ts` tests the arranger's date against `expected.earliest` alone, where swaps and syndications use the later of that and the consent. Swaps and syndications pass. One expression would mend it.

## Saves of the build before
- 240 saves written by the main checkout's engine (112 of random play, 128 of conversions on four lines that lost the renewal) load in the repair, and each plays the next month to the same hash (`compat.mts`).
- For that, an application of swaps, syndications or trusts may still carry the first date. So a save altered to that date is not caught on these three lines.

## Text for the records
**STATUS 30.** Closed in Stage 28's correction round 3. A save or packet made after a desk's order and a runoff, conversion or restart in the same month loads, and a conversion files the agreement with the date the desk renewed it to (`acceptable` in `swaps.ts` and `syndications.ts`, `agreedUntil` in `lifecycle.ts`). The trust desk lost its renewals too, and the merchant desk had the first fault; both are mended. Tests: `desk-orders.test.ts`.
**STATUS 35.** Closed in the same round: the trial of an entity order uses `awaiting`, which holds before and after the trusts have closed. An order that funds the owing swaps office goes through. Tests: `capital-markets-together.test.ts`.
**STATUS 36.** Closed in the same round: Treasury's weight in the management accounts may fall under zero by what the bank's subsidiaries owe above what they have, and no other row's may. Tests: `desk-orders.test.ts`, ten years.
**New STATUS item.** The late trust consent above. Safe: no screen files a trust mandate before Stage 35. Stage 34. Closed by the expression swaps use, with a test.
**Handoff bullet** in STATUS that names `clearingExpiry`: now `agreedUntil` in `lifecycle.ts`, for four lines.
**Decision rows, taken by default**
- A bank subsidiary that owes more than it has lowers the bank's risk-weighted assets by the difference, as before; the management accounts show it on Treasury's row and give that row no overhead for it. Other course: hold the bank's other assets at zero in `bank/capital.ts`, which changes reported capital and refuses saves that load today. `managementProblem`, `allocate` in `profit.ts`.
- A processor's renewal and a conversion or upgrade of the same desk cannot be signed in one month, as with a runoff. Other course: let the instruction drop the renewal. `submitBusiness` in `lifecycle.ts`.


## Checks on the final code
| Check | Result |
|---|---|
| eslint `packages`, `apps/web/src`, `tools`; `pnpm typecheck`, every package | 0, 0 |
| Full Vitest in two shards side by side | 1,957 + 1,808 = 3,765 passed, none failed or skipped: the 3,725 before and 40 new. Afterwards one test value was changed (a tier in `desk-orders`), and that file, lint and types were run again: 32 passed |
| Golden hashes | Both pin files pass unchanged |
| 38 examples against `cli-base` (`u0/cli`, `cmp.py`) | 38 exit 0; 33 byte for byte; abl, brokerage, correspondent, ndfi and warehouse add only zero rows |
| Random play (`u0/random.mts`, `play-*.log`) | 831 bank-months, eleven seeds, no fault. Swaps, trusts and syndications at bank and offices, merchant, municipal company, leasing, mortgages, servicing, entity orders. Every month: save, reload, packet, twin; every third the worker's forecast. An entity order waited in 63 months in which the office owed and in 30 with rights kept |
| The same script on the main checkout | Three seeds of three stop, at the faults above (`old-stop.log`) |
| Breaking lines on purpose (`mutate.py`, in a copy) | 41 of 41 caught. Two were missed at first and got a test |

Limits
- Random play sets the examiners' ratings each month and switches an interruption on by hand; two of its banks failed on their own. 90 of the 831 months ran after `awaiting` got its last condition.
- `desk-orders.test.ts` takes 125 s with one worker; its longest test 8.6 s in the full run.
- Not run: W13, browser tests, `pnpm verify`, any game on the supplied data.
