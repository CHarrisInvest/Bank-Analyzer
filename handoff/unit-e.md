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
5. Replaced by the review: see below.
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
- **Reference images:** `vault-comfortable-saves` and `ledger-comfortable-saves` need taking again: the hint under the name says how autosaves are kept. The Map and Title screens change only in the states above. This was not compared on Windows. All changed states were looked at in light and dark.

## Checks
- Passed: types of all packages; eslint on changed files; 16 unit files, 108 tests, run together before the last commits (`host.test.ts` in full once, with one failure, the test above, which then passed alone).
- Browser: 47 tests of saving, tabs, trouble, recovery, save list, interrupted and game: 45 passed, and the 2 that failed were this unit's own, not answering the new file question; mended and passed. 25 of opening, health, journeys and all screens passed.
- One sweep of every business example for three months each: 120 positions, all savable, and equal after loading.
- Not run: the whole suites, `pnpm verify`, the other browser tests, any browser but Chrome, long play with random orders, an unsavable position reached by real orders in the browser (it is made by hand in the unit tests).

## Other faults seen
None beyond the review's.

# After the review of stage 2

All 13 findings are mended. 14 of the guards were each broken on purpose and their tests failed; the older faults the review names are mended with finding 1.

| | Mend | Test |
|---|---|---|
| 1 | A new autosave keeps the last three of its line and the newest of every other line (`rotation` in `persist/db.ts`), and Settings says so. A tab taken over looks its save up again as saves change, says when it has gone, is held on closing, and offers a copy or a file. The question before a take-over asks the other tab where it stands and names both months. Saved games are read again when another tab saves or deletes, and on focus | `rotation.test.ts`; `tabs.spec.ts` “taking over an older month…”, “a second tab is told…” |
| 2 | The claim itself remembers that it was taken, and is asked as the game comes on screen | “a game taken over while the first tab still opens it…” |
| 3 | A position that is the newest of its line already is not written again; its time in the list is renewed | “two tabs at one position…”, `rotation.test.ts` |
| 4 | Recovery leaves what is drafted on the page marked as not in force | `saving.spec.ts` “a draft on the page…”, `lines-of-play.test.ts` |
| 5 | After a second stop the message and Settings name the month this page alone holds, with the file beside it | “after a second stop…” |
| 6 | Tests made of `p20` and `p12` | “a save under way…”, “storage that stalls…” |
| 7 to 12 | Settings names the other tab; the focus goes back to the button; the banner says “Taken over by another tab” beside a button “What you can do”; the file offer names the last save; a draft stays on the page when a copy is kept; the raw fault is folded away under “What to send with a report” | `tabs.spec.ts`, `saving.spec.ts`, `trouble.spec.ts` |
| 13 | A test for each guard named. The header's is the same save with blanks added, so that only its length is against it | `save-limits.test.ts`, `lines-of-play.test.ts` (three), `tabs.spec.ts` “a save that cannot be opened…” |

**Taken by default**
- A tab that does not answer within 0.7 s (asleep, or still opening) is said not to answer, and that it may have been played on. Other course: name the newest save, which need not be where that tab stands.
- Of a line left behind only the newest autosave stays, not its last three. Lines left behind are never removed by the game, so each costs a file until the player deletes it.
- Where a player goes on with the same line in the second tab, its three saves do take the first tab's place. The first tab is then told, held and offered the file.
- After the file is downloaded, a taken-over tab is still held on closing: the page cannot know that the file was kept.

**Inherited test changed:** `interrupted.spec.ts` “a closing whose save cannot be written…” expected “Not saved” after the order was withdrawn. The game is then exactly what its last save holds, so by finding 3's rule it is saved.

**Checks after the review:** types of all packages; eslint on changed files; 11 unit files, 115 tests; 56 browser tests of saving, tabs, trouble, recovery, save list, interrupted and game (55 passed at once; the one above passed once changed). The changed states were looked at in light and dark. No engine code changed, so the pinned games were not run again. Not run: the whole suites, `pnpm verify`, other browsers, the take-over on the shipped data (`p15`), and memory was not measured again.

