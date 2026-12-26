# Stage 34, the rest: records handoff
Folder `side/w34q`, records only: `docs/spec/{06,10,12,14,20,22,24,26,OWNER_DECISIONS,STATUS}` and `denovo/README.md`. No code, test, config or pin; I committed and staged nothing (the folder's index was already filled when I came, and my edits stand unstaged over it). The main tree was not touched. Six examples run once each; outputs in `s34/i/ex-*.json`.

## Written
- Log "2026-12-26 — Phase 9 Stage 34, the rest — Industry and group reconciliation", 65 lines.
- OWNER_DECISIONS 9.34.24–91: 24 to 32 the owner's, 33 the older tests with a blank for whose word, 34 to 90 defaults. 9.28.39, 9.29.47, 9.30.42, 9.31.16 and 9.32.27 are marked as replaced by 9.34.49; 9.28.28, 9.33.21, 9.34.4 and 9.34.9 say what became of them. U6's first default is written in its last form (debts alone, 9.34.54).
- STATUS: head (the run stops), the owner's words, row 34 as DONE with no PENDING in it, handoff, "The word to begin Stage 35". Closed: 4, 16, 31, 37, 42, 48, 49, 55, 59, 61 to 65, 67 to 69, 71 to 73, 76, 78, 80, 84 to 87, 92, 97, 108, and the first half of 56. Moved to Phase 12: 50, 70, 83, 95, 104, 105. New: 112 to 119. **The next stage's items start at 120.**
- README: "Industry and group reconciliation" with the other banks' businesses, the group, the standard game and "Stage 34 verification"; a line in five older study sections. `docs/spec/07` had been put right in part 1.

## Look at these
1. **Items 104 and 105 landed in Stage 34 and nobody took them up**: four lines that do not stop for the bank's own incidents, and the insurer's example without a takeover. I moved both to Phase 12 and say "not mended". Say if you want them otherwise.
2. **The one rule for common costs (9.34.49) stands as a default.** `older-tests.md` calls it "the owner's one rule, C5"; in the checklist it is M7, a default to log, and I found no word of the owner's on it.
3. **9.34.31, the swap dealer:** U4's handoff says the owner allowed it in that session's chat on 25 December. I found no evidence file with the words, so the row quotes none.
4. The group's fees at year 20, $28.2B, are of U7's first hand-in (32.594%); the last run's paper gives its share and returns alone. The README says so.
5. "No bank closes a business in ten years" is written as R1 found it: none on one seed, a few on others.

## Blanks for the coordinator
| Where | What |
|---|---|
| Log, "Reviews", last line | Correction round 1, one group under every shock and the 20-year game, rechecks and final verdict (one) |
| Log, last two rows of the last table | Older tests set again, and the loan market's ten years; W13, the timed game, the final version on GitHub, CI |
| OWNER_DECISIONS 9.34.33 | Whose word sets the older tests again |
| STATUS row 34 | Part 1's commit, and its six checks |
| STATUS item 27 | The loan market's ten years (B10) |
| STATUS item 106 | One group under every shock |
| README, "The other banks' businesses" | The loan market's ten years |
| README, "Stage 34 verification" | Older tests; correction round 1; one group and the 20-year game; rechecks and final verdict; W13 and the timed game; the final version with the chain |

## Checks
In `side/w34q`: `python3 ../../tools/records.py . "34, the rest" ../../s34/suite-n1.log ../../s34/i/ex-*.json`: 11 ERROR, blanks (those of STATUS row 34, items 27 and 106 it does not read); 19 LOOK, each traced to part 1's README, U6's handoff or `older-tests.md`. `git diff --check` clean.
Not measured by me: everything in the tables but what the six examples print.
