# Recheck: stage 2, Unit E

At `426bd44b` (join-stage-2b), in the same copy. Paths below are from `denovo/`. The change read is `d204cfbc..756d7a20`. My scripts were played on a fresh production build with one worker. What they printed is in `reviews/e2/re*.txt`; the broken-on-purpose runs are in `e2/mut.txt` and `e2/mute2e.txt`. The copy's source is as it was (`git diff` empty).

**Verdict: FAIL.** All 13 findings are mended. The mend of finding 1 brings one new fault that should be mended, and leaves one small gap.

## New findings

### A. SHOULD MEND. Looking at a named save and leaving, with nothing played, leaves one more autosave each time, which the game never removes
- Steps (`p21`, twice): play to October with a named save "Mine" at September. Return to the title screen. Load "Mine", then Settings, "Return to the title screen", "Save and leave". Repeat.
- Before: slots 2, 3, 4 (Mine), 5. After four looks: 4 (Mine), 5, 6, 7, 8, 9. Slots 6 to 9 are four identical copies of "Mine", each on a line of its own.
- The looks also remove slots 2 and 3 of the line left, though nothing was played on another.
- Cause: opening a save that is not the newest of its line starts a new line (`state/game.ts`, `open`: `goesOn ? … : newId()`). `close` then calls `checkpoint(true)`, which writes although `savedId` still holds that very position. `rotation` (`persist/db.ts:156`) finds nothing on the new line, so it writes, and keeps every line's newest for good.
- New with this mend. Before it, saves of one position took each other's place and a game had three autosaves at most.
- A game on the shipped data made a file of about 25 MB from its first month in my earlier run, so ten looks cost about 250 MB. A full browser then says "Not saved".
- The new rule accepts one file for each line *played*. This is one for each look. Leaving need write nothing where `stillSaved()` is true, as is already done for a tab taken over.

### B. SMALL. One order of events in which a taken-over tab still says "in your saved games now" when it is not
- Steps (`p24`, with the answer to `loadGame` held back): tab A is opening the game. B takes it over and plays three months on the same line. Then A's opening ends.
- A says "The position you see here is in your saved games now", and closing is not held. Its slot is gone.
- `recheck` does nothing while `switching`, and nothing looks again when the opening ends. The same gap by reading: a take-over heard while a look-up is under way makes it return without an answer (`game.ts:185`).
- It rights itself at the next focus or the next save in the other tab (shown). A player who comes back to A after it has opened is therefore told the truth. It needs three months played within one opening, so I call it small. One `recheck()` when `taken` is set and when a switch ends would close it.

## The 13 findings

| | Now | How shown |
|---|---|---|
| 1 | Mended, but for B above | Roads below |
| 2 | Mended, **on the shipped data too** | `p15`: taken over at 2.2 s, A open at 2.9 s, B at 4.1 s. A says that it was taken over and cannot play; B plays and saves; one line in storage. Also `p1` |
| 3 | Mended | `p17`: slots 2 and 3 stood unchanged for 18 s, both tabs "Saved" |
| 4 | Mended | `p3`: Continue asks about the draft after the restart |
| 5 | Mended | `p5`, `p19`: the message names September 2026 and offers the file; the file is that month |
| 6 | Mended | Both guards taken out again: `tabs.spec.ts` "a save under way…" and `saving.spec.ts` "storage that stalls…" fail |
| 7, 9, 10, 12 | Mended | 10 played (`p19`). 9 looked at in light, and in dark at 200% text. 7 and 12 read, with their new tests |
| 8 | Mended | Focus is back on the button after Escape, both themes |
| 11 | Mended | `p4`: the draft is still there after "Keep a copy", and is asked about |
| 13 | Mended | The header limit, the two hash checks, one file at a time, and the unused claim: each broken again, each caught |

## Finding 1, road by road
- **An older month taken over** (`p2`): the later line keeps its newest save (slot 5, November, stayed through three months of the other line), and "in your saved games now" is true.
- **A stale title screen** (`p18`): the list is read again as the other tab saves; its button offered September, not July. The question names both months.
- **The same line taken over** (`p18`): the builder is right. Three months in the second tab take the place of the first tab's saves. The first tab is then told "this page alone has it", is held on closing, and is offered a copy or a file. True in the orders I played: after the take-over; during a month (`p25`); with a save under way (`p20`). The one exception is B.
- **Three tabs** (`p23`): A at September, B from August, C from September. A's slot went as C played its line on: A says so and is held. B's newest stayed: B says it is saved, and it is.
- **Rotation**: the newest of every other line stayed in each of these. Slots with no `line` count as the game's first (`p10`, `rotation.test.ts`).

## What the mends touch: sound
- **"Already there"**: the slot returned is the newest autosave of that line with the same state hash, read inside the same transaction. I found no road to "Saved" without such a slot.
- **The list refreshing**: rows keep their keys. Deleting names the save first, and opening one that another tab has open names both months. A row can still move by one under the hand as another tab saves; I did not try to time that.
- **The question to the other tab** ends within 0.7 s; "Take it over" waits for it. A tab still opening gives no answer, and the words say so.
- **A lock given too late** is let go of; drafts are cleared in another game and kept in a copy.
- 12 guards broken on purpose, 12 caught (the reading of `lost()` by the browser test alone).

## `interrupted.spec.ts`
Justified. With the order withdrawn, the state's hash is that of the last save, whose slot and bytes are in storage. Nothing need be written, so "Saved" is true. The lines after it still hold that a new order whose save fails says "Not saved".

## Correction to my first review, and not checked
- I wrote that a frozen tab was taken from and woken without harm. That test proves less than I said: here a tab "frozen" the same way still answered the other tab's question (`p22`), so the browser did not really stop it. A tab that is truly asleep is untested.
- Not checked: memory, other browsers, a storage actually filled by many lines, a browser that throws a tab away. `p8` was not played again.
