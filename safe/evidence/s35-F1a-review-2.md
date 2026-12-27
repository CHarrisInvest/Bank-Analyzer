# F1a, second look: the mend of the four findings alone (copy side/rev-f1a2, change read as `side/fix-f1a` against its index)
**PASS.** Followed as before: the sentences of the page read, signed and nothing else, the game's own months. New checks in every month: nothing named without an end, a reason given wherever no end is told or nothing is to be paid, and "customers still wait" set beside the desk's queue and the order's own refusal. In 328 closings not one check failed.

1. **Finding 1: GONE.** 8 companies short of cash: 177 months without an end, payments named in 0 (113 before). The board at a twentieth, 26 closings: 78 months, 0 named (52 before). `d_advisory_1` now reads "Its owner can spare no more than $60,000.15 now. No end can be told yet …". This month's sum is always there where one can be paid, with "its bills go on until that pays them" or "its owner will not have the money for all it needs": that more will be asked is not hidden.
2. **Finding 3: GONE.** The sentence stood in some 360 of their months; the order was then refused in every one, always with "Customers still wait to be served. They come first." It was never missing where that was the refusal, and never said of merchants, title companies or tied insurance. What it now leaves out is the month from which they can be handed on, as asked, though the engine's view knows one; the payments and the end are still told.
3. **Finding 2, the term `+ Number(order.queue)`: keep it.** With and without it on the same tree, everything else the same:
   | Closings | Changed | Better | Worse |
   |---|---|---|---|
   | My 63 and 53 new, as they came about | 2 | 2: 5 months and some $227,000 each | 0 |
   | My 8 on the supplied data | 3 | 3: $268,659 and $194,564 (4 payments for 7), $12,361 | 0 |
   | One adviser or agent taken out by me, at once or two months before the closing (68), or at the first month (15) | 12 | 2: $333,640; two months | 10: 6 by one month and $34,000 to $52,000; 4, one adviser and its twin line, each closed at two dates, by $138,000 to $292,000 |
   - Where a person goes missing by my hand it costs more in all: 12 months and $774,761 over the 68. The four large ones are mostly luck: an incident falls into month 73 either way, and one way is caught by it. The builder's 15 are one adviser at five depths and three states, not fifteen.
   - Where people left by themselves it is never worse and saves a whole second round. A rule of thumb, not an answer: it costs a month where it was not needed. In every case the page told what the way would cost. I would not refine it further.
   - `r_ria_6`: a wrong end told in 9 months, not 3: the second incident, as the builder says; over 4 months sooner and $194,564 cheaper. `r_advisory_3` and `r_ria_2`: wrong in 6 and 7 months before, in none now.
4. **Not run by the builder, run now:** a third of the months missed and a third of the payments halved, 44 companies each: the same months and dollars as before the mend, 43 over (the title company whose board lets nothing in is the other). Six pairs in one group: the same. `other.mts`: stopped, open and unserved companies the same line for line, 1,291 lines with 42 hashes.
5. **Finding 4: GONE.** My three errors put in again: all three fail `closing-clients.test.ts` now. Two new ones, "customers wait" said without a queue and the cost of the handing over left out of the sum, are caught too.
6. `save` and `economy-game` by themselves: 34 of 34. `closing-clients`, `restart-words`, `business-frame`, `home-words`, `holds`: 490 of 490.

## Noted, NON-BLOCKING
- **"What waits" can now be empty while the company is in debt:** "Nothing has a date or waits for a decision", under "It cannot finish winding down until that is paid" (`BusinessPage.tsx`, `Waits`): wherever no end is told and nothing can be paid this month, 156 of the 177 months above. True of the month, but thin. The title company had it before the mend.
- **Home and the page name two sums, as before the mend:** Home calls `waitsOf` without the payment. `d_ria_0`, month 68: Home "$55,828", the page "$350,853"; month 69 Home nothing, the page $46,700; month 70 the page asks for the handing over, Home is silent. Home also asks for the $902,498 of the title company each month, which its owner cannot pay in. To show it: `e-r1/g2/home.mts d_ria_0` and `d_title_2`.

Not run: the browser; whole suites; my 8 on the supplied data with a person taken out, stopped half-way (what ran showed no difference beyond the table).
