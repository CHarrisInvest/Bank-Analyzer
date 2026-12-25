# m: Stage 32 (Processing) laid on Stage 31's present version
Copy: `side/m32` (7bb1b891 with Stage 31 joined and `side/s32.patch`). Save 115, rules 58. No account, no pin and no figure of the shipped config changed. Nothing committed or staged; the records are untouched.

## 1. How it was joined (`s32/merge.py`: 43 marks, 17 files)
| Where they met | What stands |
|---|---|
| config `index`, `bank`, `authority`; `health`, `agency-license`, `month/parts`, `month/business`, `loop`, `decisions/index`, `bin/run.ts` | 29's, 30's and 31's entries, then this stage's, each on a line of its own |
| `validation`, `lifecycle` | `dataServices` in the look-up of an offer and in the rule of one case a line; its exit after the title company's |
| `books`, `entity-validation` | what a processor owes, its charge and claim beside `owedAt`, corporations and insurers. The register of loans starts with its claims, and 30's `pledged` stays |
| `profit` | the bank's row, the company's row, the check and the claim, each after 31's block |
| `settle` | `homeward` names five lines; `runoffFunding` asks `servicesSupport` after the title company's; the desk opens after its |
| `selectors` | `available` takes off its debts beside 31's; its ceiling is its own rule (below), out of the shared chain |
Steps of the month: lock and clearing where they were, bills after the title company's files, costs last, and its charge settled first at 11a, before any trial of the group.
The versions: 115 and 58, and the two version tests with one line each. **Golden hashes hold** (`save`; for `economy-game` see the checks); no `before…` body is needed.

## 2. What I looked for, found and mended
| Looked at | Found | Mended | Test |
|---|---|---|---|
| **Signed and refused later** (23): table of 7 states by 12 orders | Accepted, then nothing: a dividend over what the month's costs leave; a commitment without the cash; an advance while deposits are held, while behind, or when the month's own bills will not be covered; a contract or a step with no room, cash, people or capital, or on a desk about to stop; capital over what the parent has left after its own bills | Refused as signed: `servicesOrderBar` (in `permitted`, signing only) and `servicesConflict` (in `loop.ts`, after the whole patch), which works the coming month with the lock's own function. The lock keeps its own refusal | `data-services-orders`, "every state by every order" |
| Two orders that undo each other | Loan and a contract with a deposit; dividend and a step; a change of who decides | The later is refused, whichever it is | "orders of one month…" |
| One purse for several companies | Each order was judged alone, so a batch could ask the parent for more than it has | A batch with a processor in it is held to the parent's free cash in all. **A batch without one is as before** | `data-services-with-others`, to the cent |
| **Cure** | Capital signed while it was behind was refused at 11a if its own cash caught up that month | The order is judged by the close before it | "the cure of a stop" |
| **Cannot restart** | The board asked that the parent hold the $2,000,000 opening again | For a processor whose opening is paid the board asks for nothing more (`deliberate`, new last argument; no other line passes it) | the same |
| **Tax that waits** | It was not in the rule: clients pay a month late, or later, so tax could be due without cash and would have been paid with clients' deposits or below nothing | It waits, never touches deposits, counts as a debt that stops new clients, and its owner may bring it | "income tax" |
| A client's deposit | Given back in a wind-down or on a cancelled conversion while the company was short, it was paid like any bill: its tax and suppliers could take part of it | It goes back whole first; suppliers have the company's own cash (`costDataServices`) | "is part of what its owner may bring…" |
| **Altered tax record** | 23 fields of it could be changed and still load | `taxMoved`, 31's `invalidTax`, and every figure of the return held to its last one (`invalidReturn`). Only the tax rate still loads; it is worked out again before use | "income tax"; `probes/altered.mts` |
| A save written and refused | None in the table, the pairs and the play | | |
| **Table as a list of all states** (24) | The line reads none | | an office in PW is launched and opened |
| **Totals** (26) | It holds no loans, deposits of the bank or losses of the bank. Its bills and debts reach the statements by account | | `data-services-group`, 4 scopes by 4 spans |
| **Tests that pass for another reason** (25) | "No cash for it": a test of the arrears message passed for a deposit; one of the parent's purse would have passed for the board's limit | Both now fail for their own reason | |
| **Shared costs of the study** (22) | Measured on an idle desk of two | Below | `data-services-study` |

## 3. The study
Rule, written before the run: twelve months of a processor that serves the accounts on which the usual price breaks even (four clients, 126,100), with two steps and seven people, nobody converting, nobody idle. Two bases as the accounts are kept (9.32.27) and two more as if its own people and work weighed the bank's common costs too, with `wouldShare` of `bin/capital-markets.ts`. The bank there bears $27,500 a month beyond the charge by revenue and $24,500 by risk weight; the company would carry $182,800 and $162,700 more.
| Usual price and pace | Own costs | By revenue | By RWA | Would carry, revenue | Would carry, RWA |
|---|---|---|---|---|---|
| Break-even, accounts | 126,264 | 138,463 | 137,142 | 264,185 | 250,102 |
| Recovered in month | 74 | 78 | 77 | 110 | 104 |
| Deepest hole | $10.07M | $11.09M | $10.96M | $19.75M | $18.48M |

