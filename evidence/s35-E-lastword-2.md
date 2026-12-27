# Part E, last word after round 2 (reviewer 4, copy `side/fin-4`, tree 59b11454, put back): **PASS**
Limited to round 2: its difference read in the engine, config and the frame's words; my own games played again on a production build with the invariants on (port 5203) and in the engine. Scripts in `scratchpad/rev4/`.

| Point | Now | How |
|---|---|---|
| W1, the bank of my first game | GONE | Dealer proposed $8.65M, held by its board. Terms and projection: "the largest it can take on is $2.14M, about 10 in 100 of them", "To carry an issue of $3.00M it needs $12.1M", and "4 and $7.28M" brought in place of 24. Played 24 months: 6 of 100 offers could be taken, 5 were signed. With a partner: 35 of 115, 21 signed |
| W1, a smaller bank (its holding company has $2.6M) | GONE | "smaller than any of them: it could not take on one", "0 and $0". Launched all the same: "Room for more: No ... it can sign for none. Closing it ends what it costs"; every offer names the company's equity, "no bound of yours"; none of 99 taken, as told |
| Investment bank | GONE | "it could not take on one ... Placements and sales of companies buy nothing, and stay open to it"; 6 such pieces signed in 24 months |
| W2 | GONE | My adviser again, by the page alone in the browser: two payments, clients handed over in the month told, closed in January 2032, $10,791.42 left to send home. In the engine, paid and handed over as told: a dealer nine months in debt, an adviser with an agency beside it (one payment a month for the group), a merchant company under a head, an agency by policy: all over. Two payments missed: a new way is drawn up, and it ends |
| W3 | GONE | Barred both ways, signed, approved, open and closing, with the other's name and what to do first; free again once it is gone. Health savings stays open beside either |
| My two errors | CAUGHT | The regulator's hold (`holds.test.ts`), the largest issue at 50% (`family-first-capital.test.ts`, 3 tests) |
| My notes 1, 2 (trust), 3, 4, 5 and most of 6 | mended | Read in the code; 3 and 4 also seen in play |
| Game untouched | yes | `save` and `economy-game` 34 of 34; the months' own rules are not in the difference. `payIn` takes 0.5 to 2 seconds and only its panel waits |

**E.1: met** (launch terms, orders, closing and handing over). The other rows stand as in my first report. N2 and N3 are reviewer 2's to confirm; I read those mends only.

## What the round added: wrong in two states, neither BLOCKING
1. **An incident at the bank in the very month the handover was foretold** (`pay-in.ts`; an adviser never handed over, 19 months on). For that month the page says "about $99,824 in October 2032 ... and 18 more, the last in June 2034. Even so it is not over within two years". A month later it says "Hand those it serves to a successor this month", which is taken. Not blocking: nothing is asked for in that month, and the page corrects itself. The projection does not see the interruption pass. Until it does, better to say that nothing can be told while an incident lasts.
2. **The handover signed, the month not played yet, and a later payment still to come:** the way then says "Those it serves leave by themselves, as things stand, and it goes on until the last has", though the order beside it hands them on. The end it names is right. One condition on what is signed.

## Notes to carry on, none blocking
- A launch by the smaller bank proposes $8M for the investment bank where its owner has $2.58M free. It says so, and the first payment is held to what there is.
- "Covers its costs at 28 and $280M", in a bad year at 21, "The most it can carry 36 and $360M" still stand beside "4 and $7.28M"; the new sentence under them says why they do not apply. The study's size ($10M) and its bad year are for Phase 12, as is how thin this line stays.
- F1: money into a company that owes nothing. Only then can a dealer that has outlived its capital be helped, and the hold's "Closing it ends what it costs" be widened.
- "It hires once it is set up" of the broker-dealer: the builder says the engine hires nobody there; I took back my note on it.

**May part E be committed as it stands? Yes, from my side**, once the three rechecks beside me and the whole chain agree.
Not run: whole suites, the project's browser tests, visual, 200% text, keyboard walks, two debtor companies whose bills together pass what the board lets in.
