## C. Screens, accessibility, platform

28 December 2026, Linux, Chromium 159 with no graphics card. **None of this proves anything of the laptop, of Edge or of Windows fonts.**
Base a1ee7088. "GitHub" is a machine of its own there, on the base, **before the mends of C1**; "here" is this shared machine.

### C1. Every screen

90 pages of the rail (`sections.ts`; `router.tsx` has two more, a business's page and a launch), the title and the eight steps of founding a bank.
New: `all-screens.spec.ts`, 10 tests, 5 minutes with one worker here: 97 pages of the game with five businesses at work, 12 of them again for a listed bank, and founding,
each in Vault and Ledger comfortable, Vault compact, Ledger touch, and Ledger comfortable at 200% text, at 1280 × 800.

| Asked by 19 | Held on | By |
|---|---|---|
| Both themes, three densities | every page, title, founding (each theme with two densities, not all six pairs) | `all-screens`; `interface` has all six pairs on 14 pages |
| Names of controls, reached by keyboard; a part that scrolls is a stop with a name | every page, title, founding | `all-screens` |
| Guidance of each setting | the deciding tabs | `walkSection` in `game`, `treasury`, `operations`, `risk`; `walkPage` on business pages |
| Focus kept or given back | the 36 deciding screens; dialogs, menu, launch | `focus-kept`, `looks`, `interface` |
| AA contrast of text, of drawn charts, of chosen rows | every page, title, founding, reckoned from computed colors | `all-screens`, `looks` |
| The same where a chart is a canvas, and of the map | not on screen: the colors come from the tokens | `packages/ui/test/tokens.test.ts` |
| A cue beside color | every page | `all-screens`; forced colors in three places, `looks` |
| A table beside each chart, opened by keyboard | the 13 pages that draw one in that game | `all-screens`; the map has Markets > List |
| Announcement | the lines "No changes to apply" and "Signed for …" of the 36 deciding screens; the month closed; a save that fails | `focus-kept`, `just-signed`, `playMonth`, `interrupted`. No test reads all 110 status and alert places, and no screen reader was used |
| Stillness when asked for | every element of every page | `all-screens` |
| 200% text | every page: nothing cut, over the window or over other text; as many rows of a table | `all-screens`, `every-screen` |

One test makes ten such faults on purpose and holds that each is told.

**Looked at by eye:** 302 of the 462 pictures of the visual tests, from GitHub: all 231 of Ledger and 71 of Vault; the Vault tour (116) and 32 of the Ledger tour's 116, on the supplied data at 1440;
114 whole pages at 1280, in Vault, in Ledger, and in Ledger at 200%: Businesses with five business pages and a launch, Risk, Plan, Reports, Home, Delegation, and all of Corporate for a listed bank.
Nearly all on contact sheets, 440 to 640 px a picture: such a look finds what is cut, empty or out of place, not a pixel.

**Faults found, none about money in play, and what became of each:**

| Fault | Now |
|---|---|
| Founding, "How it opens", at 200%: a way's costs lay under the card beside it | mended: the cards stand under each other when the text needs it |
| Founding, "Name and charter": the window scrolled with its bar, at 200% and in touch | mended, one line |
| Marketing > Overview: "Reach this county too" ran out of its button, every size | mended |
| Lending > Material loans, and property held on Workouts: "1 months ago" | mended |
| Credit quality, Pipeline, Portfolio, Material loans: a figure worth a look was amber and no more | mended once, in the table: a warning mark as tall as the text stands beside it, named "Worth a look" |
| Settings > Save and load: "Autosave #1 · This game" | mended: "Autosave #1, this game" |
| Plan > Capital plan: "Bank LEVERAGE", "Bank TIER1", "leverage" | mended: "Bank tier 1 leverage", "Group common equity tier 1", in a column as wide as before |
| 79 tables of 31 older screens could be scrolled by keyboard only because this browser allows it, without a name or a word that they go on | mended once: they use the scroll box the newer screens have, which now takes its panel's title as its name |
| Lending > Products in touch: the heading "Offer" is a little wider than its cell | left. Phase 12 |
| Reports: five headings cut short, on Per share, Changes in equity and the holding company's schedule | mended, one line of widths, and held by a test over every report of a listed bank |

**What the mends changed at 100%:** 93 pages in both themes, before and after, compared to the pixel: 82 the same. Not compared: the five headings of Reports, mended after. Changed: the four above (Overview, Credit quality, Capital plan, saves), and seven where a table that already ran past its panel
now says "More columns across" in a line above it (Markets map and list, Branches and offices, Staffing, Technology, Back office, Hedges; 22 to 153 px were out of sight at 1280, none but 3 px at 1440).

### C2. Recovery on screen

| What breaks | Held by |
|---|---|
| The engine stops as an order is signed, before or after it has it; during a month; the forecast's worker | `interrupted`, `save-list`, `corporate`, `forecast` |
| A save cannot be written; a load is refused; the list's record fails | `interrupted`, `recovery`, `save-list` |
| A late answer | `interrupted`, `just-signed`, `corporate` |
| Reload, export, import, the same game to the last bit | `interrupted`, `recovery`, `save-list` |

**Item 154, closed.** On the base, Continue pressed before the engine has the settings asks, and goes on saying "without them" once they are in force. The first mend said "Your changes are in force", which the review showed to be false where the changes had been left by the browser's Back,
or dropped by the engine's answer. Now the question says whether changes wait on the screen and what Continue plays, and never that a change is in force. While some wait it plays the month "with only what you have applied", which holds too where it is pressed before the engine's answer:
the month waits behind the order, and is played with it. It also says how far it plays: a month, 12 months, or to the quarter end. `on-its-way.spec.ts`, 5 tests, the review's two cases among them. The three things no test held are held by `after-signing.spec.ts`:
an insurer's cover signed and withdrawn, a figure out of bounds typed after signing, a refused launch.

**Known and left, older:** what is changed on a deciding screen after Apply and before the engine's answer is dropped by the answer (`onApply` in `state/use-decision.ts` clears the whole draft), and the screen says only "No changes to apply". It is rare, and nothing false is said. Phase 12: keep a draft that is no longer the one sent, as the business forms do.

**Item 153, at 200%.** 48 presses on eight screens at 1280 × 600 and 1280 × 800: with the button whole in the window or cut at its foot, the line is in full view (32 of 32).
With two fifths of the button left at the top edge it is not (16 of 16): it stands 24 to 67 px above. It has the focus and is announced. Acceptable as it is.

### C3. The production build on the supplied data

Two tours exited 0 with no console error and no page error: Vault and Ledger, 116 pictures each (106 before; the tabs of Businesses, a launch, Safe boxes, Industry > Businesses and the map were missing).

On GitHub, a ten-year game (state hash 51a5881f26086403), one cold and one warm visit at 3, 10 and 30 saves:

| Measured on Linux | Budget | Phase 8 | Now |
|---|---:|---:|---:|
| 75,000 rows, sort, ms, seven trials | 150 | 50 to 111 | 33 to 55 |
| 75,000 rows, filter, ms | 150 | 32 to 75 | 26 to 45 |
| Compressed bytes through Home (local gzip) | 15 MB | 12,343,487 | 13,516,506 |
| Title, cold, median / slowest ms | 4,000 | 466 / 508 | 500 / 525 |
| Open the ten-year game, cold | | 3,701 / 3,849 | 4,231 / 4,243 |
| Save | | 3,008 / 3,026 | 2,441 / 2,494 |
| Preview of an edit | | 925 / 992 | 869 / 869 |
| Continue, cold; warm | | 1,438; 900 | 2,355; 2,387 |
| Plan; range of outcomes, cold | | 321; 7,479 | 283; 5,383 |
| Capital plan, cold | | 2,483 | 2,400 |
| Engine's worker, largest sample, MB | 600 | 307.35 | **597.16** |
| Forecast's worker, largest sample, MB | 600 | 182.71 | 180.36 |

- **Memory is the finding here.** The engine's worker sampled 580 to 597 MB from the capital plan to the next month, twice Phase 8's: 508 MB of it buffers, which fell to 237 MB as the month was played, so most were waiting to be let go. A sample is no peak, so 600 MB may be passed between samples. No fault is shown; the cause was not looked for. Phase 12's memory trace, or sooner.
- Continue takes 1.0 to 1.5 s longer than in Phase 8, with Phase 9's rules in it; the month alone is held by S1.
- The map drew 23 to 25 times a second in software, which says nothing of a graphics card.
- What the mends could move: a few hundred bytes of the transfer and nothing measurable of the rest. The grid gained one test for a mark in each cell drawn. Not measured again.

### C4. Item 146: companies in debt on the supplied data

Groups made by orders alone; the production build timed on GitHub from the press to the page's first panel and to its last word, seven times. "Here" was loaded by others.

| Group | Engine, median ms | Page whole, median (slowest) ms | Here |
|---|---:|---:|---:|
| Holding company past its bills, Structure | 221 | 238 (431) | 644 (1,198) |
| Three companies whose bills wait, Structure | 282 | 337 (592) | 981 (1,548) |
| Two companies closing in debt, Structure | 62 | 118 (219) | |
| Three companies whose bills wait, Home, first visit of a month | 235 | 438 | 1,113 |
| The same, Home again in that month | kept | 41 (56) | 199 (259) |

The first panel is drawn in 9 to 22 ms on GitHub. Item 146 may be closed: under what STATUS says (0.8 to 1.9 s; up to 2 s), and those figures return only on a loaded machine.
A fourth group, made for the invented data, never runs dry on the supplied data and was left out.

### C5. What only the owner's machines can show

- **Images.** 106 are committed, 53 a theme. The visual tests now ask for **462**, 231 a theme: comfortable 204 at 1280 and 1 at 1440, compact 11 and 2, touch 11 and 2. All 106 names are still asked for; 356 are new. Nearly all 106 differ, for the bar at the top.
  Commands: README, "Windows Edge reference refresh (W12)", whose counts (306, 200 new, and 106 a tour) must become 462, 356 and 116. Two pictures were taken while the page still said "Calculating" (`business-approval-ran-out`, `corporate-parent`), so they may differ from run to run: their tests should wait for the answer before Windows takes them.
- **Laptop.** README, "Accelerated laptop evidence": 60 frames a second in drag and zoom, a county picked within 16 ms, first screen within 4 s, and memory with native allocations.
- **Question for the owner.** 8.15.11 (18 December) speaks of "the outstanding W12 refresh and accelerated Chrome exercise", before the release candidate, and says these checks "no longer block Phase 9". By its words it covers what was owed that day:
  the images of Phases 5 to 8 and the laptop exercise. It does not name the screens Phase 9 added or changed since. STATUS and 19 §11 say "include subsequent screen changes", which are records, not the owner's words.
  *May the images of Phase 9's screens wait for Phase 12 with the rest?* Recommended: yes, one refresh for all, since every image changes again with any later change of the bar.
