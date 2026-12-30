# Unit E: saving and recovery in the browser

Measured from `3bb2e06`. One commit for each finding; the last is a correction of two of this unit's own browser tests and this page.

## At the base
All the kit's browser scripts were run unchanged on a production build of the base (Python's Playwright library from PyPI in a scratch folder; no browser installed). Each showed what the review says.

| Script | Base | Now |
|---|---|---|
| `real` | Plays, exports, reloads, imports | The same |
| `tabs` | The first tab's save (slot 1, July) is rotated away; it still says “Saved”, and closing it is not held | Not rerun: the script has no answer to the new question, “This game is open in another tab”. `tabs.spec.ts` takes its place |
| `map` | The whole game becomes “Something went wrong! Show Error”, again on coming back | The list, the shell and Home |
| `csp` | Founding never ends | Opens and saves |
| `policy` | `worker-src blob` stopped; `saveGame` has no answer after 30 s | Nothing stopped; answered |

## Built

| | Mend | Test that fails without it |
|---|---|---|
| New | `engine.saveProblem` (`gameProblem`, the checks of a load) is asked before a save or export is made. Refused: nothing is written or rotated, the banner and Settings say so, and the last good save is offered | `unsavable.test.ts`, two tests with the check taken out; the size limits have a third |
| 4.2 | The engine's worker compresses by `CompressionStream`, 256 KB at a time, answering others between pieces; else by fflate, in pieces, from the same bytes. Limits on each piece, on storage and on the engine (`config/data/saves.json`) | `saving.spec.ts`: both `worker-src 'self'` tests and storage that never answers fail on the base's build. `compress.test.ts`: silent, swallowing, failing and missing compressors, and turns between pieces; the silent one and the turns were each broken on purpose and caught |
| 4.1 | A Web Lock for each game (`persist/writer.ts`). A second tab may take over, which stops the first, or open a copy. The save is looked up by id and hash on focus, on word from another tab, and before leaving | `tabs.spec.ts`: all six fail on the base's build |
| 4.4 | A slot carries its `line` of play. Recovery: the save on screen; else the last file storage refused, held on the page; else the line's newest; else the save it began at. Another line's is only offered. A stopped engine is started once more with the same data | `lines-of-play.test.ts`, five rules each broken on purpose and caught; `saving.spec.ts` “without storage…” and “an old save…”; `save-list.spec.ts` “a stopped live worker…” |
| 4.3 | A boundary round the map, with the list and a refresh that saves first. Every route has one inside the shell, with retry and export | `trouble.spec.ts`, the missing file and the failing screen. The graphics test passes on the base too: that fallback was sound |
| 4.5 | File size asked before reading; decoded size counted while decompressing; header bounded; nothing past the limits is written. One file at a time, shared by a save and an export, or taken from the slot. Working copies released at once | `save-limits.test.ts`, `lines-of-play.test.ts`, `saving.spec.ts` “a file larger…” |

## Measured
On this machine, shipped data. Other work was running during some of these, so they are not acceptance figures.

- **The check:** 25 to 110 ms in the first year, 160 to 280 ms after ten years, in each save. It is no part of a month, though the engine does it, so a month asked for at that moment waits.
- **Compression (43 MB held):** 0.81 s; longest hold of the engine 19 ms.
- **Files:** 27, 36 and 44 MB after 10, 20 and 30 years, holding 56, 127 and 195 MB. Limits: 64 MB and 400 MB. The 40-year figures in the config are reckoned; a run to 40 years ran out of time before saving.
- **Whole browser**, a ten-year game, three runs each in turn, peak MB (sampled every 60 ms, so a peak can be missed):

| | Base | Now |
|---|---|---|
| Import | 1,244 to 1,248 | 1,113 to 1,143 |
| Export at once | 1,343 to 1,361 | 1,135 to 1,255 |
| Four quick months | 1,516 to 1,614 | 1,322 to 1,521 |
| At rest after | 1,238 to 1,255 | 1,265 to 1,385 |

- **Item 158 stays open.** The engine's worker alone, two runs each: import 625 and 655 MB at the base, 554 and 544 now; five months 802 and 764 at the base, 671 and 793 now. Both pass the 600 MB budget. No crash was seen in any run.

## Taken by default
1. No separate bundled worker between the browser's compressor and the engine's: compressing in pieces already lets the engine answer, and another worker could be blocked too. Other course: add it.
2. A position that cannot be saved cannot be exported either, since the file would not open. It may be played on.
3. “Started once more” counts again after a month has been played. Other course: once for each page.
4. A failed game with no storage goes back to the last checked file, held on the page (about 25 MB, only while storage fails).
5. Rotation still keeps three autosaves for a game, not for a line: an old save played on for three months still pushes out the later line's autosaves. Other course: three for each line, at about 25 MB each.
6. The file is offered once for each line of play, and again after storage has worked and failed.
7. A browser without locks is told so in Settings; the look-up still protects “Saved”.
8. The graphics failure keeps its present words and link to the list, without showing the list in place.

## Inherited tests changed
- `host.test.ts` “captures one exact revision…”: compared compressed bytes. Two compressors make different bytes of one game, so it now compares the header, the state hash and the loaded state.
- `recovery.test.ts`: the save is now looked up twice, so the stand-in answers twice; the stand-in for `db` has the new functions.
- `client.test.ts`, `interrupted.spec.ts` (stopped engine), `save-list.spec.ts` (stopped worker): held that a reload is needed, which 4.4 mends.

## For the coordinator
- **Versions:** neither `SAVE_VERSION` nor `RULE_VERSION`. State and header are unchanged; `line` is an optional field of a slot, and the database keeps version 2. `saves.json` is outside `bankConfig`, so no save's identity changes.
- **Pinned games:** `save.test.ts` and `economy-game.test.ts` pass unchanged.
- **Shared files:** `sim/src/game/loop.ts` (one method), `sim/src/index.ts`, `config/src/index.ts`, `labels.ts`, `Shell.tsx`, `router.tsx`.
- **Records:** `01_architecture.md` §§6 and 7 still say that a lost engine needs a reload and that fflate's worker compresses. Rows for the defaults above.
- **Reference images:** none should need taking again. The Map, Saves and Title screens change only in the states above. This was not compared on Windows. All changed states were looked at in light and dark, except the “page could not be shown” panel, which was only tested.

## Checks
- Passed: types of all packages; eslint on changed files; 16 unit files, 108 tests, run together before the last commits (`host.test.ts` in full once, with one failure, the test above, which then passed alone).
- Browser: 47 tests of saving, tabs, trouble, recovery, save list, interrupted and game: 45 passed, and the 2 that failed were this unit's own, not answering the new file question; mended and passed. 25 of opening, health, journeys and all screens passed.
- One sweep of every business example for three months each: 120 positions, all savable, and equal after loading.
- Not run: the whole suites, `pnpm verify`, the other browser tests, any browser but Chrome, long play with random orders, an unsavable position reached by real orders in the browser (it is made by hand in the unit tests).

## Other faults seen
None beyond the review's.
