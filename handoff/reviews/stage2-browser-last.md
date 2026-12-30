# Last look: stage 2, Unit E

At `d0f7236e`. The change read is `756d7a20..origin/claude/review-9-unit-e` (`56e52124` does not resolve here). One source file, `denovo/apps/web/src/state/game.ts`. Played with `e2e/zz-r4i.spec.ts` on a fresh production build, one worker, the invented data. Output: `reviews/e3/last.txt`. The copy's source is untouched.

**Verdict: PASS.** A and B are mended. One small new finding, on the safe side.

## New finding

**SMALL. After a storage failure of a moment, a stored position goes on being called "Not saved", and "Retry autosave" does nothing** (`q5`)
- Steps: the position is saved. Press "Save and leave" while two reads of storage in a row fail: the look-up, then the write that follows it. The dialog says that the game could not be saved, and stays in the game. Storage answers again.
- The slot is there, but the banner stays at "Not saved. Keep a save file". "Retry autosave" changes nothing and says nothing.
- Cause: the retry now goes through `checkpoint()`, which finds the slot (`game.ts:279`), returns true, and leaves `autosave` at `failed`. Before this change the retry wrote and set "Saved".
- Nothing is lost: leaving works, and by reading the next month or change clears it. Setting `autosave: 'saved'` where `stillSaved()` answers yes would close it.
- Where storage fails for longer and then comes back, Retry works and the banner says "Saved" (`q4`).

## 1. A and B

| Played | Result |
|---|---|
| Four looks at a named save (`p21`) | Slots 2, 3, 4, 5 before and after. The main button still offers October |
| Four times through Continue (`q1`) | Unchanged |
| Four switches from save to save, no title screen between (`q1`) | Unchanged |
| An import left, then looked at three times (`q1`) | One slot, written when it was opened, and no more |
| Taken over and played on three months while the first tab opens it (`p24`) | The first tab says "this page alone has it" at once, and closing is held |

## 2. "Nothing is written where the position is still in storage"
I found no way to a position believed stored that is not.

| Tried | Result |
|---|---|
| Leaving while another tab deletes that slot (`q2`) | The slot goes and nothing is written in its place. In my run a named save held the same position. Where the slot is the only copy, the position is lost: the player has just deleted it, after "This cannot be undone". Deleting it a moment after leaving does the same |
| Leaving while another tab rotates it (by reading) | Not possible with locks: the leaving tab holds the game until it has closed. Without locks only an older autosave of a line can go, as it could after leaving |
| A named save the only copy, deleted in the same tab (`q2`) | "Not saved" at once; leaving writes an autosave |
| Changed and changed back, from a named save (`q3`) | An autosave with the first hash is written on the new line; the named save stays |
| A month played and at once left (`q3`) | The month is in storage |
| Storage failing as the player leaves (`q4`) | "Could not be saved", the game stays open, closing is held |
| A take-over while a month is still being saved on leaving (`q3`) | Nothing is written into the other tab's game. The first tab stays, says that this page alone has the position, and is held |

The look-up reads the list's row, not the file itself. Both are written and deleted in one transaction, and the hash is compared, so I found no way for one to stand without the other. A file damaged on the disk after it was written would no longer be healed by leaving; that was luck before, not a rule.

## 3. Another line's newest autosave
Never taken. One game, 14 saves opened at random, up to three months played from each, some left and continued: six lines, and after every step the newest autosave of each was there and no line had more than three (`q6`).

## The changed inherited test
`unsavable.test.ts` now marks the position as changed before it breaks the books. Justified: a position that is stored was checked when it was written, and in the game nothing alters one without a change of revision.

## Not checked
The shipped data in this round, other browsers, a tab truly asleep, memory.
