# n: Stage 34 joined. Handoff, 26 December 2026

Work tree `side/w34n`, the same as your snapshot `s34/tree-n1`. It is part 1 as committed (`s34/tree-p1e`) with U3/U7, U5, U6 with its last commit, and U4 with its last commit laid on. Nothing committed or staged. The main tree was not touched; I ran one `git fetch` in the shared repository.
**To repeat it:** `python3 s34/n/join.py` then `python3 s34/n/lay.py`. The first lays every part's own difference on `tree-p1e` file by file, names each conflict and settles it by the rules written at its end; the second brings `side/w34n` to the result. A changed base or part needs only its name there.

## What was in conflict, and how it was settled
| File | Settled |
|---|---|
| `businesses/community-validation.ts` | Both imports: U6's `due`, U4's `handedTo` |
| `game/month/business.ts` | Stage 33's `check` and `close` (a stop that lasts into the month to come), and U4's `quote` (an advance costs the rate it was signed at) |
| `shocks/{companies,selectors,suppliers,shocks-validation}.ts` | U4's last commit was written on an older Stage 33. Its rule (a swap dealer fails once) stands on Stage 33's newest: a line relies on a company from the month its opening is paid, and a company's appointments are read by month |
| 13 older tests | Figures of part 1 as committed |
| `data-services-study.test.ts` | The figure is part 1's, the shape U6's |

**A fault that only the join has, mended (it is in `tree-n1`).** Stage 33's newest check of a save draws the last months' failures again and refuses one that is missing. A swap dealer that had failed by its own line's draw, and that another line names too, would have been missed there, and **good saves refused**. The check now leaves out a dealer the swap line had seen fail by then. Held by `shocks-dealer`, and by an error of its own in the list, caught.
For the same newest rules I changed U4's new `shocks-dealer.test.ts`: its second line is opened as well as licensed; saves are asked for once all the months a load draws again had the test's odds; and in one case the month is found as `failing` does, but over fewer months, with a new swap signed when one runs out.

Also done: SAVE_VERSION 118, RULE_VERSION 61, the two assertions; the words of `shocks.json` (all that was missed is paid).

## Joined without a mark, and read
Every line a part added or took out was looked for in the joined source by script (`n/` holds it as run on the first join): none was lost but where a later part changed it again. The files that two or more parts changed, some forty, were read for this:
| Asked | Found |
|---|---|
| One rule written twice | None. `companyDebts` (part 1) is debts alone since U6, the allowance beside it; the risk weights take both, the leverage and tangible ratios the debts |
| Order of the month | U6's promise is settled after U4's entity orders, as before. New loans leave it its room |
| U4's purse against U6's promise and the treasury | Played (`n/promise.mts`): an order for a company of the bank's own took the cash, the draw was then paid on the lines. No draw waited beside any of the 8 orders that were accepted, lines open or shut. Played on the first join. The purse does not count a promise falling due: see the open points |
| U4's restart rules against Stage 33's stops | Each line's `wouldStop` asks `interrupted`, supplier and head office in it |
| Totals with leases (U5) | One list, `heldApart`, read by all; U6's allowance of companies is another thing and is not in it |
| Missed interest (U5) in U6's readers | None reads it. U6's servicer's year counts months, U5's fee on catching up stands beside it |
| U5's table of 42 lines | Reads the real `industry/businesses.json` now, and agrees |
| `sharedPool` | There is no such name in any part. The nearest is the platform the bank's desks share, in `allocate`: each company one user, as U6 wrote |

## Results here
- Types of every package and eslint on every changed file passed on the first join; after the new base and U4's last commit, types of `sim` alone were run again.
- 273 test files on the final tree but for nothing changed since: all pass but the moved figures of **`s34/older-tests.md`**, the two cases of `abl` told there, and three that met the 20 seconds on a loaded machine and passed alone.
- The long games' hashes stand as part 1 set them.
- Probes, `s34/probes-n/`: 332 errors, every `from` once; 123 runs; scripts carry their part's name. Two of part 1's errors follow lines U6 changed. I ran one error, my own.

## Open points
1. **The owner:** the 89 figures and one list in `older-tests.md`, and the new figures inside two tests that U5 and U6 had written.
2. **`abl`, two cases:** one needs its words and its scene changed for U4's rule, the other a scene with more capital.
3. **U4's rule on the bank's purse, for its review.** A bank under the board's floor on liquid assets at its last close is refused even a $100 opening, in 15 of the 17 months the test asks, though in one of them it would have settled. And in two months it is accepted and then fails, because customers drew the cash. Its handoff says the second; the first it does not.
4. The purse leaves out what the bank has promised that month. With its lines shut, an order could then make a draw wait. Not met in play. It was so before the stage.
5. **Records:** `docs/spec/07_lending_and_credit.md`, line 232, still says that loans that catch up "pay one month's interest".
6. `s34/n/` holds experiment copies (`ref-*`, `ref2-*`, `joined*`), which may be deleted.
