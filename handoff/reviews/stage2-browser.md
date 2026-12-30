# Review: stage 2, Unit E (saving and recovery in the browser)

Reviewed at `b192f088` in `/tmp/claude-0/s/764432006832/scratchpad/r4`. Paths below are from `denovo/`. Shown with Playwright on Chromium, a production build, one worker, `--trace off`, on a loaded machine. Scripts: `r4/denovo/apps/web/e2e/zz-r4*.spec.ts` with `pw-r4.config.ts` (untracked). What they printed: `reviews/e/probes*.txt`. Source of the copy is back as it was (`git diff` empty).

**Verdict: FAIL.** One blocks, five should mend, seven small.

## Findings, all new with this change

### 1. BLOCKS. A tab taken over says "The position you see here was saved" while the other tab erases that save, and nothing holds the tab
Finding 4.1 again, by the new road.
1. Tab B stands at the title screen. Tab A plays the same game on for two months (slots July, August, September).
2. B's list is not refreshed, so its main button still reads "Continue Quarry Lane Bank, July 2026". Press it, then "Take it over". B opens July as a new line.
3. Play three months in B. The slots are now B's August, September and October. A's August and September are gone.
4. A still shows "…The position you see here was saved." `beforeunload` is not held (`guarded` = false). "Return to the title screen" closes without a word, and A's line exists nowhere.

- Where: `components/OtherTab.tsx:36,51` reads `savedId !== null` as "was saved". `state/game.ts:178` (`recheck` returns when `taken`) and `:392` (`beforeunload`) never look again. `leave()` calls `close(true)`.
- The question in B says only that "the other tab stops where it is": not that B is opening an older month than A stands at.
- Reproduced twice: `p18` (stale title) and `p2` (an older slot picked from the list).
- The builder's `tabs.spec.ts:51` holds the sentence as right, just before that test rotates the slots.
- The handoff's default 5 (three autosaves for a game, not a line) covers the rotation. It does not cover saying "saved" of a position that is gone.

### 2. SHOULD MEND. A take-over while the first tab is still opening is not heard: two tabs then play and save one game, both "Saved"
`game.ts:153-157`: `lost` is ignored unless `writer === mine`, but `writer` is set only in `holds()`, after the data and the game have loaded (`:488` to `:498`). A lock stolen in between leaves no trace, and `holds()` then sets `taken: false`.
- Steps: press Continue in tab A; before Home appears, press Continue in tab B and "Take it over".
- Reproduced on the **shipped data** with nothing slowed or altered (`p15`): taken over at 1.5 s, A open at 2.9 s, B at 3.4 s. No dialog in either. Both played on and both saved to the same line. That was a one-month-old game.
- Reproduced also with the answer to `loadGame` held back (`p1`).
- After that, each tab rotates the other's slots, and a recovery in one can take "its line's newest" from the other.

### 3. SHOULD MEND. Two tabs at the same position delete and rewrite each other's save without end
`persist/db.ts:153` drops every autosave of the game with the same state hash. The other tab is told, finds its slot gone (`game.ts:176`), writes again, and that write drops the first tab's.
- Steps, in a browser without locks: open the same save in two tabs and play the same month in each (`p17`).
- Slot ids went 8, 15, 22, 29, 36, 43 at three-second steps: more than two writes a second for as long as it was watched (18 s), with the banner flickering between Saving and Saved. A real save is about 25 MB each time.
- It follows from finding 2 as well: in `p15` a tab was still "Saving" long after its month, on the shipped data.
- While it runs, a slot chosen from any list has usually gone by the time it is opened.

### 4. SHOULD MEND. After a stopped engine is rebuilt, Continue plays over a draft without asking
`activate` (`game.ts:312`) sets `pendingDraft: null`. The screen keeps its draft, and `components/DecisionPage.tsx` announces one only when it changes.
- Steps (`p3`): Deposits, change who decides, do not apply. The engine stops (here at the Changes panel). Close "The game engine stopped and was started again". The draft is still on the screen and Discard is still enabled. Press Continue: the month is played with no question. Before the stop the same press asks "Changes on this screen are not in force".
- New: before this change nothing could be played after a stop.

### 5. SHOULD MEND. After a second stop the player is told that unsaved play is lost and to reload, while the page holds the only copy and can hand it over
`game.ts:402-408` does not look at `kept`.
- Steps (`p5` with no storage, `p19` with storage full after founding): play two months, let the engine stop twice.
- Told: "…Reload the page to open an earlier save if there is one. What was not saved is lost." Settings then says "Reload the page, then open one of these saves", with no save in the list in `p5`.
- Yet "Download a save file" on that page still gives `Quarry-Lane-Bank-2026-09.denovo`, the last month checked. A player who does as told throws two months away.
- The first stop does say to download a file; the second should too.

