# Stage 28, review rY3 (integration boundaries and the final verdict on the whole stage): FAIL

One blocking finding, D8, found by rY1 and reproduced by me with a script of my own. It is one condition and a test. Everything else in the stage passes.
Candidate: tree 151e5e55 over 5baa4604, 78 changed files, the same hashes at my start and end (`rY3/start.sha`). Nothing in the repository was edited.
I worked in `rY3/tree` and `rY3/inst`, source copies with their own offline installs. No link under the main `node_modules` points into the scratch folder.
Order: brief, checklist, lessons and owner's files; the earlier reports; the diff; my scenarios; then `rY2-report.md` and `rY1-report.md`, each when it came.

## Blocking
**F1 (rY1's F1), D8. A save that holds a merchant renewal beside a waiting runoff now loads, and the game then stops.** `businesses/merchant.ts:100-102` (`badOrder`), used at `service-validation.ts:137`.
- `rY3/p/f1.mts`, a renewal written into a save beside an accepted runoff, and beside an accepted conversion:

| | Runoff | Conversion |
|---|---|---|
| Given to the live game | refused | refused |
| Save on the base (`base28`) | refused on loading | refused on loading |
| Save on the candidate | **loads, then stops at month 14**, "Invalid subsidiary books, authority or settlement" | **the same** |
| Save with rY1's mend | refused on loading | refused on loading |

- Why blocking: D8 asks that altered books be refused. Round 3 removed a guard that worked, and what gets through ends the game.
- What it is not: no order the candidate accepts leads there, no figure is wrong, and catalog 32 and 33 are untouched. The only unaltered files that hold the pair come from uncommitted builds of this stage.
- Mend: `d.merchant.action==='renew'&&b.pending==='runoff'||badOrder(...)`. I applied it in `rY3/inst`: `desk-orders` and `merchant` pass, 53 of 53. It needs a test for the runoff and one for the conversion.
- Lands before the commit. The third round is used, so how it lands is the coordinator's and the owner's to settle.

## Non-blocking
1. **The reason given for a weaker check does not hold.** STATUS 30 ("So that earlier saves still load"), the comment in `validation.ts` ("An earlier build filed three of the lines with the first date, and those applications still load"), and `desk-orders.test.ts`, which holds it with `not.toThrow()`.
   Every committed build writes save version 110 or older, and `save.ts:353` refuses those by number. Only uncommitted builds of this stage wrote 111. So the clause protects no player's save, and it lets one altered back to the first date through on swaps, syndications and trusts.
   Effect: that partner's agreement ends sooner; no book is wrong. The base had no such check at all. Drop the clause, so that the four lines are held alike, or correct the sentences. Best with F1.
2. **The two halves of round 3 disagree on one word.** 9.28.39 calls `allocate` in `profit.ts` "unchanged"; 9.28.40 and the diff change it (no overhead for a weight under zero). Who is charged is indeed unchanged. Say that. Elsewhere the halves agree: the study tests and the example's figures hold on the joined code.
3. **The owner's word on the inherited faults is not in the shipped records.** STATUS quotes only "Proceed with round three", and the log hangs the repairs on it. The sentence that allows them stands in `fix3-faults.md` alone.
   Trusts and merchant services were added because they had the same kinds of fault, by the coordinator's order. README puts all four lines "on the owner's word". Quote the sentence, and say that those two were taken by default.
4. **Small gaps in the records.** STATUS 30 cites 9.28.41 for both merchant and trust repairs, but that row records only the pair that is refused. README's test command leaves out `desk-orders`. The log's rows on random play and on breaking the code leave out round 3 (831 bank-months; 41 and 12 breaks).
5. **rY1's F2 and F3**: guards without a test, and a trust's saved renewal that is not checked. Stage 34; F3 belongs with STATUS 37. **rY2's 1, 2, 4, 5 and 6**: as rY2 places them.
   **rY2's 3 is closed** by the joined tree: without `receipts: prior.receipts`, four tests of `capital-markets-together` fail.

## Coverage
| Files | Carried by |
|---|---|
| 42 of config, catalog, tests, tools and records, and `capital-markets-edges.test.ts` | rY2 in full. The last text of round 3 in README, log, decisions and STATUS, and the new cases of `-authority` and `-together`: me |
| 30 of the engine | rX1 every line before round 3; round 3's changes rY1 and me |
| `swaps`, `syndications`, `merchant`, `service`, `desk-orders.test.ts` | rY1 and me |

No changed file and no checklist row is left without a review. Not carried by rY1 or rY2 and done by me: types and lint on the joined tree, the default path, the scope, the scenarios below, and earlier findings.

## Boundaries
**`p/all.mts`: nine lines and a second municipal company in one group**, in county markets with a moving economy. Department, company, investment bank, catalog 27's dealer, syndications, swaps office, mortgages, servicing, securitization.
Three games, 30, 36 and 36 months. The company's agreement is renewed, then it becomes a partner's; the investment bank and the department run off; $5.8M and $29.0M (first game), and $5.9M and $27.7M (third), went home whole.
Entity orders settled while the swaps office owed and while the bank kept a trust's rights. The second game's extra capital for the office was refused throughout, by the script's own amount, so nothing went home there.

**`p/swaps.mts`: client swaps signed beside these desks**, which rX1 had not reached: 7 to 16 pairs held at the end of games of 30 to 36 months. In the longest the investment bank is renewed, converted, funded and works as a partner.

Every month, from raw ledgers: 3,648 ties in the three large games and 2,602 in three of the others, 0 out. (My first run counted other comprehensive income as income; that tie was mended and the game played again.)

| Boundary | Tied |
|---|---|
| Engine, statements, management accounts | Lines add up to net income for the group and for each entity, by revenue and by risk weight; also quarter, year to date and trailing at quarter ends |
| This stage's accounts | 1350, 7188, 7189, 4227 + 4228 over all entities equal the desks' closes |
| Bank and group capital | My own weights of 20%, 50%, 100% and 300% |
| Tax | State base less federal base equals the exempt coupons |
| One owner | No client signed twice; the agent's fees and catalog 27 apart |
| Save, packet, worker | The same hash, the same next month, the same forecast; rate risk the same from a packet; forecasts change nothing |
| Forecast against the game | Where a desk drew nothing, 15 desk-months, eleven figures each: no difference |

**Default path** (`p/idle.mts`, every function of the new engine files counted, 24 months with saves, packets, forecasts and views). Alone: `exemptPar` of an empty list, and `invalidUnderwriting`, which returns at once. With a holding company also `childInventory`, empty. Nothing else runs, no generator is drawn, no key is added to the state.
**Pins:** the four golden hashes pass, with every older one; `pins.ts` equals `supplied-1.log`. That game was played before rounds 2 and 3, so the chain must confirm it.
**Scope:** no `.claude`, `CLAUDE.md`, workflow, budget, timeout, snapshot, app or lock file changed. No stub, TODO or placeholder. Outside Stage 28 only the FHC standing, the advance check and the inherited repairs, with point 3 above.

## Earlier findings
| Report | Where each ended |
|---|---|
| rA | F1, F2, N1, N2, N4, N5, N6 mended. N3: 9.28.33. N7: STATUS 30, mended in round 3. N8: 9.28.30. N9: records written |
| rA2 | 1: STATUS 30, mended. 2: STATUS 34. 3: done in unit B. 4: 9.28.33, 9.28.30, 9.28.28, records |
| rB | 1, 2: tests. 3: text. 4, 5: STATUS 33 |
| rC | 1, 2: README, log. 3: 9.28.29. 4, 6: tests. 5: STATUS 34. 7: mended with a test. 8: STATUS 6 |
| rW1 | 1: mended, now `agreedUntil`. 2: four tests. 3: `awaiting`. 4: STATUS 13. 5, 6: nothing to do |
| rW2 | F1: closed after rX2's F1. F2, F3, F4, F6: text. F5: rows left to the coordinator |
| rX1 | 1: tests one and five months after the sale. 2: `-edges`. 3: STATUS 35, mended. 4: `awaiting` holds before and after the trusts close |
| rX2 | F1: records, 9.28.39, columns. F2: as rX1's 1. F3: `-edges` and `-authority` |

Carried in STATUS with reason, place and closure: 31 to 34, 37, and the additions to 6, 8, 13, 26 and 28. Items 30, 35 and 36 are closed and the faults they name are mended; F1 above came in with the merchant part of item 30.

## Verdict by row, over the combined evidence
| Row | Verdict | Evidence |
|---|---|---|
| A1, A2, A3 | Pass | rA2, rX1, rY1 (A3), rY2; stage tests |
| A4, A5 | Pass | rA2, rW1 by hand; accounts and tax base tied here |
| B1, B2, B3 | Pass | rB by hand, rX1, rY1 (B3) |
| B4, B5 | Pass | rB's twins; one owner tied here |
| C1, C2, C3 | Pass | rC, rW1; weights tied here |
| C4 | Pass | rY2 rebuilt every count and base case of both lines on all three bases |
| D1, D2, D3 | Pass | rY1, rY2; conversion and entity orders here |
| D4 | Pass | Runoffs and money home here |
| D5 | Pass | The ties above |
| D6 | Pass | rW1, rY1 |
| D7 | Pass | Worker and forecast against the game here |
| **D8** | **Fail** | **F1.** Otherwise save, reload, packet and continuation hold everywhere |
| E1 | Pass | Invariants on throughout; lint 0; no forbidden math or clock |
| E2 | Pass | Golden hashes and pins; the supplied-data game is the chain's |
| E3 | Pass | Run by me and by rY1: 38 exit 0, 33 byte for byte, five add only zero rows |
| E4 | Pass | Five inherited test files read: old hashes kept, nothing weakened |
| E5, E6, E7 | Pass | rB's soak, rA's cent test, rX1 |
| E8 | Pass | 9.28.4 and 9.28.38 are the owner's; see point 3 |
| F | Pass | Items carried with their destinations |
| G | Coordinator | W13, chain, CI, final result |

## Runs
| Check | Result |
|---|---|
| Vitest: the stage's files, desk orders, profit, both pin files, reconciliation, treasury policies | 21 files, 316 of 316 |
| Full Vitest on this tree | rY1: 3,772 of 3,772. Not repeated by me |
| Typecheck, every package; eslint on `packages`, `apps/web/src`, `tools` | 0; 0 |
| Lines broken on purpose in round 3's code | 5 of 5 caught: `receipts`, the trusts' condition, the order's trial, the trust's renewed date, the bound on Treasury's row |

For the 38 examples two needed the built data, which my copy lacked at first; run again with it, both exit 0.
Merchant services were not in my scenarios, so F1 is rY1's find. I took part of my scripts' set-up from the repository's own example files and from rX1's and u0's scripts.
Not done: W13, the chain, browser tests, any game on the supplied data, law against a source.

## Final verdict: FAIL
On F1 alone. To pass: the condition in `service-validation.ts`, its two tests, and a fresh check of that change. Points 1 to 4 are best mended in the same pass.
