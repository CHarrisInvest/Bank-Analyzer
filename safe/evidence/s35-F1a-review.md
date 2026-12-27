# F1a reviewed: the closing of a company that still serves clients (copy side/rev-f1a, HEAD bd74c75c)
**FAIL on one point, small to mend (1).** Findings 18a, b and c are GONE wherever the owner has the money. How I followed: a script reads the sentences of the page (`payTexts`), signs what they ask and nothing else, and plays the game's own month.

| Played, the page followed to the letter | Companies | Over | An end told that did not come |
|---|---|---|---|
| My 63 closings of part E | 63 | 63 | 0 |
| New: 18 lines, other depths and seeds, six pairs closed in one group | 53 | 52 | 6 |
| New on the supplied data | 8 | 8 | 4 (an incident, or people who left) |
| A third of the months missed / a third of the payments halved | 44 / 44 | 43 / 43 | told anew the month after |
| Desk taken by hand half-way, team cut to nobody / a run on the bank for two months | 44 / 44 | 43 / 43 | as without |
| Board lets in a sixth / a twentieth of the usual | 44 / 44 | 43 / 42 | 7 / 10 |
| Owner short of cash | 8 | 7 | 4 |

- The one never over is a title company owing $869K: the board lets nothing in, and the page says so. It was the same before. At a twentieth of the board an adviser owing $1.7M is not over either: its owner's means run out, and the page says so. A player who pays half of every sum for ever does not get there (3 of 5 advisers); I stopped that run at five.
- **18a:** no "two years" in any sentence; the broker-dealer is told month 64 from the start, and it comes. **18b:** the handing over is said in its month and in each month after, until signed. **18c:** the statement comes first; over in 6 months and $306,946, where it never ended.
- **One function: yes.** `followed` takes `stepOf`'s step for this month and asks `stepOf` in each month of the play; `payIn` shows that same step. Not played, by design: an incident, a run, credit insurance tied to loans. No month told then, and the reason said.
- **Words:** some 170 different texts read. The sum in the form, in "What waits" and in the engine is one in every month; where it differs from what "Funded" says is lacking, both explain it. No order the page asked for was refused.
- **Two companies in one group:** the second's end came one or two months after the one first told in four of six pairs, and a month sooner in one, since one order for money is signed a month. Told right from the month after, as before.
- **Money beside bd74c75c:** my 63: 4 months more in all and $161,476 less. The new 53: 3 months less where both ended, and $1,937,654 less in all. One merchant company that never ended before ($1,063,579 paid) is over in 12 months for $151,659. Worse: see 2.
- **Nothing else moved:** 42 companies played 34 months each in both trees: `payIn` and its sentences the same in all 136 business-months of a stopped company or an open one that cannot pay, its figures the same in all 1,113 months of a closing that serves nobody, and all hashes. `save` and `economy-game` pins, `pay-in`, `restart`, `business-frame`, `restart-words`, config: 456 of 456. Asking the page never changes the game.
- **Time:** slowest 0.31 s over the 63, 0.43 s on the supplied data beside other work; before, 3.8 s and 2.6 s.

## Findings
1. **BLOCKING. Payments are still named where no end is reached** (`restart-words.ts`, `windingTexts`: `needs ? [pays.more]`; `words.ts`, `waitsOf`: `later.slice(0, 2)`; neither asks for `ends`). The brief: "never a number of payments that was not reached". Seen in 165 of 326 such months, all of owners short of cash or of board. An adviser whose owner can spare $60,000 this month: "It will need more: about $341,713 …, and 34 more", then "No end can be told yet". It was over six months later, after 3 more payments: 18a again. Another is told 21 more, "the last in June 2035", and other figures each month.
   To show it: `TWIST=cash e-r1/g/play.mts d_advisory_1` (first month), and `d_advisory_0`.
2. NON-BLOCKING, yours to weigh. **It can ask for money a month too early, and then for all of it twice.** The adviser of 18a on the supplied data (`x_ria_2`, and `x_advisory_2`): asked for $186,320 in month 68, it foretells and takes 7 payments, $845,423, over in month 85. Left unpaid that one month, the same page has it over in month 80 with 4 payments, $618,548, as bd74c75c did. Cause: with too few people `stepOf` reckons with the months of hiring, not with the 383 customers who wait and are served first (`reach`, `order.ready` null), so the money is gone just before the order opens.
   The handoff does not name it because its bench, and that of `closing-clients.test.ts`, plays with `calm` (`bin/title-company.ts`), which wipes what an incident left behind; there the same company is over in month 78. To show it: `e-r1/g/wait1.mts 0 1`; the difference between the two ways of playing: `div.mts`.
3. NON-BLOCKING. **While customers still wait to be served the page gives the wrong reason:** it owes nothing, and reads "In April 2033 its bills are paid and those it serves can be handed to a successor" (`x_ria_2`, months 71 to 75). The order itself says "Customers still wait to be served. They come first."
4. NON-BLOCKING (tests). Eight errors put into `closing.ts`: five caught (the statement not settled first, never waiting, the hand-over forgotten in the foretelling, the last pay left out, more paid than owed). Not caught: the bills of the months until the hand-over left out of the sum, the months of hiring left out, a run on the bank forgotten. The tests hold that the end told comes, not what it costs.

**Not run:** the browser; whole suites; a processor or servicing company in debt with clients (none came to it); a board that lets in a sixtieth; an incident in the very month of the hand-over by itself. The tight board and the short owner beside bd74c75c only for a few companies.
