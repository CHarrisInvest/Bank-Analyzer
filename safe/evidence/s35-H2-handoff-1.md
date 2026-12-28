# H2, first part: the last look at every screen outside Businesses (copy `side/h2`, under `denovo/`)
CHECKPOINT: Businesses follows. No result of a game, saved field, pin, budget, timeout or refusal changed; no existing test weakened. packages/sim untouched; `words.ts`, `restart-words.ts`, `closing.ts`, `hand-on.ts`, `pay-in.ts`, `business-orders.json` untouched.
The list: `s35/H2-list.md`. Measured: 72 screens in 21 games, both themes, 1280 and 1440, 200% text, reduced motion, the dense ones in three densities, with axe-core (from the scratch folder, no dependency) and checks of my own. Then looked at, in contact sheets.

## Found and mended
1. **The window itself scrolled, and the bar with it**, on Structure and CRA (by some 500 px): lines for screen readers alone stood outside the scrolling part. `.content` holds them now (`Shell.module.css`), so for every screen.
2. **Focus lost**: after Continue, and as the summary of a run is closed. Both give it back (`Shell.tsx`).
3. **Summary of a run**: a list scrolled inside a box that scrolled, and nothing showed that there was more. One scroll; every dialog longer than the window has a shade at that edge; "The last month’s are under Changes" stands before the alerts. Dialogs grow with the text.
4. **Text at 200%**: tables on the changed screens ran out of their panel, or were cut without a word and out of reach of the keyboard. 44 tables now say, where they are wider than their place, "More columns across", and take the focus (`TableScroll plain`). Panels side by side go one under the other. Badges M, P, D and the counts grow (they cut "14").
5. **1280**: the companies of the group hid their last columns, the heading "Amount" broke as "Amou / nt", balances on Lending > Products ran over the next cell.
6. **Contrast**: the links under the tabs, and "Capital plan" on Corporate, were 4.34:1 in the light theme.
7. **Menu beside Continue**: the stop showed no box until it was ticked.
8. **Words**: "1 months left" (four screens, and the change list's days and months); "In force now — "; "Oct 2028 to Oct 2028"; "·" in 14 places of Corporate and the capital plan; names cut in Reports and the application history.
9. **Home**: links at one edge, however long the name.

## Answers to the notes
- Minus sign: already whole (B3); measured everywhere, none parted.
- **One name for a business in the change list**: done. A line a family signs carries the business's number, so it is called as the business is ("Settlement company"). Without the number the family's name stays.
- **Approval about to run out**: a line under "Dates ahead" from the day it is known ("its approval runs out unless you renew it in that month"), by the rule of the business's own page. A date and no answer, so the optional stop does not change.

## Tests
- New `e2e/looks.spec.ts` (9) with `e2e/looks.ts`: one check over 42 screens, the menu and three dialogs, in both themes and at 200%: cut, over its panel, over other text, parted, faint, out of reach, moving, window scrolls, "1 months", banned marks. It failed on 1, 2 and 3 before they were mended.
- `home-words.test.tsx`: +2 (the approval left alone and renewed, both played; one name). `risk-lines.spec.ts`: one line more (Disasters). `business-games.ts`: `expired` takes `before`.
- `visual.spec.ts`: 26 new names, 52 images; `s35/H2-images.md` lists new and changed ones, found by comparing this machine's images of Stage 34 and now.
- Run: Playwright 99 of the neighbours (97 passed; the other two were faults of mine, mended and passed since, the 97 not run again after it), looks 9, visual 50 (images only). Every control of 24 screens has a name, a way there by keyboard, and guidance where it sets something. Vitest 801 of 801 in 66 files (the app's touched and neighbouring tests, all of config and ui), on the final text. Types and lint clean.

## Left, and reported
- **"Queued · No election", "Queued · BHC", "Bank · Arbor & Vale Ratings"**: marks 19 §10 bans, read by `corporate.spec.ts`. Two words of that test would change.
- Older, not mended: headings go from level 1 to 3 on every page; column charts overlap their labels at 200% (their data table is there); arrows and sparklines do not grow; Corporate's older sentences are terse ("Two consecutive quarters below 20 risk CEO dismissal"); "Autosave #1 · This game".
- Plan > Forecast over 24 months hides its last column at 1280 by 40 px, and says so.
- **Not looked at**: Businesses (second part); LeaveDraft's question; forced colors; Edge itself. After the last three small changes the images were not made anew: the final comparison is made after the second part.
- For the records: CLAUDE §8.7 if wanted: `TableScroll plain`, `looksRight`.
- Most telling: `H2-look/home-200.png`, `structure-group.png`, `recap-answer.png`.
