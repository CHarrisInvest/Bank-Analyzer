# Mend of the closing form after its review (copy `side/fix-f1a`, under `denovo/`; the change is what differs from its index, 9 files)
Seen first with the reviewer's scripts (copies in `s35/fixw/`, results in `fixw/out/`), then mended, then seen again.

**1 (blocking), mended.** One condition, in the read model: where the play came to no end, `payIn` hands out no later payments, no count and no later month for handing on; `windingTexts` and `waitsOf` print what it gives. Two sentences that would then have been untrue are put right: "What it holds will do: nothing more needs to be paid in" is no longer said where no end is told (new text `coversNow`), nor "$X pays it" (now "Pay in $X now").
- Owner short of cash, 8 companies or pairs: later payments named in 113 of 177 months without an end before, in 0 of 185 now.
- Held by: an adviser closed 12 months after it ran dry, with some $60,000 to spare (page, "What waits", and `waitsOf` without a payment, as Home calls it), and a check in every month of every closing followed.

**2 (finding 3), mended.** `way.lacks` has a new value, `service`. The page says "Customers still wait to be served, and they come first: nobody can be handed to a successor before." and names no month; "What waits" says "once no customer waits to be served", undated. Never said of insurance tied to loans, which nobody can take over.

**3 (finding 4), held.** The last sum asked is set against the company's own ledger, month by month to its end: once with its people there, once with one of two gone. A run on the bank has its own test. Put in one at a time and taken out: bills until the handing over left out, hiring left out, the run forgotten: all three now caught. Of five more of mine four are caught. **Not caught:** the guard on a later month of handing on where no end is told; no company I played ever came to that.

**4 (finding 2), mended by one term**, no case, plan or search: with too few people `reach` counts one month more where customers wait (`+ Number(order.queue)`). Months 2 and 3 were tried and were worse.
| Followed to the letter | Before | Now |
|---|---|---|
| `x_ria_2` / `x_advisory_2` | month 85, 7 payments, $845,423 / $844,719 | month 80, 4 payments, $618,547 / $618,001 |
| The 63 | | 10 months and $453,594 less; the other 61 the same to the dollar; all over, no end told wrongly |
| The reviewer's 53 new / 8 on supplied data | | the same months, $775 less / 10 months and $475,584 less |
| 15 advisers with one person gone, invented data | 7 payments in 8 of them | 4 payments in all; 44 months and $2.5M less |
- **Worse:** 5 of those 15 end one month later and pay $35,000 to $36,000 more. `r_ria_6` tells a wrong end in 9 months instead of 3 (over 4 months sooner): a second incident in month 73, which no projection sees.
- The new tests play as the game does (`engine.advance`, not `calm`), one with an incident left behind; that one fails without the term.

**Run, all on the final code:** 11 Vitest files, 697 of 697 (closing-clients, restart-words, business-frame, home-words, answer-stop in web and sim, closing-money, pay-in, holds, restart, business-orders-ui). `save` and `economy-game` by themselves, 34 of 34, no pin changed. Browser: active businesses, 17 of 17, port 5175 by a temporary config, removed. Types of sim, config, web and lint on the files touched: clean.
**Tests changed:** none weakened. In `closing-clients` two helpers take how a month is played, and `doAsTold` checks more.
**Not run:** the new sentences looked at on a screen; other browser files; whole suites; the reviewer's tight board, missed and halved payments, and `other.mts`, again after the change; a broker-dealer with one person gone beside the former code (time ran out).
