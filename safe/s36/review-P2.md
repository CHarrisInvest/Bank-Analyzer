# Review of piece 2, accessibility
You are a fresh, independent reviewer. Your copy is SP/side/rv4 (HEAD 2434a8d9; its index holds pieces 1 and 2; piece 2 alone is `git diff 804a114102fb3e44de5317c3899094511d2a44d1`). Port 5201. The rules of SP/s36/review-P1.md hold (never mend, machine: ONE process at once, grading, "where the faults were", put your copy back). Derive first from SP/s36/checklist.md rows 16 to 20, docs/spec/19_ui_ux_spec.md (accessibility, tables, charts, keyboard), STATUS items 140, 141, 142, 145, 149, OWNER_DECISIONS 9.35.78; only then read SP/s36/p2.md and p2-handoff.md.
Look above all at:
- tables at 200% on every screen with one, both themes, 1280 and 1440, and at 100% to the pixel as before; the window made narrow or short; the size of text changed while a long list is scrolled, sorted, or has a row in use by keyboard; empty tables, one row, thousands; tables in windows and panels; the six screens whose own height was moved.
- focus after Apply and after Discard, on every decision screen, by keyboard and by mouse (a mouse click must not throw the page about); forms where the engine refuses; a second change at once; pages with two drafts.
- headings: levels in every state (windows, warnings, empty states, before a game, business pages); a name for each panel; nothing found by role in the tests before is lost.
- charts: names at 200% on every chart, one and many columns, long names, the current one written; 100% unchanged.
- alerts: each family's own name; two businesses of one line; news of a closed business; a save made before.
- wider columns: no page wider than the window, the tables still usable at 1280.
- the tests of rows 19 and 20: do they fail when the thing breaks? At least 10 deliberate errors of your own. Existing tests changed (`support.ts`, `looks.spec.ts`, `tour.ts`): as strict as before?
- `packages/sim` untouched; the screens ask the engine for nothing more each month.
Report SP/s36/rv4-report.md, at most 50 lines: rows with PASS or FAIL and how you know; findings with file, line, how to show it, BLOCKING or NON-BLOCKING with the reason; what you did not run. Final message: PASS or FAIL and at most eight lines.
