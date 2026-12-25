# Integration of Stage 30: handoff
Tree `/home/user/Bank-Analyzer`, nothing committed or staged. Under `denovo/packages` only `save.test.ts` and `economy-game.test.ts` differ from the frozen copy `side/w30`.

## Found while writing: for the review and one correction round (no engine, config or stage test touched)
1. **The study's two shared bases are measured wrongly.** `bin/community.ts` (`example`) reads the trailing twelve months after `runoff` and two more months, so two of the twelve are of a desk winding down and charged almost nothing (month 30: $208.81 by revenue). Read before the runoff, the same desk gives $48,029.84 a month, not $40,278.00, and $52,076.27, not $44,686.91 (`i/shared.mts`).
   With those the base case cannot break even within its $54.8M by either method ($59.0M, $62.4M; today's output says $52.5M by revenue can), and 32 and 28 of 108 cases do instead of 38 and 32 (`i/fix.mts`). Like the error Stage 29's review failed on. The records give the printed figures and both corrected ones, and say so; when it is mended, change the README tables, log, 9.30.40, item 52 and `community-example`'s output.
2. **Two break-evens for loans.** The guidance and `breakEven` in `community-view.ts` leave out the option charge (0.15 points): $76.5M, where the study says $133.8M. Item 57.
3. The usage line of `--community-example` in `bin/run.ts` promises a missed draw, a failed bank and the limit to the cent. The output shows none of them (tests do).
4. Comments in `data-schema/src/save.ts` and `treasury-policies.test.ts` say four accounts; there are seven.
5. The checklist wanted renewable credits explained as unavailable (M4) and the lower approval limit told in guidance (M3). Neither is in the game's text. The specs and item 57 say it.

## Re-pin
| File | 24 months | 120 months |
|---|---|---|
| `save.test.ts` | a1724084f4318e47 → 845a033c7f1eeedd | 5d95e3c5b3f433b7 → 4feb01eb8ba3b910 |
| `economy-game.test.ts` | bbf081638fd178b7 → 885125328318501d | c26b748352bd86fb → 9a2acb4835fd29df |
As in `b1-handoff.md`. `beforeCommunity` is innermost in every chain; the four old pins and all older ones are proved first. With the old pins only the new-hash line failed in each file. `pins.ts` not touched.

## Records
- Log 24 §7: 73 lines. OWNER_DECISIONS 9.30.1–46; 7.5.10 kept and pointed to 9.30.3. STATUS: head, row 30, items 51–61, 31 and 48 widened, 6, 8 and 26 pointed, handoff, "Waiting on the owner". README "Community development". Pointers in 06 §2.3, 10 §2, 12 §4.7, 17 §§1, 2, 4.
- **The owner's answers.** Three rows are marked as the owner's with their words (9.30.1–3). The third recommendation in that answer is Stage 31's. The credit rules were *told* to the owner as a source check and not answered, so 9.30.4 says that and is not marked as an answer.
- 9.30.13 extends to a corporation what the owner allowed the insurer's tax (9.29.63), by default: listed first for the owner to read.

## Checks
| Check | Result |
|---|---|
| The two pin files | 33 passed |
| `pnpm -r typecheck`; eslint on the 68 changed `.ts` files | 0; 0 |
| `pnpm sim:run --community-example`, twice | exit 0, same bytes (`i/ex.json`) |
| `records.py . 30 i/ex.json` | 8 ERROR, all the coordinator's blanks. 26 LOOK, each opened: sums of a year's rows (`i/ex.py`), hand sums, the corrected bases of point 1, and $5,486 from `b1-handoff.md` |
Not run: full suite, inherited examples, any supplied-data game.

## Left for the coordinator
- "To be filled": log 3 rows, README 5. **The script misses one**: the log's "Reviews" paragraph, where the words break over a line.
- STATUS head and row 30 say in review and PENDING. `pins.ts` and its comment. If Stage 31 adds open items, its numbers start at 62.

# Update after correction round 1 (this replaces the faults and blanks listed above)
- Records only: log (78 lines), 9.30.3, 7, 14, 36, 40, 43 changed and 9.30.47 new (late community loans), 7.5.10's row, STATUS items 52, 53, 56, 57 and 59 rewritten and 62 (treasury's rule) and 63 (policy order) new, handoff, "Waiting on the owner", README study and verification. Stage 31's open items would start at 64.
- The new markets miss: 36 of the 72 cases are the dearest price (4.81% with no failure), 36 the middle one (5.99% without failures, 4.90% with; `i/nofail.mts`). That more than half of that loss is the taking back is p1's figure (0.6 of 1.1 points).
- Fresh `--community-example`: exit 0. Apart from the two shared sums, their study cases and `desks`, it prints what it did. Study counts by size and route worked out again with `i/miss.mts`.
- `records.py . 30 i/ex.json`: 9 ERROR, all blanks (log 4, README 5); 19 LOOK, the same sums as before.
- Not run again: pins, tests, typecheck (no code touched).