90 cases, the worksheet agrees with each. Bands kept: accounts 66 within and 24 above (all on the two new bases), 46 never recover in ten years (21 of the first three bases, as before). The band was drawn without such costs; it is not moved, and each miss says why. At this scale the business is about as large as the example's small bank, which is why the common costs weigh so much.

## 4. Probes for GitHub: `s32/probes/`
`play.txt` 183 lines: `pairs` from 13 states of its life, 80 seeds of `random` (20 in a moving economy, money and accounts reckoned again each month), `altered` over 5 states, `joint` (processor, title company, insurer and corporation in one group). `errors.json` 100, each `from` occurring once here. Every script tried as `play.txt` calls it, on small parts, `pairs` from every state: none bad.
**Known to load when altered, and harmless:** draws, the freeze, `stress`, the hours lent inside their bounds, a policy's mode, the tax rate, pay while nobody is on it, and `flows.agency…` on a subsidiary's record, which no line checks (inherited).

## 5. For the owner
- **None new that blocks.** 9.32.13 and 9.32.14 stand as put before; 14 is now refused as it is signed, so its wrong message is no longer seen for this line.
- Restart: the board's rule is lifted for this line alone. Other lines whose opening is dear (own dealer, insurer) still have it; whether it should go for all is the owner's or a later stage's.
- On the bank's gain (landing notes, B1): the bank bills time at the market's price and never more in all than it pays those people, so the gain is at most the difference on the hours lent: about $3,600 a month in the example ($13,778 billed for time that costs it $10,192), and nothing in the group's capital.
- Shared rule seen by reading, not played: the title company's bar takes the parent's free cash without its own bills of the month, so capital at that very limit would be accepted and then refused at 11a (this stage's was, and is mended). Stage 31's to judge.

## 6. Text for the records
- Row 9.32.31. A restart asks the parent for no cash for an opening already paid — ask it again, as every other line does.
- Row 9.32.32. Tax waits for cash and never takes clients' deposits, as for 29, 30 and 31 — pay it on its day from whatever is there.
- Row 9.32.33. An order that would come to nothing is refused as it is signed; the coming month is worked for it with clients paying on time and no outage — accept it and tell the player later.
- Row 9.32.34. The study gives the bank's common costs both as kept and as they would weigh if the company's people and work counted — as kept alone.
- README line as in `b1-handoff.md`. The example's signing case now says whether a contract without room is taken (`another: false`).
- STATUS: `servicesConflict` runs after every patch that touches entity orders, the desk, staffing or modes; a new use of a processor's cash belongs in the desk's `work`, or a dividend will overrun it.

## 7. Checks (`VITEST_MAX_WORKERS=2`; other sessions kept the machine at a load of 8 to 15 on 4 cores)
| Check | Result |
|---|---|
| Related tests in two halves, 25 files, 507 tests | The first run met time limits in 30 tests of both halves, and one bound of my own random test (orders accepted at least 6, now 4, since more is refused as it is signed). Run again with a longer limit: 109 of 109 of this stage; of the other files 104 of 108, the four again by the clock (they set limits of their own). Those four, by themselves: pass. No other kind of failure |
| **Golden hashes** (`save`, `economy-game`) | Hold. No re-pin |
| After the last edit of the engine: this stage's tests, config, `save`, the two version tests, entity books | 12 files, 223 of 223, with the usual limits. New files: `data-services-orders` 17 tests, `data-services-with-others` 4 |
| Typecheck of every package; eslint on every changed file | 0; 0 |
| Deliberate errors: the 25 new ones | All caught, each for its own reason. Five lived at first, two of them hidden by time limits that looked like a catch; each has a test now. The other 75 were not run again on this tree |
| `--processing-example` | exit 0, `s32/m-ex.json` |

Not run: whole suite, long play, the other examples. Of those I expect none to change but `--processing-example` (signing case, study).
`s32/mx` is an experiment copy and may be deleted.

**Time.** About 90 minutes, twice the aim. The joining took 10. The rest was the faults of section 2 (the rule at signing needed the lock's work split in two), and waiting: with other sessions' test runs on the machine, tests that take 5 seconds took 25 to 45, and what the clock had stopped had to be run again to tell it from a fault.

**Files changed beyond the joining:** `data-services.ts`, `data-services-economics.ts` (the free cash shown, the guidance), `settle.ts` (tax that waits, the bar at signing, `servicesSupport`), `lifecycle.ts` and `governance/consent.ts` (restart), `entity-validation.ts` (late tax), `selectors.ts` (ceiling), `loop.ts` (one line), `bin/data-services.ts` and `-study.ts`.
**For Stage 31's corrections to come:** in `profit.ts` this stage has one block in `capture` for the bank's row, one for the company's, one in the check and `servicesBills` in the claim, each right after 31's own; `month/business.ts` holds only the joined steps.
**A slip:** near the end I ran `git add -N` in this copy, which writes to its index, against your order. I took out those 33 entries and nothing else (`git restore --staged`); the index has no difference from the commit again, no file changed, and the main checkout's index was not touched.