# After the recheck

- **A.** Leaving, switching and closing write nothing where the position on screen is still in storage, under whatever slot, a named one too (`checkpoint` no longer forces a write). An opened save that is only looked at therefore puts nothing on the new line, so the line begins with the first change or month. `save-list.spec.ts` “looking at a save and leaving it…”: four looks at a named save, “Continue”, going from one save to another, and an import looked at and left. It failed after the first look without the mend.
- **B.** The save is looked up again once a game has finished opening, once a stopped engine is back, and at the moment of a take-over. `tabs.spec.ts` “a game taken over and played on while the first tab still opens it…”; it failed without the mend.
- **Finding 1 again:** the same looking test then plays four months from the named save. The line left keeps its newest autosave, unchanged. `rotation.test.ts` and `tabs.spec.ts` “taking over an older month…” pass.
- **What follows:** a save looked at and left is not moved to the top of the list, so the title screen's main button goes on offering what was played last. “Retry autosave” writes only where the position is not stored.
- **Own test changed:** `unsavable.test.ts` broke the books without a change of position and relied on the forced write. It now marks the position as changed, as the game does.
- **Checks:** 41 browser tests of save list, tabs, saving, recovery and interrupted; 4 unit files, 29 tests; types of the web app; eslint on changed files. No screen, engine or config changed. Not run: the whole suites, `pnpm verify`, other browsers, the shipped data.

# The last look

- Where two reads of storage in a row failed as the player left and storage then answered, “Not saved” stayed and “Retry autosave” did nothing. `checkpoint` now says “Saved” wherever it finds the position stored. `lines-of-play.test.ts` “storage that fails as the player leaves…”; without the line it stays “failed”.
- **Seen and left alone:** if a third read in a row fails, the look-up on returning takes the save for gone and writes the position again. Nothing is lost. A save that was only looked at would then leave one copy on a line of its own.
- **Checks:** 16 browser tests of saving and save list; 4 unit files, 30 tests; types of the web app; eslint on the changed files.

# After the merge: a test that failed one time in six

- **Cause, in the game:** a browser can keep the lock of a closed tab for a moment after the tab is gone, and a second tab that loaded the game in that moment asked “This game is open in another tab” about a tab that was no longer there. The dialog hides the page from the test, which waited for the words of a damaged save.
- **Seen:** closing one tab and loading in another at once, on two crowded cores, asked in 6 of 20 tries; the closed tab's lock was let go up to 259 ms after the click. GitHub kept no page of its failures, so that they were this one is inferred: the same symptom, in a test that loads in one tab straight after closing the other.
- **For a player:** a needless question. Nothing was lost and nothing was called saved untruly.
- **Mend** (`persist/writer.ts`): a tab refused the lock asks who has the game. One that is there answers at once, and the question is shown as before. Where none answers, the lock is waited for as long as an answer is, 0.7 s. A tab asleep or still opening is therefore asked about 0.7 s later than before.
- **Test:** `tabs.spec.ts` “a tab that has just been closed is not asked about…”, which failed without the mend. The test that failed on GitHub is unchanged.
- **Repeats, two workers:** the test that failed on GitHub, and the new one, 40 times each with nothing else running: 80 passed. The one that failed, 40 times on two cores shared with three busy loops, in four parts of ten: 40 passed (there the whole test was given 120 s, since founding a bank is slow so; no wait within it was changed). Closing and loading at once under six busy loops: the build before asked in 6 of 20, this one in 0 of 40.
- **Checks:** 36 browser tests of tabs, saving, save list and recovery; 4 unit files, 30 tests; types of the web app; eslint on changed files. `origin/de-novo` was merged in first. Not run: the repeat on GitHub itself, and the whole suites.
