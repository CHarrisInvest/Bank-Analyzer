# Last recheck of piece 2, after correction round 2 (copy rv11): PASS
No BLOCKING. rv8's N1 to N3 and rv4's B1 and B2 are gone. My specs: `s36/rv11/specs`, run by `s36/rv11/pw.sh new <spec>`; results in `s36/rv11/*.txt`. The copy is as it was (tree 8cfc7628, no file differs).

| Asked | Result | How I know |
|---|---|---|
| N1, the page pulled from a reader | GONE | `zz-all`: 36 screens, Discard and Apply, 7 settings: 200% by mouse, 125% by touch, 1024x768 by keyboard, each with a month after; 200% by keyboard and by touch, 100% and 1024x768 by mouse, each with a late answer. Next act in turn: wheel, a real scrollbar dragged, PageUp or PageDown, a click into a field, a link, a finger. Each call that brings the line back was logged: none came after the player's act. A scroll by finger was sent wrongly there and was done again on 9 screens at 125% and 200% (`u*.txt`): none. Another page opened at once: stands at its top. rv8's `zz-pull`, 5 settings: only `businesses/line/2` at 200% (203 px; older, both builds) |
| The page still moves in a month (up to 600 px of scroll) | Right | Measured on 4 screens at 200% and 1024x768: it is the browser holding what is read. At 200% the middle thing seen moved 0 to 35 px; at 1024x768 Participations 97 and 192, as text comes in above it, with no scroll by the game |
| N2, the wish of a table | GONE | rv8's `zz-race` at a twentieth: 0 of 30 odd. `zz-tab`, real keys: 3 ways to ask for a row, then Enter, Space, Ctrl+C, typing, Tab, Shift+Tab, a click, the filter, a sort, Shift, the wheel; 100% at full speed and 200% at a twentieth: ring, choice, copy and next arrow agree in all. Keys held 60 and 70 times: right |
| "The list goes back to that row" | No one is pulled | `zz-wheel`: a key, then the wheel 0, 15 or 60 ms later, then reading on: 0 of 85 pulled, at full speed and at a sixth. The list goes back only at a key pressed while the row is still awaited |
| N3, two tests | THERE | The touch height fails with 438 px. The guard's error was the builder's; I did not repeat it |
| B1, B2 | GONE | rv4's `zz-mix`, 100% and 200%: at most 78 px. `zz-trace` at a sixth: 0 of 6 lost |
| Row 17 on all 36 screens | MET | `focus-kept` 11 of 11. By Tab and Shift+Tab at 200% on the three screens whose controls shrink most, in 5 windows: the line has the focus and is seen, but for N1 below |
| Rows 16, 18, 20 | MET | `every-screen` 10 of 10; ui unit tests 106 of 106. Row 19: not touched by the round, not run again |

## NON-BLOCKING
- **N1. The line is left out of the window where it was not wholly in sight when the button was pressed** (`DecisionPage.tsx`, `pressed`). By mouse at 200%, once in the sweep: Active businesses, line 299 px above the window, the guidance seen instead of the controls. With the button near the window's top the line is cut by 28 to 35 px. By Tab, only in low windows: 1024x768 Active businesses (34 of 122 px cut), 1280x600 Safe boxes (18 of 81). The focus is kept and the next Tab goes on from there; whoever used the mouse knows what they pressed. This is the side the round was told to err on.
- **N2. A few lines have no test**: that the line must be in sight at the press (`waits = true` passes), that the height is kept up to date (`tall` never set passes), nearest edge against middle, and that a press beside the table ends the wish (the second half of "at a press of the pointer" passes with the listener on the table alone). The game does all four right.
- **N3. "End", then the list scrolled back by a script before the row is drawn, then an arrow, goes to the end** (rv8's `zz-wish`, at a sixth). With a real wheel: never seen.

## Deliberate errors: 15, 8 caught
Caught: focus with a scroll; every scroll judged; no focus on the line; touch height; the ring sent to the wish; only Enter and Space give up; no scroll back; Enter on the wished row. Missed: the four of N2; Shift, and Home and End, taken for giving up (little or no effect); acts never told, in the 125% reading test alone (the scroll listener covers it there; "the line left with the focus" holds each act, by the builder's errors).
Changed tests: as strict as before. `countiesHeld` is the old code with the count as a number given (10 as before, 9 for touch); "waits for a row that is drawn late" lost only the part whose rule changed, and that part is now a test of its own.
## Not run
The whole suite, `visual.spec`, a real finger or screen reader, Edge. The wheel at a twentieth (out of time). In late months of two settings the two business pages had no bar and were passed over there; `focus-kept` covers them.
