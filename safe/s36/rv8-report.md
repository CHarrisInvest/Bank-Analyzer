# Recheck of piece 2 after correction round 1 (copy rv8): FAIL
One new BLOCKING, made by the mend of B1. B1 and B2 as reported are gone. My specs: `s36/rv8/specs`, run by `s36/rv8/pw.sh <new|old> <spec>` (`new` = this copy, `old` = its five source files as in 4f8436c9). The copy is as it was (tree c41d5154).

| Finding of rv4 | Now | How I know |
|---|---|---|
| B1, the page thrown by Apply or Discard | GONE as reported | rv4's `zz-mix` by mouse, 1280x800, 100% and 200%, every screen it could change something on: the button moves by at most 29 px (100%) or 78 px (200%), rv4 had 355 to 1100. `focus-kept` 7 of 7. But see N1 |
| B2, the ring one row behind | GONE | rv4's scripts at a sixth of the speed: 0 of 24 runs lost (100% and 200%), 0 of 563 presses behind. On 3,226 real counties at 100% and at 200% slowed: arrows held 70 times, pages 60 times, Home, End, Ctrl+Home, Ctrl+End all end on the right row |
| N1, a new bank's counties | GONE | Real data, 3 densities, 9 windows from 1280x500 to 1920x1080: same rows at 200%, or half a row less in compact, as told |
| N2, digits in charts | GONE in what I measured | "$1.00M" is now measured 7 px wider. Two games at 200%: no fault. The comment in `axis-labels.ts:5` is not exact: a drawn digit is 16.3 px, the "8" measured 15.3, so "$111.1M" is still 5 px short; the 8 px of room covers it |
| N3, names in a run's summary | GONE | With `named` taken out of `host.ts:364`, 4 tests of `alert-names` fail |

## BLOCKING
**N1. The line that keeps the focus pulls the page away from a player who has scrolled on to read. New in this round.** `DecisionPage.tsx`, the `ResizeObserver` added after the focus effect: `if (at.top < seen.top || at.bottom > seen.bottom) line.scrollIntoView(...)`. The line keeps the focus after Apply, and scrolling does not take it away. The code asks only whether the line is outside the window, not whether it was the change of height that put it there. So any later change of height brings the page back down.
- Show (`zz-pull.spec.ts`): text at 200%, change a setting, click Apply, wheel up 900 px to read, Ctrl+Enter (the game's own key for a month). Where the page stands, before and after: Delegation 7665 to 9319, Staffing 1860 to 2612, Technology 2129 to 2832, Rate risk 7593 to 8265. On the build before: 7683, 1941, 2161, 7593.
- Without any month, at full speed: Rate risk 7430 to 8143, when the engine's late answer comes about 0.3 s after Apply.
- By keyboard alone (Apply with Enter, PageUp twice, Ctrl+Enter): Technology +545, Rate risk +440; the build before +32 and 0.
- Not only at 200%: at 125% in 1280x800 Delegation, Technology and Rate risk; at 100% in a 1024x768 window Delegation 1733 to 3252, Funding +706, Rate risk +629, Staffing +644, Technology +630. No pull at 100% in 1280x800, 1280x450 or 1180x768, where the bar is held at the foot.
- Why blocking: it is B1's harm again, up to two windows' height, in ordinary play, for the readers this piece is for. No test sees it: `focus-kept` never scrolls away after Apply. (`businesses/line/2` jumps by 203 px in both builds: older.)

## NON-BLOCKING
- **N2. A wish that never comes sends the next arrow far away.** `DataTable.tsx:399`, `wanted.current ?? { row, column }`. Enter on a row while a later row is still wanted chooses that row, the list scrolls back to it, and the wished row is never drawn; the wish stays. The next arrow counts from the wish: ring and choice on 18, ArrowUp goes to 43. Real keys, speed cut to a twentieth, 40 ms apart: PageDown three times and Enter 2 of 10, Ctrl+End and Enter 1 of 10; the build before 0 of 20. At a sixth of the speed 0 of 30, so a player hardly meets it. `zz-race.spec.ts`.
- **N3. The guard that only the line with the focus is brought back has no test**: without `document.activeElement !== line`, `focus-kept` 200% part 1 passes. A test for N1 should hold this too. The touch height of the counties (566) has none either.

## Tests and deliberate errors
- `focus-kept` is stricter than before: screens by name, by mouse too, scroll held. Longest part 41 s here, 104 s at two and a half times, limit 170. `every-screen` 9 of 9, longest 24 s (limit 150); only windows were added to it.
- 20 errors of mine, 14 caught. Missed: the two of N3; `asDrawn` not used by the chart (told in the handoff); three in the table that change little or nothing (wish dropped after five frames, PageDown and a header's sort by the active cell).
- Also right: touch (a tap chooses, the list stays), a state chosen from outside while a row is wanted, typing in the filter, another cell taken, Tab.

## Not run
The whole suite, `visual.spec`, a screen reader, Edge. A table in a window: no file holds both a dialog and a `DataTable`, so by reading only. A second change while Apply is under way: by reading only. The pull was not tried on the screens my script could not change (Expansion planner, Active businesses).
