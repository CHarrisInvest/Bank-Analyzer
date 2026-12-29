# Hand-off, unit B

**Everything for the joined tree: `unitB.patch`, against a1ee7088** (`git apply`). Copy: `S/side/long` (nothing committed). Texts for the record: `record-B.md`. Plan and its changes: `plan.md`. Logs of the 15 games: `S/long7`.

## Files for the joined tree (under `denovo/packages/sim/`)

| File | What | Time |
|---|---|---|
| `test/reserved-acts.test.ts` | B2: 38 lines, a year under policies and under department heads; 12 tests | 18 s |
| `test/parted-loans-all-shocks.test.ts` | B1: led, titled and guaranteed loans through every shock in one month, the year after, and seven false books found; 9 tests | 6 s, and as long again to load |
| `test/capital-under-nothing.test.ts` | B-1: every line at work with capital under nothing, and the three desks at one cent each way; 14 tests | 27 s |
| `test/every-line-groups.ts` | the groups of lines two tests share | – |
| `bin/own-books.ts` | the reckoning from the journals. The second test needs it | – |
| `bin/long-play.ts` | the long games. The second test takes its shocks game from it | – |

Both files together, one worker: 30 s and less alone, 82 s with loading on this machine at a load of 10.

Changed: `src/businesses/` `ndfi`, `abl`, `warehouse` and their `-validation` (the mend of B-1), `correspondent-view`, `swaps-view` (a limit told under nothing; nothing saved changes); `bin/company-lines.ts` exports `tied`.

**Keep both `bin` files as tools**: a test stands on them, and Phase 10 changes the books they reckon. README line, beside the other tools:
`pnpm --filter @denovo/sim exec tsx bin/long-play.ts <game>-<seed> [months]`: long games with businesses at work, their books reckoned apart from the engine; games `desk`, `coast` (supplied data, about half an hour), `insurers`, `processor`, `agent`, `packets`, `kept`, `economy`, `shocks` (invented, 1 to 5 minutes); prints PLAY and BAD, and fails on a BAD.

`long-play.ts` differs from the one GitHub ran in this: it starts only when run itself, exports the shocks game, can name a month in which every shock falls, and has the game `kept`. A game GitHub ran draws the same (`long-play.asrun.ts` is that version, for a diff).

## Checked
ESLint on every file touched; types of the package; the three new files (35 tests); after the mend `ndfi`, `abl`, `abl-corrections`, `warehouse`, `warehouse-corrections`, `correspondent`, `customer-derivatives`, `swap-corrections`, `family-swaps`, `holds`, `lending-holds`, `desk-terms`, `rule-and-back`, `group-shocks`, and in the app `limits-held`, `swaps`, `risk-lines`; `save`, `economy-game`, `syndication-held`, `community-tax`, `recovery`, `forecast-client`, `worker-imports`; both backtests. The whole suite was not run here.

## Faults
- **B-1, mended.** A bank with less equity than is taken off its capital stopped the game where it had a fund finance, asset-based or warehouse desk, and in a player's build its save could not be opened. Two limits are now never under nothing. No schema loosened, no version raised: no save with such a month opened before. Shown to fail without the mend (5 of 14 tests).
- **B-2, not mended.** With a syndications desk a month is played about 4 times over (12 at most): 8.2 s at year 20 on GitHub, budget 1.5. Stage 27. For the coordinator with item 120.

## Decisions taken by default
- Two insurers are played one after the other, since the game refuses two at once. Other course: ask the owner whether two should be allowed.
- `desk-1` is played by a player who prices at the highest step and keeps cash. Other course: a usual player, who by unit A's games leads nothing.
- Year 50 by two replacements played here, not on GitHub: `economy-1` to 600 months and `kept-1`. Other course: play the two lines there: `... long-play.ts economy-1 600` and `... long-play.ts kept-1`.
- Supplied-data games: 3, and 15 trials before them, told in the record. W8 allows six games for all units.

## Left
- `closing-clients.test.ts` was not run to its end here (over two minutes). It is not about recovery.
- B-2 was measured on `desk-1` alone, not on the coast games.
- A replay of `desk-1` for the record (`desk-refused.mts`, the second at the market's price) may still be running from memory; it writes to `S/work/long/out` alone and ends by itself.
- Scratch probes stay in `S/work/long` and go nowhere.
