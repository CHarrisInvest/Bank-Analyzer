# Integration handoff — Phase 9 Stage 28

Work is in `/tmp/claude-0/s/672673455311/scratchpad/side/i`. Against unit C's tree the only code that differs is: `packages/sim/bin/capital-markets-group.ts` (new),
`packages/sim/test/capital-markets-together.test.ts` (new), `packages/sim/bin/run.ts` (the hash lines), `save.test.ts`, `economy-game.test.ts`. **No engine file and no config was changed**, so unit C's
38 examples stand. Records: README, STATUS, OWNER_DECISIONS, the log, CLAUDE. Patch: `s28/i1-src.diff` (`patch -p1` from the repository root over unit C's tree; a dry run applies cleanly). Nothing committed.

## 1. Cross-unit play
`bin/capital-markets-group.ts` opens all five: municipal department and syndications desk at the bank, municipal company, investment bank and catalog 27's broker-dealer under one FHC, in 47 months, with
other banks (three able to take parts of a credit, from Stage 26–27's own fixture) and counties. Credits are led and placed for real.
- **Random play** (`s28/i1/long.mts`, checks in `checks.mts`, logs `long-1..7.log`): seven games, 518 bank-months, 2,072 clients, 189 mandates signed, credits led in five. Orders on every line, runoffs, conversions,
  new desks after old, money sent home, recessions, exams, lost FHC standing. Every month: save, reload, packet, identical continuation, invariants. Every sixth: the worker's forecast equal.
- Checked each month: no client number at two desks; 1350, 7188, 7189 and 4227+4228 of the bank and of each subsidiary equal their own desks' closes; 7187 is the syndications desk's fee and nothing at a subsidiary;
  a subsidiary's 8110+8390 is its desk's bill, its setup and an advance's fee; the bank's and the group's `underwriting:` capital items add up to the inventories; every fourth month each line's row, both allocations, net to the statement and the group's fee income.
- **No fault found.** One stop of the first run of seed 6 ("Inconsistent ownership or holding company record") was my script's: it changed the CRA rating by hand before saving. `p9.mts` shows the same with no order at all. Corrected as unit C's script does it, and seed 6 was played again in full.
- **Permanent test**: five months of the same, and a twin of five months: the subsidiaries' clients change nothing in the bank, credit, the other banks, the syndications desk, catalog 27's desk and subsidiary, or the department.
  That closes the gap rB named (ID 27 beside ID 32 was not played). Four deliberate breaks, each caught (`mut.py`): an inventory left out of the group, one out of the bank's capital, client numbers used twice, the agent fee on the wrong account.

## 2–3. Re-pin and run.ts
`beforeUnderwriting` is innermost in every chain; the four old pins are asserted before the four new ones, and no older proof was dropped. The new hashes are unit A's, typed in and then confirmed (33 of 33, no `-u`).
`run.ts` prints "Without underwriting accounts" first. It typechecks and lints; it was not played, as ordered. `tools/verification/pins.ts` is untouched.

## 4. Records
- Decisions 9.28.1–38. Owner's: 9.28.4 and 9.28.38. New rows beyond `design.md`: 33 (N3), 34 (lift-out), 35 (order in 11a), 36 (advance check), 37 (versions, re-pin), 38 (overlap).
- STATUS: row 28, handoff, owner instructions of 23 December, items 30–34 new, 6, 8, 26, 28 extended. Items 6 and 26 say "checked in Stage 28": true once the coordinator's W13 and GitHub figures are in the README table.
- 12 and appendix A needed nothing: neither names an account or a line's file (`businesses/*.json` is already there). 20 §2.1 has unit A's line.
- CLAUDE §8.7: three bullets (new accounts and their proof; a saved order and what is signed after it; clients put before a desk by a test).

## A finding for STATUS 30: syndications has the same save fault, now proved
`s28/i1/syn.mts`: open a syndications desk, submit `syndications` {policy | renew}, then `business` runoff, conversion or (suspended by hand) restart in the same month. All are accepted; `load(save(s))` and `loadForecast(forecastPacket(s))` throw
"Invalid syndication close". Your orders called it unproved; the records say proved. Nothing was changed in the engine. The purchase rule was not covered: my rule order was refused at submission.

## To be filled by the coordinator
README "Stage 28 verification" (W13, chain, default game, GitHub, reviews of unit C and of the stage), the log entry's last four rows and the sentence on unit C's review, STATUS row 28's commit and CI.

## Checks run on the final tree
| Check | Result |
|---|---|
| eslint `packages`, `apps/web/src` (`i1/lint.log`) | 0 |
| Typecheck, every package (`types.log`) | 0 |
| `save.test.ts`, `economy-game.test.ts` (`pins.log`) | 33 passed, four old and four new pins in them |
| All of this stage's test files, syndications, syndication-reconciliation, treasury-policies, corporate and dealer files (`tests.log`) | 289 passed in 21 files |
| `playwright test e2e/corporate.spec.ts` (`e2e.log`) | 10 passed |
| `pnpm sim:run --capital-markets-example` (`example.log`) | exit 0, byte for byte unit C's `c1-example.json` |
| Longest tests, machine shared with a reviewer | the new one 4.8 s and 1.3 s after an opening of a few seconds; unit A's "continues the same after a reload…" 6.8 s, and 13.7 s once in the crowded run |

Not run: the whole Vitest suite, discovery and partitions, the 38 examples (engine unchanged since unit C's run), W13, any game on the supplied data. For a few minutes the machine carried a load of 8 with the
reviewer's processes; mine were two at a time, briefly three where a shell waited on both.

## What a reader of the diff should look at first
1. `test/save.test.ts` and `test/economy-game.test.ts`: `beforeUnderwriting` innermost in all sixteen chains, and the old pin asserted before the new.
2. `test/capital-markets-together.test.ts` and `bin/capital-markets-group.ts`: the bench borrows two test fixtures of Stages 26 and 27 and sets the examiners' ratings by hand, as the units' benches do.
3. OWNER_DECISIONS 9.28.4 and 9.28.38 against the owner's words; 9.28.28–29, .32, .33 and .36 as the choices that reach outside this stage's lines.
4. STATUS items 30 to 34: is each "safe" true. Item 30 rests on no screen giving these orders before Stage 35 (nothing in `apps/web/src` names either desk's order) and on three autosave slots (`apps/web/src/persist/db.ts`).
5. The README's worked examples against `c1-example.json`.
