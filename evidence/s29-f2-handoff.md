# Correction round 2 on unit B — handoff (Stage 29, ID 31)

Tree: `side/r29b` (nothing committed or staged). No config figure, inherited test, fixture, pin, save version, `CLAUDE.md` or `.claude/` touched; `insurer.json` has its frozen sum. New test file `packages/sim/test/insurer-ends.test.ts` (30).

## The points
| Order | What changed | Proof |
|---|---|---|
| 1. An end after a hired team came | `followers` (insurer-policies): where the month of hiring is off the record, it is the first close with a team. The clearing and the save's check read the same function | Run-off and conversion in months 1 to 6 and 17, four months on, a save and load each month, twin, packet; a conversion until nobody is covered by the first company, and after; `pairs` with fourteen lift-out saves as starts |
| 2. Size of the market | `otherSize` (insurer-validation): what the last open close was offered must follow from the counties' pools to the cent, up and down, and so must what a hired team brought. Counts the group's agencies and an older company of the group. Where an agency came to sell over the company's own policies in a county, what they were there is known within bounds, and the check allows just that | The forgery times 100, 1.001, 0.999 and 0.7, with and without a regional economy; the county taken over by the agency; beside an older company; every month of play saves and loads |
| 3. The bank's own agency | It cannot be appointed (`appointable`); the view does not offer it; the guidance says why | A real small-place agency of a bank, refused; the same one in a subsidiary is taken |
| 4. Guards | Tests: luck and error in the group's accounts and in a projection; a county covered twice with the total right; a team's customers held to others' anniversaries. Finding 8: policies lost where there were none are refused. Wording: comment in config `insurer.ts`, guidance on the agency's own price, and one sentence of `design.md` (I edited it) | Each broken line is caught |
| 5. A run-off | Underwriters leave when intake ends, with severance once; officers and adjusters stay to the last claim, then severance once. View and management accounts count them so. A company with no cash left is told once: it stays open, what it owes grows, and what the parent may pay in | Hand sums of the first, second and last month and of the whole; altered pay refused; insolvent run-off told, paid into and closed |
| 6. Three times surplus | It is no law: states' examiners watch the ratio (from general knowledge, nothing fetched). By hand it no longer binds; the player is told once when premium passes it, and sees the mark beside the room (`watched`). A rule or a department head stays within it. By hand the state's own formula stops it, at about 3.7 times in the test's example | Hand sum of the formula's bound; told once, not again, not in a run-off |

**What the save still cannot prove (point 2).** A company closed to new policies (suspended, winding down, told to write nothing) is offered nobody, so with a regional economy nothing proves the pool of a county where no agency was cleared, but that it holds what the group covers there. Open, the offers prove the state's total, not each county: premium moved from one county's pool to another's loads. Without a regional economy the market's file proves every county, open or closed. A wound-down company keeps no pool.

## The same faults elsewhere in units A and B
- Looked for by `altered` on every field of the company, in 14 states (lift-out months 1, 4, 5, 6, 18, suspended, before a restart, run-off, converted, with an agency; build months 1 and 6, closed; partner month 2), and by `pairs`.
- Found and repaired: terms (`policy`) changed before the first close loaded, though nobody had signed them (`invalidInsurers`); whether a hired team's customers may follow it (`moves`) could be turned on after the month it was settled.
- Left, since the save cannot prove them: `finding` in months already closed to policies (settled in round 1); the month of hiring before the team comes, which a hiring freeze may have put off and no save keeps freezes; which county the company's own policies are in, where the total is right.
- Not this stage's: eleven inherited fields of a subsidiary's own monthly record (`tax.*.unpaid`, `supportedLoss`, `supportedTiming`, `reserved`, `carry`, `premium`, `flows.agencyPaid`, `agencyRefunded`) load when changed, for the insurer's company as I tried it. Nothing changed.

## Existing tests that point 6 ends: for the coordinator
I changed none of them. As it stands `side/r29b` therefore has **two failing tests**, both in unit B's `insurer-policies.test.ts` ("stops at the hours of its teams, at three times its surplus…", "lets a department head go no further…"): each asserts the mark for a company run by hand. Patches, in `s29/f2/`, apply with `patch -p1` from the repository's root:
- `insurer-policies.test.patch`: the two expectations asked of a rule instead of by hand.
- `insurer-cover.test.patch` (unit C): the same, one word.
- `insurer-float.test.patch` (unit C): its three companies are told to write nothing, since by hand one now writes more than the others and its float differs.
With them every insurer test passes on the merged trees below. If you would rather keep the mark hard by hand, delete the line `const held=…` in `quoteOf` and read `bounds` there: no patch is then needed, and the owner must be told of a second hard limit.

