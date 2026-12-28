# Review of piece 2 (accessibility), copy rv4: FAIL
Two BLOCKING, each a small mend. My specs are in `s36/rv4/specs` (they go back to `apps/web/e2e`; `s36/rv4/pw.sh` runs them, `serve.mjs` serves the builds: 5201 this piece, 5291 the index before it). The copy is as it was.

| Row | Result | How I know |
|---|---|---|
| 16 (141) | PASS, but N1 | 97 pages at 200%: 25 tables at 1280 (light), 1024x600 (touch) and 1440 (compact), none shows fewer rows, no row off its place. Real data (3,241 counties, 4,249 banks, 3,226 to choose from), 1280 and 1440: rows seen 8 to 8, 11 to 12, 5 to 6; row 1,500 stays on top through 200% and back; sorted, a row in use, PageDown, Ctrl+End and Home stay in the window; filtered to nothing is right. The wheel goes on to the page. Nothing wider than the window at 1280 and 1440. Peers whole at both |
| 17 (142) | FAIL | The focus is kept: `focus-kept` passes, and mine with three changes in a row and at a sixth of the speed. But the page is thrown about (B1) |
| 18 (140) | PASS, but N2 | No level skipped on 97 pages, nor on 20 pages each of six more games with their records open, a closed bank, a removed CEO, a market with a failed bank. Alerts: right in the month and in a run of 24 months of four games, two of a family closed together |
| 19 (145, 149) | PASS | 8 deliberate errors, all caught |
| 20 | FAIL | B2: `every-screen.spec.ts:123` fails by chance. The other 10 tests pass |
| 100% unchanged | PASS | Place, size, weight and color of every text and the box of every table, panel and chart, before and after, 97 pages, 1280 comfortable dark and 1440 touch light: only "Banks based here" in Network > Expansion planner (wider, as told) and the hour of a save |
| Engine | PASS | `packages/sim` has no change; no new request in the screens |

## BLOCKING
**B1. Applying or discarding throws the page down by a third of a screen or more. New in this piece.** `DecisionPage.tsx:71`, `left.current?.focus()`. The bar is sticky; the browser scrolls to where its line stands in the page, at the end of the controls.
- Change something, click the button that applies. Scroll of the page, before and after: Bank > Capital 391 to 739, Funding 1364 to 1712, Pricing +360, Deposit rates +360, Loan sales +360, Delegation +441, Workouts +561, Loans kept one by one 355 to 1100. On the build before, 0 on each of these but Delegation (-20). Of 23 screens tried, 19 move by more than 100 px, against 2 before.
- What the player was editing leaves the window, by mouse; the same line of code runs for the keyboard and for Discard. Show: `zz-mix.spec.ts`, "mouse".
- With `focus({ preventScroll: true })` in a trial build the focus still arrives, and those pages stay (Delegation -20 as before). No test holds the scroll: `focus-kept` asks only where the focus is.

**B2. The known failure, traced: an arrow key can leave the focus one row behind. Older, but a player can meet it, and the new test falls on it.** `DataTable.tsx:283-343`.
- Cause, seen in a build that logs it: `focusWanted` says that a cell is wanted, not which. A key sets it and asks for row 44. If the effect of the drawing before (row 43, still pending after a scroll) runs first, it finds its own cell 43, takes the wish and focuses 43 again. Row 44 is then drawn with nothing wanted. Log: `moveTo 51`, `effect of row 52 takes the wish`.
- Not the five frames: with 500 tries it still fails (3 of 8 runs). Nor `scrollIntoView` or the wheel. With the wish remembering its row and column: 0 of 16 runs.
- Processor slowed six times, 28 keys a run: at 200% 3 of 6, 3 of 8 and 4 of 8 runs lost; at 100% 1 of 8; before this piece at 100% 2 of 8. (`packages/ui/src` of the index is that of 2434a8d9; at 200% that build loses the focus to the page altogether, 8 of 8, which this piece mends.) Keys 20 to 170 ms apart, slowed: 20 of 283 presses, and 17 of 293 before. At full speed: 0 of 424 and 0 of 437. But the test itself failed here unslowed, on row 46, as on GitHub.
- What the player suffers: the ring is on one row and the keys act on the next. Ring on "Community investors 17", Ctrl+C copied "Community investors 18". Enter and Space read the same `activeRow`, so they would open or choose the wrong row (by reading). The next arrow skips a row. The focus never falls to the page this way.
- Show: `RATE=6 SIZE=200% zz-trace.spec.ts`, `zz-conseq.spec.ts`.

## NON-BLOCKING
- **N1. A new bank's counties show fewer rows at 200% in a window under about 700 px high.** `NewGame.tsx:118` `COUNTY_ROOM`: the step's own least height (420 px) leaves the list more than the formula says. 1280x680: 11 to 10.3 rows; 1366x657: 11 to 9.6; 1280x600: 11 to 7.8. From 720 on the same. Not blocking: the row names 1280 and 1440, and the list stays long.
- **N2. The figures at the side of a chart lose 2 to 3 px at 200%.** `CategoryCharts.tsx:59` measures them in ordinary digits; the chart draws digits of one width, and "1" is wider so. "$1.00M" (Deposits > Composition, Securities, a closed bank) and "+10.0%" (Interest-rate risk) run out of their chart by the project's own `chartFaults`; the test's game has no such figure. Still readable, and better than before.
- **N3. No test holds the names of alerts in the summary of a run** (`host.ts:362`): with `named` taken out there, `alert-names`, `home-words` and `answer-stop` pass. It is right today.
- Older, not of this piece: at 1024 px and touch density some pages run over the window at 200%; "Under 0.1%" (Disasters) and, at touch, the figures of Deposits > Composition are cut at 100%.

## Deliberate errors
22 of mine, 21 caught: 8 on row 19; alerts 3 (one missed, N3); chart names 3, windows' level, toolbar's height; in the browser height, panel level, focus, a peer heading, the row held as the text grows, a rare record's column.
Changed tests: `firstHeading` is as strict as the wait it replaces; `record-tables` only gains.

## Not run
The whole suite, `visual.spec`, committed images, a screen reader, Edge on Windows. Mouse on 23 of the screens that decide (the others offered my script nothing to change). Keyboard Apply was not measured for scroll. Real data: a new bank only.
