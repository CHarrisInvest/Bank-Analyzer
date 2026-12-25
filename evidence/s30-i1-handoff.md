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
