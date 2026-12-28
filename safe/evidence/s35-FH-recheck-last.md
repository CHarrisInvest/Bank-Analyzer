# Last review of F to H (the correction "fix-last", the joins, the tests): PASS. No BLOCKING
Copy side/rev-last, tree fa13d5ec, put back (same tree, no diff). Probes, texts, pictures: s35/rev-last/.

## Part 1: the change
| Finding | Verdict | How I know |
|---|---|---|
| r2a: assured while it runs out before the signed cash | GONE | `gap.save`, engine and browser: August 2029 "its cash lasts until September 2029 ... free, and stays so, only from December 2029". Played: unpaid in September, October and November, free in December. A second loan signed in August is told "no cash comes of it", and none came |
| r3: "ask for a smaller sum" on Structure where no dollar is taken | GONE | `low-66`, engine and browser: "agrees to no sum, however small" for capital and loans. All 6 low saves played 3 months on, and 5 other saves at 10 confidences: no sum up to $10M taken where it says none; "smaller sum" shown on none. The rule bears it out (`consent.ts:85-100`): at or under the bar every sum above nothing is refused |

**By play, every sentence set beside the months that came**
- The made bank that pays dividends: 635 pages, 305 random orders, 992 months up to the last signed cash. None untrue; 28 pages name a shortfall before the cash, in all four forms (lasts or lapses, then stays or lapses).
- Seven of the reviewers' saves: 293 pages, 118 orders. No shortfall untold. All that differed is the sale's price: told to bring nothing and it did (14 pages), or told to come and it found no price (3, two of them assured).
- Bills owed already, a sale 3 to 7 months out signed, with a small loan beside it where one was taken (five saves): 207 pages, off by the sale's price alone: 46 told to bring nothing and settled, 5 the other way. Small dividend and sale on the made bank: 126 pages, none untrue.
- The game's hash is the same before and after asking on all 928 pages where I compared it.

**The builder's default** (it owes already, the signed cash comes later: "With what is signed it pays its own debts ... free again from X"): right to leave, NON-BLOCKING. Read whole (gap-1.png) the panel says since when bills are unpaid, what the next month adds, that the supervisor restricts it if they stay unpaid, the month the cash comes, and the month it is free. Nobody would take it for free before X, and X was true. Not told: the loan payment missed in October. In `gap.save` nothing could mend that by then: loans signed in August or September settle no sooner than the sale, and playing them changed no month. With a sale six or eight months off a loan could bridge it, and the page names none; a rated holding company goes to the lowest grade meanwhile, also untold. Needs a rating asked for, bills unpaid and a far-off sale: rare.

**Errors of my own**: 8 in the new lines, 5 caught (the free month of the dip, the bar taken as exclusive, the month it stays free, `mostAtOnce`'s bar unworded, the dip a month late). Not caught, see 1.

## Part 2: the joins
The 14 files read whole against a4d8ffc7, with the engine files beside them (closing, ndfi, clearing, selectors, loop). No change of one builder undone by another. Every key of the six word files is named somewhere in the code (looked for by name), or is an order's name built from its parts. One word for low confidence (`DOUBT`), one judgment of bills (`verdictOf`), one name of each limit (`limitName`), one sentence for a minute (`minuteText`): each used by every screen that says it.

## Part 3: `git diff bd74c75c`
- Existing tests: none weaker. Changed expectations follow changed words, or are stricter: the board's whole sentence for "Excessive delinquency", the last month of a line that is over for "at least six months". The visual walk has one report more. The one line gone from `family-insurer.test.ts` is blank.
- No pin, budget, retry or timeout of an existing test moved; `SAVE_VERSION`, `game.json`, the chain and the reference images are untouched. No model identifier, no throwaway file, no `.only` or `.skip`.
- Real names: none found by a list of large banks, agencies and processors, nor in the new config. "Golden State Bank" stands in a new test; four files of bd74c75c use it already, and tests do not ship.

## NON-BLOCKING
1. Three choices no test holds. (a) The first shortfall told where even the last cash does not last (`group-words.ts:129`): right on the 8 pages of mine that had it. (b) A restriction not counted as unpaid (`settledUp`): no order of mine reached a state where it differs; if one did, the page would say "its cash lasts until X" of a company that owes, X still right. (c) The bar's word on "a company sends money home": never seen to change anything.
2. A sale far off is told by today's projection. My runs met "no cash comes of it" of a sale that then settled more often than the handoff's 4 pages: 14 of 293, and 46 of those 207. It costs a player at most an order more; the sentence begins "As things stand", and the panel is drawn anew each month. Older than this change.
3. "Hand it to an outside company" keeps "Ask for a smaller sum", and money home at low confidence says "The board does not consent: Risk exceeds mandate." Both named by the builder; neither sum can be sent whatever is read.

## Run
save and economy-game 34 of 34 (pins unmoved); owner-debts and group-money 33 of 33; all of config with nine web files 727 of 727; types of config, sim, web; browser: group-money and corporate 14 of 14, my two looks 2 of 2.
**Not run**: whole suites, lint, `visual`, the other browser files, light theme, 200%, the time of `groupMoney` (the builder's figures stand unchecked), the supplied data.