### 6. SHOULD MEND. Two rules that keep progress safe have no test
Both work; each was taken out and nothing failed.

| Taken out | Tests run, all passing | What then goes wrong |
|---|---|---|
| Both `taken` guards in `write` (`game.ts:188,197`) | the six unit files below; `tabs`, `interrupted`, `save-list` specs | A save still under way at the take-over lands in the other tab's game (`p20`: a third slot appears) |
| `transaction.abort()` for a late write (`db.ts:125`) | `tabs`, `saving` specs | Storage that stalls past 15 s writes the slot after the player was told "Not saved" (`p12`: slot 2 appears) |

`p20` and `p12` are ready to be made into tests.

## Small, new
7. In a tab taken over, Settings blames the browser: "Save game" gives "The browser may be out of storage or in private browsing", and "Save and leave" gives "could not be saved in this browser". The cause is the other tab (`Saves.tsx:42,196`; `p8`).
8. After Escape or Cancel on "This game is open in another tab" the focus falls to the body: the button that opened it was disabled while busy (`Title.tsx`; both themes).
9. "Open in another tab" in the banner names a state but reads as something the button will do (`OtherTab.tsx:46`).
10. The file offer says "there is nothing to come back to" where an earlier autosave is still there (`p19`: July).
11. "Keep a copy" drops a draft on the page in silence: the screen is made again for the new game id (`p4`).
12. "This page could not be shown" prints the raw fault ("Cannot read properties of undefined (reading 'map')"), which is not plain words.
13. `save-limits.test.ts` "refuse a header that claims to be longer than any is" passes with the rule taken out: the file is `corrupt` for another reason. Also not caught by the unit files: one file at a time across two revisions (`game.ts:137`), the hash check in recovery (`:342`), the slot's hash on export (`:229`). `tabs.spec.ts` does not catch the release of a claim not used (`:504`).

## Older faults, not of this change
- The title screen's list is never refreshed: after another tab has played on, its main button offers a month that has rolled off, says "This save is no longer in the browser", and goes on offering it (`p18`, tab C). The new message between tabs could mend it, and it is what makes finding 1 easy to meet.
- In one tab, opening an old save and playing three months rolls away the later months' autosaves. Settings says that the last three are kept, not that they are shared between lines. The builder lists it as default 5: the owner should see that row.

## Checked and sound
- **The check before saving.** It calls the same `stateProblem` and `checkBank` as a load. On shipped data at months 0, 1, 12, 24 and 36: no false refusal, the state's hash unchanged by asking, and every file opened to the same hash. A refused state writes and rotates nothing (unit tests, caught when the check is taken out). Cost here 25 to 390 ms, beside about 2 s for a save made the tools' way and 1.0 to 1.7 s for a month. A browser build ran at the same time, so these are not acceptance figures.
- **Compression.** Silent, failing, swallowing and missing compressors fall back from the same bytes (test read and mutated).
- **Late answers.** A 22 s storage stall gives "Not saved" after 16 s, and nothing lands later.
- **Tabs.** Take-over during a month and during a save; a frozen tab taken from and woken writes nothing; a copy leaves the original's slots alone.
- **Lines.** Slots with no `line` open, go on, and begin a new line from an older one. Recovery's order, its origin and its offer of another line are each caught by a named test when broken.
- **Limits.** In config with their reason, above the largest games measured. A 1.7 MB file holding 390 MB of nested lists was refused in 2.7 s, with the page alive and the open game as it was.
- **Boundaries.** Missing map file: list at once, in light, and in dark at 200% text. A failing screen leaves the shell, other pages and months working, and going elsewhere clears it. Nothing reloads by itself.
- **Inherited tests changed.** `host`, `recovery`, `client`, `interrupted`, `save-list`: each change is justified. Comparing the header, hash and loaded state in place of compressed bytes loses nothing that matters.
- **Mutations.** 25 against six unit files (`lines-of-play`, `unsavable`, `recovery`, `compress`, `client`, `save-limits`) and 4 against browser specs. Survivors not named above are a doubled guard (`broken` in `write`), a redundant clear of `kept`, and the pause in the browser's compressor. Lists: `reviews/e/mut.txt`, `mute2e.txt`, `mute2f.txt`.

## Not checked
- Memory was not measured; the builder's figures are untested. I only read the releases and transfers.
- Any browser but Chromium; a real crash of a tab; deletion while an import runs; three tabs taking from one another.
- The graphics failure, `worker-src 'self'`, storage that comes back and no-storage founding: the builder's tests were read, and those in `saving.spec.ts` passed here only with the abort taken out. `trouble.spec.ts` was not run.
- The kit's `browser.py` was not run; its `tabs` steps were played in my own scripts, with both answers. Unit C, the pinned games and the whole suites were left alone.
- `01_architecture.md` §§6 and 7 still describe the old behaviour, as the builder says; that is the coordinator's to write.