## Landing
`python3 s29/f2/land.py <denovo folder>` merges the six source files three ways from `s29/f2/base` (this tree before the round), writes the new test, and writes nothing if anything conflicts. The guidance is one long line, so its sentences are changed one by one. It adds the yearly cost of cover to the mark in both new places, as unit C has it in `quoteOf`.
With `--takeover`, for a tree that holds unit D, it leaves out what the takeover makes untrue: the run-off's line of news, the last sentence of guidance, and that test.
| Tree (copies; the main tree was only read) | Result |
|---|---|
| Units A to C (`c80c797e`), landed, three patches | no conflict; types 0; eslint 0; insurer tests: 231 of 232 before the float patch, and with it that file and the new one pass whole |
| The main tree at 18:21, with what unit D had written by then, `--takeover`, three patches | no conflict; types 0; eslint 0; all 282 insurer tests pass |

## Lines changed in files units C and D also edited
| File under `packages/sim/src/businesses/` | Change |
|---|---|
| `insurer-policies.ts` | `outsideMarket` (file against pool), `quoteOf` (`held`), `appointable` (`bank===false`, comment), `followers`, `tell` (claims unpaid in a run-off) |
| `insurer-validation.ts` | new `otherSize`; the line `w.renewed!==renewed`, and three lines after it |
| `insurer.ts` | `insurerTeam` and `costOf` take the end; the lock and `invalidInsurers` pass it; the first terms (`standing`); a second loop at the end of `reviewInsurers` |
| `profit.ts` | full-time people of the insurer, two lines |
| `selectors.ts` | `team`, `watched` in the book's room, `INSURER` |
| config `src/insurer.ts` | one comment |

## Decision rows (free numbers after 9.29.49 when written)
| Row | Decision | Other course |
|---|---|---|
| 9.29.50 | An agency of the bank itself (small place) may not place policies with the group's insurer. The fifth of its commission that waits a month would be the bank's credit to an affiliate, and 06 §4.4 counts gross credits and asks perfected collateral for them; 9.3.3 has no exemptions. `appointable` | Count the claim in the affiliate register and pledge cash of the insurer against it each month |
| 9.29.51 | Premium over three times surplus is a mark, not a lock. A rule and a department head stay within it; by hand the player may pass it and is told once. Hard stay only the required minimum, which the state's formula and its floor set, and what the teams can do. `quoteOf`, `reviewInsurers` | A bound in every mode, which is a second hard limit for the owner to allow (CLAUDE §2.9, O3) |
| 9.29.52 | In a run-off the underwriters leave when it is signed and are paid severance then; officers and adjusters stay to the last claim | The whole team stays to the last claim |
| 9.29.53 | A save proves the size of the state's market from the last open close, and each county from the market's file where no regional economy moves it | Keep each county's pool month by month in the save, only for this check |

## Checks (final code unless said)
| Check | Exit and result |
|---|---|
| Insurer tests of sim and config (`own`) | 1; 180 of 182 pass, the two above fail. New file again after its last edit (`ends8`): 0, 30 pass |
| agency, entity-books, business-authority, business-profit (`near`) | 0; 87 pass |
| Every package's typecheck (`types`); eslint on the changed files (`lint2`, `lint3`) | 0; 0 (`lint` was 1: an unused name in the new test, removed) |
| `pairs` | 638 and 62 pairs in 27 states on the first version, 367 in 14 states with a regional economy on the final code: 0 bad |
| `random` | 12 runs, 648 months, opened by lift-out, build and partner, small markets with a regional economy (60 months each) and large ones without (48): 0 faults |
| `altered` | above. One run (`altered2`) met its time limit in the state with an agency, which ran whole in `altered3`; the state where the agency is ending was not altered |
| Broken lines (`mut.log`, `mut2.log`, `mut3.log`) | 31, all caught in the end. Two lived at first: one got a test, one was a redundant check and was removed. Five results of `mut2` were only the 20-second limit at a high load; those lines were broken again in `mut3` with longer limits, and are caught for their own reason |
| `--insurer-example`, `--agency-example` | 0; byte for byte unit B's. No example changes |
Logs in `s29/f2/`. Not run: the full suite, the other 37 examples, the golden hashes; with no insurer none of the changed lines is reached.

## For the coordinator
- `insurer.json` says in its reasons that premium is "at most three times surplus". The file is frozen, so I left it: with 9.29.51 it wants "for a company not run by hand".
- 9.29.18's owner words and finding 5 are untouched.
- For some eight minutes (about 17:27 to 17:35) three processes of mine ran where two were allowed: a wait in a script of mine did not hold. I stopped the newest one by its own id and ran it again later.
