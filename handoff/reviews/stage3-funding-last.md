# The last look at Unit D

**Verdict: PASS.** Both findings of the recheck are mended, and nothing I found blocks. Three small notes, none needing a change now.

At `65dbebc2` (code of `76f7a41d`). Money in millions of dollars. New scripts in `reviews/d/`: `last1.ts`, `last2.ts`, `mutate4.py`.

## 1. A: `cover` and the reason told
- **The bank with municipal bonds** (`cover2.ts`, 14 of bonds): `cover` no longer binds with nothing promised. Month 6 turns away 0.76 where it was 1.42, and month 7 2.52 where it was 2.66. Every alert now names the floor.
- **The business plan** (the shocks example's bank, calm): month 20 turns away 4.09, and months 25 and 26 0.94 and 1.75. All three now say the hold on growth left no room. That is true.
- **A desk with municipal bonds:** the old formula still stands there, and I could not make it matter. 48 games (three desks, cash kept or invested, bonds of 8 and 20, caps of 2% and 25%, two floors), 672 months, 398 of them with undrawn lines: it was under the walk in **none**. Where lines held loans, the lines themselves did it.

## 2. B: the nine, and what the new property could hide
- **All nine are caught**, each by the new property.
- **It is steady.** 16,000 cases of my own seeds, none outside its tolerance. In each run of 400 every case it means to meet was met at least 20 times, where it asks for more than 10. It takes about a second.
- **What it can hide:** it asks for everything, so it sees totals and not the order they come in, nor what each part pledges. The older property, "ends inside both limits…", sees those, at ordinary amounts. I broke seven more things to see whether the two overlap, and six were caught: the walk backwards, selling first, the window walked last, the window pledging nothing, interest left out, and `fundBank` giving half a line for a small need.
- **One passed:** `fundBank` selling twice what it needs, only in a run and only for a small need. The older property uses an ordinary standing alone. So a parting that shows only at ordinary amounts in a run (or with the facility, or a weak member) would not be seen. That is narrow.
- **The tolerance**, a thousandth of assets, is $50,000 to $120,000 on these banks. All it hides is about the size of lots and a month's interest.

## 3. What this round touches
- **Saves:** with `growthHeld` in the alert, a save loads to the same hash, plays on alike, and its packet gives the same forecast. Eight months, three of them with the alert.
- **Readers:** the only reader of the new value is `alertText`, which has its sentence. The other places that read `alert.policy` ask for the kind `organization` first. The alert kind of the same name, `growthHeld`, is a separate thing and does not collide.
- **`held` as `growth`:** two callers. The month's lending names it. The community desk leaves it out of the board's sentence (note 2).
- **Funding run by hand:** a hold that binds is now named there too, where the bank "had no money" before. Right.
- **The storm test** has a higher cap (35%) and its assertion is unchanged, as advised.
- 88 tests in the six files I ran pass; the types of `sim` pass.

## Small notes
1. **A step at the first line promised.** With bonds of 14 to 20 and no desk, `cover` stood 0.7 to 4.3 under the walk. Were a line promised in such a month, the room would fall by that and not by the line alone. I did not reach it in play.
2. **The community desk under a hold on growth** says "the bank's credit lines have too little room", though it is the hold that keeps it off them. By reading. The base says the same where no limit binds.
3. **The new property draws every standing; the older one could too.** That would close the gap in section 2.

## Not checked
The whole suite, calibrations, pins, browser tests and timing. Nothing was committed or pushed.
