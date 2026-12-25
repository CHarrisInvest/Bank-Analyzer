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
