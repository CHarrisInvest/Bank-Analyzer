**Read from the foot: `merged-4.patch`, over Stage 30's `9254b0fd`, replaces all before it, and the three orders below are mended.**

# m2: Stage 31 (Title) moved onto Stage 30 after its round 2
Copy: `side/m31b`. Patch over Stage 30's tree `8c0194d9`: `s31/merged-2.patch`; resulting tree in `s31/tree-m2`. It replaces `merged.patch`. The joining of the other files is as in `m1-handoff.md`: outside the two files below and my own test the patch is word for word the old one. No commit, no staging, main tree untouched.

## The two files
| Place | What stands |
|---|---|
| `settle.ts`, imports | 30's line with `ownerBar`, then 31's |
| `settle.ts`, `runoffFunding` | 30's new line (any sum while suspended, in a runoff what is lacking), then `titleCompanySupport` |
| `selectors.ts`, imports | 30's `dividendRoom, earmarked`, then 31's three |
| `selectors.ts`, `unpaid` | 30's corporations, then `owedAt` for a title company at the end |
| `selectors.ts`, `available` and `community` | 30's |
| `selectors.ts`, `distributionCeiling` | 30's `dividendRoom` for a corporation; `titleCompany` beside dealer and insurer for all it has once wound down |

**For round 3:** in `settle.ts` Stage 31 has 9 small places, none in a line round 3 is likely to change but `runoffFunding` (`titleCompanySupport` is the line after the corporation's). In `entity-validation.ts` its names stand in the chains beside `community`. It touches none of `workouts`, `credit-views`, `material-views`, `community.ts`.

## Files that applied cleanly, read again
- `lifecycle.ts`: `mayRestart` for a corporation, then 31's own rule for a title company. Right.
- `community.ts`: `ownerBar` and `dividendRoom` ask about corporations alone and leave a title company to its own rules. The 15% is now asked of the whole batch before its first order; a batch with a title company's part in it still settles whole or not at all.
- **Readers Stage 30 had left itself out of** (`reporting.ts`, `game/views.ts`, `credit-views.ts`, `month/credit.ts`, `supervision.ts`, `assessments.ts`, policy, community view): all of them count loans, late loans, losses, allowance or promises to lend. A title company has none of these, so nothing of it is missing. What it has is cash, bills, mistakes, premiums held and tax; these stand on its ledger and reach the statements, group capital and management accounts by account. The two readers that are not by account, `available` and the ceiling, have it.

## The same questions put to the title company (Stage 31's, not mended; script `s31/m1/title-owner.mts`)
Stage 30's round 2 made the signature say what settlement does. For a title company it does not yet, in three cases. Each is told to the player, and no money moves.
1. A restart is accepted while something other than unpaid money or an incident would stop it again. Shown with its file reviews switched off: accepted, "restarted", and suspended in the same month. By the code the same goes for a weak compliance program. Stage 30's repair was to ask the lock's own test at the order.
2. An advance is accepted in the month after its first unpaid bill, when the lock is about to suspend it, and is then refused at settlement as "Authority unavailable".
3. A dividend a cent over the ceiling, or with nothing earned, is accepted when signed. By the code, settlement refuses it ("Trapped cash or deficit"); I did not play that one through. The signing rule is the shared one, not Stage 31's.

## My test, now on Stage 30's present rules
- While suspended each may be brought more than it lacks. One batch pays the bill and the waiting draw, and insurer, title company and corporation all open again in one month and stay open. In a runoff a cent over what is lacking refuses the batch whole.
- The view's ceiling is all each has left once wound down, title company and corporations alike.
- **Corrected:** the first version said it held the 15% limit, and did not. It asked for a sum the board refuses in any case, so it passed with the limit taken out at signing. It now fills the limit in two months and holds it to the cent.
- New: what the view calls available of a title company, checked each month against its ledger.

## Checks (`VITEST_MAX_WORKERS=2`)
| Check | Result |
|---|---|
| **Golden hashes** | **They hold with Stage 31 on top**: `save.test.ts`, `economy-game.test.ts` pass untouched |
| Related tests: 82 files, 975 tests (title company, community, tax, five of the insurer's, agency, save, economy-game, organization, reporting, entity books, profit, authority, catalog, capital markets beside, CRA, satisfaction, policies, holding capital, mortgage, servicing, the two version tests, all of config) | 0 failed |
| My own test after its last change | 4 passed |
| Typecheck of every package; sim again after the last change | 0 |
| eslint on every file of both stages (68) | 0 |
| Deliberate errors on the resolved lines (`s31/m1/errors2.json`), on the last version of the test | 5 of 5 caught; two of them lived until the test was corrected as above |

Not run, as ordered: whole suite, pairs, random play. Nor the two examples: `--community-example` changed in Stage 30's round 2, so compare it with that tree.

# Update: Stage 31's correction of its orders (`fix-2.patch`) laid on
**Patch over Stage 30's `8c0194d9`: `s31/merged-3.patch`, tree in `s31/tree-m3`.** It replaces the two before it.

It did not apply as text: four shared files have Stage 30's lines beside Stage 31's. Its changes were put in line by line; one place needed a decision.
| Place | What stands |
|---|---|
| `settle.ts` | `permitted(…, signing)`, asked by `submitEntities` alone. Bars in this order: `capitalBar` (insurer), `titleOrderBar` (signing only), `ownerBar` (corporation). Each returns nothing for another line's company |
| `selectors.ts`, the ceiling (decided by hand) | Corporation `dividendRoom`, then title company `dividendCeiling`, then the rest as they were. `titleCompany` is out of the old chain, as Stage 31 meant |
| `lifecycle.ts` | A corporation's `mayRestart`, then a title company's `wouldStop`; both are the lock's own test |
| `loop.ts` | `undoes` after both lines' own orders are in |

**Mixed batches.** Read and tested: a bar on one company refuses the batch whole, wherever its order stands, and leaves every other company's orders as they were.
**One thing to know:** `undoes` looks at the whole patch. A change of who decides staffing that would drop a title company's reviews beside its signed order is refused for all lines, though the player may have meant the corporation. By design of Stage 31, and told by the control's name.

**My test**, now five. The new one: a dividend over either ceiling refuses the batch in either place; one company about to be stopped for want of reviews has its advance refused while the other's is signed first or second and settles; the terms that would undo an order are refused beside it; the holding company's free cash bounds the title company's capital and not that of the bank's corporation.

## Probes for the joined tree: `s31/probes-joined/`
- Stage 31's nine files, `probe.mts` from the kit, `joint.mts` (the group of five: 25 orders in pairs from at work, leaving and short of cash; seeded play) and `market.mts`. Every script takes the tree's `denovo` first and names no path of this machine.
- `play.txt`: 201 lines (164 of Stage 31, 24 + 12 of `joint.mts`, 1 of `market.mts`). `errors.json`: 91 (69 of Stage 31, 22 for the joined lines); each `from` occurs once in this tree. Two of Stage 31's follow lines that moved.
- Each script tried once, on small parts: none bad. `freeze.mts` passed its first of several modes (45 games) and met my limit of 200 seconds: allow it more on GitHub. `altered.mts` lists only `history.frozen` and `history.cash`, the two limits already known.
- Stage 30's own probes are not in this folder.

## Checks
| Check | Result |
|---|---|
| 39 test files in two halves (all `title-company-*` with `-orders`, all `community-*`, tax credits, authority, profit, catalog, entity books, agency, insurer support, tax, authority and beside, save, economy-game, organization, policies, reporting, version tests, capital markets' exit, config of community and credits) | 754 passed, 0 failed. My own test, extended afterwards, 5 passed |
| **Golden hashes** | Hold. No re-pin |
| Typecheck of every package (sim again after the last edit); eslint on 69 files | 0; 0 |
| Deliberate errors: the three new ones and three whose lines moved | 6 of 6 caught; one lived until the test held the holding company's cash. The other 85 were not run again |
| `--title-example` | The same bytes as before the merge (ea082a8d…) |

Not run: whole suite, long play. `m1/copy3` is an experiment copy and may be deleted.

# Update: Stage 30's round 3
**Patch over Stage 30's `9254b0fd`: `s31/merged-4.patch`, tree `1b6ca306` (`s31/tree-m4`).** Work copy `side/m31b`; nothing committed or staged.

Eleven of its twelve files went on as they are. `insurer.ts` was put in by hand: Stage 30 replaced the comparison inside `invalidTax`, whose first line Stage 31 had changed so that others may call it. Both stand. Stage 31's own change is word for word what it was; only two of its tests grew.

## The questions
1. **A title company's tax record is checked on load.** `invalidTitleCompanies` calls the insurer's `invalidTax` for each company, on every load, packets included, and after every month. That function now calls the shared `taxMoved`, so the three lines use one comparison. It also covers more than a corporation's: tax may wait only where the last cent was taken, but for the title insurer's premiums and money its owner brought. Nothing was added to the engine, and `taxMoved` is not called a second time in `entity-validation.ts`.
   There was no test of it. `title-company-tax` now has two: seven altered records refused; and twenty months over a year's end, with tax due, late and to come back, saved, loaded and seen in a packet, none refused. Both ways of taking the check out fail the first.
2. **The totals hold with a title company present.** New in `title-company-with-community`: beside the bank's own community development desk, with late and part-drawn loans, over fourteen months, the summary, Credit quality, its rows by kind, late loans, drawn, Workouts, and the bank's and the group's statements all equal the ledger. The company's books hold no loan. `community-totals` itself passes too; its bank has no holding company, so no title company can stand in that scene.
3. **The 15%** with `fresh`: my test of the limit to the cent passes as it stood.

**Expected still:** the bound `least` on Treasury's row in `businesses/profit.ts`. Stage 31 has two blocks in that file (`capture`, `managementProblem`), neither on Treasury's row.

## Checks
| Check | Result |
|---|---|
| 49 test files in two halves (those of the update before, with workouts, material loans, credit, and the insurer's ends and guards) | 957 tests: 951 passed, **6 met the time limit** (five of 20 seconds, one of 30) while I ran the deliberate errors, the types and eslint beside them. No other kind of failure. Those four files again by themselves: 83 passed, the slowest test 12 seconds |
| **Golden hashes** (`save`, `economy-game`) | Hold. No re-pin |
| Typecheck of every package; eslint on 71 files | 0; 0 |
| Deliberate errors: two new ones | 2 of 2 caught. The other 91 were not run again; each `from` still occurs once |
| Probes on this tree: a part of `joint` pairs and random, and of `orders` | 0 bad |

`probes-joined/`: `errors.json` has 93, `play.txt` 201 as before. Not run: whole suite, long play. `m1/copy3` and `m1/copy4` are experiment copies and may be deleted.
