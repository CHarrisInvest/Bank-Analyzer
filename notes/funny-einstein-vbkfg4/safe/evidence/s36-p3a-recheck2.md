# Last recheck of piece 3 A after round 2, by rv13: PASS (nothing blocking)
Copy SP/side/rv13, put back (`git diff` empty). Scripts, logs: SP/s36/rv13/t, run with `SP/s36/rv13/run.sh <script> <out> <args>`.

| Asked | | How I know |
|---|---|---|
| 1. rv9's blocking finding | GONE | `natlost`, nothing forged: price signed, then staffing by hand. Fund finance runs at pace 0 and lean, 25 and "standard" wait beside it and come back; insurance agency likewise. |
| 1. Own cards | GONE | `cycle`: 15% charged over six rounds, 13% kept as the player's. `cards2`: only the tier changed by hand, 13% stays the player's over four rounds. |
| 1. Title company, insurer | GONE | `title`: five rounds, set at discount, charged standard, never premium. `insc`: one step, then discount again once its results allow it. |
| 2. The rule against my own model | PASS | See below. |
| 3. Page beside engine | PASS | After every act the page's terms equal the model's, and the month then ran on them. The forms sign no untouched draft. An order that repeats all client terms as shown (a script's, no form's) signs them all, as the handoff says. Change list: exactly the kept terms at the figure in force, none that was signed; every sentence tells well. |
| 4. Games of today | PASS | 36 of 38 games and all 22 lines equal rv9's hashes at the start and after 24 months. `suspended`, `restarting`, state compared field by field over 25 months: only the settlement company's own 3 closers beside the 1 in force (or as its bound once a rule has it), the line that says so, and one sentence of the change list. No money, file, person or date differs. |
| 5. Deliberate errors | 14 | 11 caught, 3 survived (finding 2). |

**The model** (`mine`, `comp`, `box`; not built on fx8's). It holds the player's figure, the one in force and the one signed for each term, and compares after each act and month. Acts: staffing by mode or by style, a desk alone, orders of one to three terms, set for all, all as shown, withdrawal, closing; saved and loaded each month and between acts; packet forecast beside the game's.
- Service desks and broker-dealer: 13 lines, about 3,900 months in the final runs, two of them 110 months long. One case differed from the model: finding 1.
- Title company 1,069 months (525 at work), insurer 184 (60 at work), safe boxes 480: 0 wrong.
- No sound save refused, no term lost or doubled. 109 withdrawals compared by hash: each left the game bit for bit as before.
- `allgames`: every recorded game, `twice` (a second life) among them, with staffing switched at random for 8 months: 0 wrong. Trouble was partly set by hand on the last close, as rv9 did; `natlost`, `title`, `insc` and `susp` are natural.
- Closing, closing under a head, handing over (`life`), stopped and started again (`susp`): right. A forecast of a month taken by hand equals the held terms signed (`fc`).

## NON-BLOCKING
1. **A desk taken by hand alone, then staffing by hand in the same month**: the pace stays as its own page showed it (50), where staffing by hand alone keeps the rule's stop (0). `mine`, fund finance, seed 23, month 23. Not blocking: the page shows 50 before the month and 50 runs, nothing is lost, and the pace is what the player was shown on taking it. Once in about 3,900 random months; it needs a held desk and both acts in one month. It was so before the round.
2. **Three errors no test caught; the code is right in each.** (a) A treasury order withdrawn that leaves `said` on the desk (`withdraw.ts`): 49 withdrawal tests pass with it, my withdrawals compared by hash show the code sound. (b) A closing title company that keeps `own` (`title-company.ts`, lock): 112 tests pass with it, `comp` shows none is kept. (c) The lesser of two sweep shares in `termsByHand`: a rule only lowers it, so I believe it changes nothing.
3. A desk taken by hand alone keeps a lean posture for good and has its own card terms at once, as rv9's finding 6. Told on its page; the handoff names it as a default for the owner.
4. The other lines of 9.34.72 (swaps, syndications, community, dealers, processing, trusts) still make what was in force the player's own. Older than this work, by the handoff and by reading; not played.

**Changed tests**: read all. As strict as before: `terms-by-hand` holds the kept terms alone, `desk-policy-by-hand` a fee as signed, by the new rule; the two edits of its stand-in state only add `changes`.
**Run**: vitest 11 files, 526 tests, `save` with its pins among them; browser 13 of 13 (cards, insurer, home-delegation).
**Not run**: `economy-game`, types, eslint, the whole suite, supplied data, 20-year games, looks and screenshots; an insurer long at work under random play (60 months only).
