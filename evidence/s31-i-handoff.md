# Stage 31's records: handoff
Main tree, records only: `docs/spec/{06,10,12,17,24,26,OWNER_DECISIONS,STATUS}` and `denovo/README.md`. No code, test, config, pin, commit or staging.

## Written
- OWNER_DECISIONS 9.31.1–30. **One row is the owner's** (9.31.1, 24 December); 9.31.18 is a default "told to the owner". Rows 2 to 21 keep the builder's numbers.
- Log 24 §7, STATUS (head, row 31, items 74–81, 31, 48, 61, 64 and 70 widened, 6, 8 and 26 pointed, handoff, "Waiting on the owner"), README "Title" with "Stage 31 verification". **Stage 32's open items start at 82.**
- Pins: 114 / 57, no account, no re-pin (`m2-handoff.md`; the two pin files are unchanged in the tree).
- t1's recheck is in, with the study's two limits beside the results.

## Blanks left for the coordinator
| Where | What |
|---|---|
| Log | The other half of the recheck (t2) and the final verdict; the corrected version on GitHub; default game; W13, chain, CI |
| README | GitHub on the corrected version; t2's half of the recheck; final verdict; W13; `pnpm verify`; default game |
| STATUS | Row 31 ("this commit", PENDING): the chain's steps once run; the head says PENDING |

## To know
- The example's own company loses money: $59,060 a year with policies, since three closers wait on 13 to 15 files a month. The records say so.
- The first full review's $513,599.42 (9.31.18) is from a game in which every closing was made to go wrong.
- The usage line of `--title-example` matches what it prints.
- Evidence names cited: `s31-t1-recheck.md`. Keep it.

## Checks
`pnpm sim:run --title-example` twice: exit 0, same bytes (`s31/ex.json`). `records.py . 31 s31/ex.json`: every ERROR is a blank above. Each LOOK opened: config figures ($400,000, $62,000, $2.50), the example's inputs ($600,000, $120,000, $100,000), sums of its months, and one file by hand, which agrees with the study's $1,907 and $540.  $831 is from `t1-recheck.md`. Log 76 lines; 10 ERROR, 18 LOOK. No tests run.
