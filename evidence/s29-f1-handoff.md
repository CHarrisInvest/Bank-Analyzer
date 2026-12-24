# Correction round 1 on unit A — handoff (Stage 29, ID 31)

Tree: `side/r29f` (unit A as reviewed plus this round; nothing committed or staged). Patch against `side/r29a`: `s29/f1/f1.patch`. No config figure, inherited test, pin, save version, `CLAUDE.md` or `.claude/` touched.

## The points
| Order | What changed | Test (new file `packages/sim/test/insurer-first-months.test.ts`, 27) |
|---|---|---|
| 1. End signed the month after the setup | `invalidInsurers`: a first close at its end has nobody in it, which is what the lock writes. Nobody had started, so no severance; the company is wound down that month. An end must now also lie after the setup was paid | Build and Lift-out by runoff and conversion, Partner by runoff (a partner has no conversion), in months 1, 2 and 3: packet, reload, twin, the cents of the end, the money sent home. Eight altered saves refused, among them an end dated on the setup |
| 2. Capital signed in time | An open company's payment is judged by the balance it leaves, the small requirement its own cash adds included. Any other order is judged as before | Bills leave it one cent short, at and one cent over the minimum: all settle and it stays open. Payment leaving it one cent short: refused; at and one over: settles, open. Too small to cure: refused with its own words, parent's cash untouched, vote withdrawn, suspended; then any sum is taken, a restart is refused while short, and only the player's restart opens it. A curing payment is still refused if the holding company's standing is lost |
| 3. Finding 7 | Nothing in the code | Hiring freeze (officers stay, the wait starts when it is lifted, saves load); license in its last month (no first capital, no setup; a company at work may have money); license that runs out before the state's review or the opening (refused at odds 0; expired) |
| 4. Finding 8 | Not refused: the save cannot prove it | See below |
| 5. Finding 3 | The guidance names the first payment and the least equity for the terms chosen: $5.5M and $55.0M for the example's Build, $5.4M and $54.0M for Lift-out, $5.1M and $51.0M with a partner; more under a board confidence of 65; that it is the board's rule and no condition of the license. Computed from config; nothing said for a purchase | The words, and the board itself at that equity, a dollar under it and at confidence 64 |

**Finding 8.** `finding` is true when the review was off, a bill unpaid, a compliance program under its standard, or an incident struck, as of that month's lock. The save proves the first two and they are checked. It keeps today's `compliance.strength` only and the last month's `incidents.tail` only, no history of either, so a past true cannot be shown false (nor the last one: strength moves within the month). In a runoff it decides nothing. The other course is a new saved field that serves only this check.

## "A late rescue fails", and why this is not one
- 9.P1 row 3 (log 24 §7) sends to 06, 10, 17. Its test (`entity-books.test.ts`, "refuses a late rescue even with cash at a subsidiary") orders money home after the bank's failure is determined: order refused, settlement throws, books unchanged. The rule: money does not undo what a close has already determined.
- `settle.ts`, comment over `settleEntities`: what is due is served first, then the optional batch after a funded trial, with no financing implied when it is refused. `safe` asks this of the bank and the group before the money. Neither is changed.
- Here nothing has been determined. The last close found the company whole; the order was signed on it, voted and paid from settled parent cash; only the month's bills, booked before 11a, had been taken. Once a close does find it short the old rule holds: money alone reopens nothing.

