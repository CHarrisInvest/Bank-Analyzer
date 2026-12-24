# Integration of Stage 29 — handoff

Tree: `/home/user/Bank-Analyzer`, nothing committed or staged. Engine code, config and the stage's tests are as in the frozen copy `side/w29`: under `denovo/packages` only `save.test.ts` and `economy-game.test.ts` differ from it.

## Re-pin
| File | 24 months | 120 months |
|---|---|---|
| `save.test.ts` | c62f3c57eb6ef05e → a1724084f4318e47 | a6519f3edd973694 → 5d95e3c5b3f433b7 |
| `economy-game.test.ts` | babd537e526ea01c → bbf081638fd178b7 | 53a984cba11f6664 → c26b748352bd86fb |
`beforeInsurance` is innermost in all 20 older chains and the four old pins are proved before the new ones, each with a dated comment. Run once with the old pins (only the two new-hash lines failed), once with `-u` (4 written), once more: 33 of 33 pass.
`bin/run.ts` already printed "Without insurance accounts" from unit A; not touched. `tools/verification/pins.ts` not touched.

## Records
- Log 24 §7, one entry, 69 lines. OWNER_DECISIONS 9.29.1–61: 1 to 53 from `design.md`; 54 to 61 are rows the checklist's settled points and the re-pin needed and `design.md` had no number for (small holding company, lines and state, one premium pool, storms for the insurer alone, accounts, tax, save version, the owner's process changes). The change to 9.29.10 is in its row; 9.29.13 and 9.29.32 are kept and marked with what replaced them.
- Owner's rows with their words: 9.29.3, 9.29.38, 9.29.41, 9.29.54, 9.29.61. The default half of 3, 38 and 41 is named as a default.
- STATUS: row 29, handoff, items 38–45, 31 widened to the insurer, 6, 8 and 26, the owner's five process changes, "Waiting on the owner" with the rows to read first and the source checks.
- README "Underwriting": examples, study on three bases with every miss, verification table.

## Found while writing, no code changed
- The example's shore: cover does not leave the company better off. After three years it has $1,092,511.51 with cover and $1,288,938.67 without, and is suspended. It writes about $1M of premium and pays over $2M a year for cover. The README says so.
- `d1-handoff.md` lists the misses with shared costs as "the same list moved up". I sorted the cases again (`i1/misses.mts`): 108 of 162 never break even, 22 are not earned back, 6 above the band, 9 late, none below or soon. The README has these.
- In the example's third year new policies stop because of an operational incident at the bank (`i1/why2.mts`), not for capital.
- For the reviewers or a correction, not mine to touch: the guidance (`INSURER`) repeats figures of `insurer.json` by hand (item 44, as item 13 for Stage 28).

## Checks
| Check | Result |
|---|---|
| The two pin files | 33 passed |
| eslint on the stage's 73 TypeScript files; typecheck of every package | 0; 0 |
| `pnpm sim:run --insurer-example`, twice | exit 0, same bytes (`i1/example-1.json`, `-2.json`) |
| `records.py . 29 i1/example-1.json` | 2 ERROR, both "to be filled by the coordinator" in the log. 9 LOOK, each opened: hand sums ($1,336, $280, $344), sums of printed figures ($50,000; $5,730,000; $5,762,051.16), the invented storm's inputs ($3,000,000, $3,300,000) and a band ($25 million) |
Not run: the full suite, the inherited examples, any game on the supplied data.

## Left for the coordinator
- Log: the whole-stage review; 42 long runs on GitHub; default game at 24 and 120 months; W13, chain, CI. README: the same five rows, written "To be filled by the coordinator" with a capital T, which `records.py` does not catch (its pattern is lower case).
- README row "Every test, lint and types on GitHub, before the re-pin", the 39 examples there and "68 of 72 caught" rest on `review-brief.md` and `suite-d.report`; no count of tests is given.
- STATUS row 29 and the head of the page say PENDING. `pins.ts` and its comment.
- If a correction changes code, the hashes stand only while no default-game state changes; the study's and example's figures must be checked again with `records.py`.