# Update after correction round 2 (replaces the update after round 1 where they differ)
- Changed: log (78 lines); 9.30.6, 7, 14, 40, 41, 47; STATUS row 30, items 52, 53, 57, 59, new 64 (advance at signing) and 65 (funding charge), handoff, "Waiting on the owner"; README study, misses and verification; 12 §4.7. Stage 31's open items would start at 66.
- Study counts by size, route and climate worked out again from the tree with `i/miss.mts`; they agree with `fw2b-handoff.md`.
- The readers' tables are cited as `evidence/s30-fw2a-handoff.md` and `evidence/s30-fw2b-handoff-2.md` on `phase-9-checkpoints`: keep those two names when the evidence is saved for the last time.
- `records.py . 30 i/ex.json`: 9 ERROR, all blanks (log 4, README 5); 17 LOOK, all sums checked earlier but $76.5M (the study's margin at the dearest loan, by hand) and $5,486 (`b1-handoff.md`).
- No code touched; pins, tests and typecheck not run.

# Update after correction round 3 (replaces the earlier updates where they differ)
- The owner's rule for the 15% has its own row, 9.30.48, marked with the words of 25 December; 9.30.7, 9.30.14, 12 §4.7, the log, STATUS and README say it too. 9.30.49: the third round and the recheck by the same two reviewers. 9.30.47: the four screens found short, and the test of totals.
- **9.30.50 is "To be filled with the owner's answer"** (point 5), with open item 66 and a paragraph in "Waiting on the owner". When it is answered, change those three, the log's "Not decided", STATUS row 30 and head of the handoff, and the README's recheck row.
- STATUS: 59 loses the unknown check (r2 found it: `profit.ts`, "Invalid entity cash"), 53 and 65 changed; 66 to 73 new. **Stage 31's open items start at 74.**
- Evidence named in the records: `s30-fw2a-handoff.md`, `s30-fw2b-handoff-2.md`, `s30-fw3a-handoff-b.md` on `phase-9-checkpoints`. Keep the three names.
- `records.py . 30`: 10 ERROR, all blanks: log 4, README 5, and 9.30.50. **`s30/ex.json` is unit a's file of 01:33, before funds and the study:** with it there are 55 LOOK. `s30/i/ex.json` is today's output, made again after round 3 and the same byte for byte as after round 2: 19 LOOK, the sums checked before and the two figures of item 67 ($246,339 and $823,180, `fw3a-handoff.md`).
- Records only. No code, test, config, pin or index touched; nothing run but the example and the script.

# Update after the owner's answer on point 5 (replaces what is said of 9.30.50 above)
- Filled: 9.30.50 (owner, “A”), item 66, "Waiting on the owner", the log's note, STATUS row 30, handoff and Stage 34 paragraph, README's recheck row. Ratios as the coordinator gave them: the month the money comes (103.76 / 103.65%, 182.8 / 160.3%).
- **Written ahead of the code.** At 13:35 UTC `least` in `profit.ts` was still as before and `fw3a-handoff.md` was still the one of 12:48. The records say the check is mended and allows "exactly what the bank's own companies owe". If the builder's bound differs (the old one adds a cent a row for rounding), change it in two places: 9.30.50 and item 66. The recheck of that fix is also still to come: README's recheck row and STATUS row 30 say "is rechecked".
- Filled from the evidence: default game (log, README) and W13 (log, README). W13 and the supplied game were run before the check was mended; the README says so of W13. If a figure of theirs moves, both must be filled again.
- The forecast over 150 ms at both commits is added to **item 6**, which already holds that history for Stage 36, so no number is added: Stage 31's open items still start at 74.
- Blanks left: log 3 (final verdict, GitHub, chain and CI), README 3 (GitHub, final verdict, `pnpm verify`). The final verdict is left too: the reviewers have not yet spoken on the check of a save.
- Log 82 lines. `records.py . 30 i/ex.json`: 6 ERROR, all blanks; 24 LOOK, of which five are the default game's figures and are found when `s30-supplied-1.md` is given beside it.
- Records only; nothing committed or staged.

# Last pass (the check of a save as built, and the verdict)
- 9.30.50, item 66, the log's note, "Waiting on the owner": the bound is what the companies take off (debts and a corporation's allowance, less other assets), read from the ledgers, no slack; for Stage 34 the small overstatement with no debts, the assumption that the bank's own other assets are never under nothing, and the three parts of the bound with no test.
- Final verdict in the log and README; README names `evidence/s30-s1-report-p5.md` and `evidence/s30-s2-report-p5.md`. Keep those names too.
- STATUS head, row 30 ("this commit", PENDING) and handoff in the form of Stage 29's own commit. That row also said "14 of 14 steps on the first run": I left it out, since the chain has not run. Add it when it has.
- Blanks: log 2 (GitHub run; chain and CI), README 2 (GitHub run; `pnpm verify`). Log 82 lines.
- `records.py . 30 i/ex.json supplied-1.log`: 4 ERROR, those blanks; 20 LOOK, checked, the new one the $15,000 of allowance ($15,071 in `fw3a-handoff.md`).