## Decision taken, for the coordinator to confirm
A payment too small to cure is **refused**, as I read "decide by the balance the payment leaves". The other course is to let it settle and the close suspend the company. The investment bank does that today (`f1/late.log`: $100,000 settled, then suspended). To switch, drop the `capitalize` line in `capitalBar` and do not ask `insurerBars` in settle.ts of a `capitalize` (the reviewer's trial repair). A month later, suspended, any sum is taken either way (9.29.10); 9.29.10 should say so in the log.

## Lines changed in shared files
| File | Change |
|---|---|
| `src/businesses/settle.ts`, `permitted`, insurer clause | `insurerBars(c,s,b).length` → `insurerBars(c,s,b,o.action==='capitalize'?o.amount:0).length`. One line |
| `src/businesses/selectors.ts` | new `firstPayment` just before `insurerView`; `guidance: INSURER` → `guidance: INSURER + firstPayment(c, b)` |
| `src/businesses/insurer.ts` | new `standingWith` before `insurerBars`; `insurerBars` gains `paid=0` and reads it; `capitalBar` two comment lines and one line for `capitalize`; `invalidInsurers`: `d.exit<=child.since` → `d.exit<=(d.paid??child.since)`, and the line of `gone` with its comment |
| `test/insurer-first-months.test.ts` | new |
Landing: `git merge-file <main file> side/r29a/<file> side/r29f/<file>` for the three. Tried on copies of the main tree at 14:15: no conflict, sim typecheck 0, all 27 new tests pass there. Unit B already holds the same line of `gone`, so plain `patch` rejects that hunk; the merge does not. Unit B's own tests were not run on the merged copy.

## The same fault in the other lines (nothing changed)
- End in months 1 to 3 after the setup, with packet, save and four months on (`f1/lines.log`, `lines2.log`): muni department and company, investment bank, customer swaps, syndications, securitization, equipment, agency, broker-dealer, private banking, adviser, networking. None fails. In `lines.log` the agency and wealth rows ran on the wrong engine; `lines2.log` replaces them.
- Capital against the month's bills: none found. The two broker-dealers measure equity as last closed, so an open month's costs do not count against them at 11a (`f1/late2.log`). The other lines have no minimum of their own.

## Checks
| Check | Exit and result |
|---|---|
| Insurer tests: config, authority, capital, guards, first-months | 0; all pass (`v4`, `v5`) |
| entity-books, business-authority, organization, holding-capital; capital-markets-authority, investment-bank-authority | 0; 89 and 38 pass on the final code (`v6`, `v7`) |
| desk-orders | 0 on the final code (`v5`). An earlier run, at a machine load near 11, had one test stopped at the unchanged 20-second limit (`v2`) |
| eslint on the changed files; every package's typecheck | 0; 0 (`types2.log`) |
| Broken lines in an experiment copy (`mut.log`, `mut2.log`) | 18 runs, 17 killed. Both faults put back as reviewed: killed. One lived: not checking the number of officers in a first close. The cost check and the ledger's payroll cover it |
| Random play from the first months (`play.mts`) | 263 bank-months in 38 companies, five seeds, then 61 in 9 on the final code. Invariants, save and reload monthly, two orders on a copy, packets, and each payment against its own sum. No fault. Seed 1's log was printed, not kept |
| Pairs in the first month (`pairs.mts`) | 57 accepted pairs, three companies, no fault. Run before the last small edit (`standingWith`) |
Not run: the full Vitest, the 39 examples, the golden hashes. Only the insurer's paths changed.

## For the coordinator: words for STATUS, log and owner
- **9.29.7 (finding 3), to the owner.** One payment of the minimum and the setup meets the board's limit of a tenth of equity: no group under about $51M of equity (partner, $100,000 setup) or $55M ($500,000 setup) can form an insurer; at confidence 60 about $68M and $73M. It follows from two settled rules and is not a legal gate. The other course: instalments under a pending license.
- **9.29.1 and O3 (finding 4), to the owner.** The one hard floor is the greater of the authorized control level and the $5M minimum surplus. For a small book the $5M is the whole floor and the whole deduction from the group's capital. The owner was told the authorized level "is the only hard limit".
- **9.29.13 (finding 5), the owner's word before unit D's stress.** While the holding company's standing is lost no capital goes in, in runoff too. From unit B on that leaves people covered without support.
- **9.29.4 and O1 (finding 6), the owner's source check.** Add the order of the deductions: here after the 25% thresholds for servicing rights and timing tax assets; the rule, as recalled, takes it before, about $1.2M in the review's example.
- **A5 and D2 (finding 9).** License and plan filings ($50,000) are the bank's, as for every line: "the bank is identical with and without" holds from the license on.
