# Recheck of fix-r1b (round 1 of F to H): FAIL. 4 blocking, all words; nothing moved
Copy side/rev-r1b, tree ba5c3da0, put back as it was. Probes, saves, texts, pictures: s35/rev-r1b/ (`probes/`, `board.txt`, `proc.txt`, `poor.txt`, `close.txt`, `terms.txt`, `focus*.txt`, `look-*.txt`).

## The findings of the reviews
| Finding | Verdict | How I know |
|---|---|---|
| FH3-1, FH2-9 the board's minute | GONE on Home and in Changes for one order alone; **STILL THERE** in 1 and 4 | New business, capital for three (one line, summed), handover, restart: each named, also a month on. Read in the browser too. A payment that failed at the settlement: "Nothing came of it as the month was played" |
| FH3-2 raw client numbers | GONE for the dealer; **STILL THERE** for a processor, 2 | Every game as it is, stopped by hand and closed, 10 to 16 months: all sentences read by eye |
| FH3-4 the closing form | GONE | Credit insurance agency closed as it ran dry, and six months later, followed as told to its end: no successor in any month; over after 10 and 4 months |
| FH2-8 Home's silence | GONE, with a new fault, 3 | Adviser paid as told for 12 months: asked, signed, silent, asked again when short. Money left in a company over: asked every month until signed, never silent; its page has the order (browser) |
| FH3-5 idle desks | GONE | Same reading. With room under one but not nothing (0.4) and work waiting the old form stays: true enough |
| FH3-8 `SignedOrder.terms` | GONE | Every desk with a mode of its own in every game but `behind`, each change of mode: the right sentence, none odd |
| The race in withdrawing | GONE | The builder's probe: 2 of 2 fail with the old Dialog.tsx, 2 of 2 pass with the new |

**Dialogs by keyboard, old Dialog.tsx beside the new, also with timers 80 ms late**: Changes, Withdraw (kept, Escape, refused, done, the last one; in Changes and on a page), Leave without signing, changes not in force, ticket, months played, ledger entries, delete a save, leave the game, display, founding, closed bank. The new one leaves the focus nowhere in no case where the old did not, and mends one: Escape from Withdraw after an earlier withdrawal went out of the open Changes window. Nowhere in both (older): ticket authorized, founding, post-mortem, leaving the game, deleting the only save. "Something went wrong" by reading alone.

**journeys.spec.ts, `drawnAnew`**: as strict in effect. "Refused" and the approval are now read of the new month, and what follows in each of the three journeys that use it (payment, Open, staffed) is still read in place. What it no longer sees is a page that breaks as an approval month is played and is whole when opened again. One line gives that back: `await expect(stands(page)).toBeVisible()` before leaving. NON-BLOCKING. The two journeys I ran pass.

## BLOCKING
1. **A refusal told of the wrong business** (`apps/web/src/engine/corporate.ts`, `askedOfBoard`, `own`). A refused proposal leaves its number to the next one signed. If that is signed in the same month, the refused minute is read by the new case's papers. Played on `handingOver`: a community development desk refused, then the municipal dealer handed over: "the board refused handing Municipal dealer in the bank to an outside company", next to "the board agreed to handing Municipal dealer ..."; the desk is never named. The other way round, the refused handover becomes "refused Municipal dealer in the bank as a new line of business". On Home and in Changes, the month after as well (`refused.denovo`). The case counts only if its terms are the minute's own.
2. **A stopped processor: a raw client number and a bare key** (`apps/web/src/business-words.ts:91`, the same rule as FH3-2, and `LAST`, :194, which wants a capital letter). Natural game: processor formed on $3M, one client, runs dry and is stopped. Changes: "Processing for other banks: suspended". Notice given to its client: "It is stopped and takes nothing new. Notice to clients 1." (`stopped.denovo`, `noticed.denovo`, `look-*.txt`). `news-faults.ts` passes both: it knows "client 3", not "clients 3", nor a line that is one word of the engine's.
3. **Home and the page tell the owner to pay in what it lacks where the owner cannot** (`ownerAsked`, `businesses/selectors.ts`: it asks only whether $1 would be taken; `waits.unpaid`, `unpaidHere`, `unpaidLater`). By orders alone: the holding company has put its money into its settlement company, the adviser runs dry. For three months Home says "Its owner can pay in what it lacks, by an order on its page". The page says the same under "What waits", and in the order it names: "Even $13,564 now, and as much as may be paid each month for two years, does not do it." (`poor.denovo`, business 1; `poor-form.png`). An act told that does not do it, denied on the same page. It wants another sentence where the payment is held and never does it (close it, or bring the owner money).
4. **Corporate > Board is as it was** (`Workspace.tsx:438-445`; the handoff says so openly). Three payments of capital are three rows "Business, May 2029, Parent, Approved": no business, no sum (`board-minutes.png`). An order that failed as the month was played would be "Withdrawn" there, while Home now says nothing came of it: the mend made the two differ (that word by reading; the save with such a minute I forced would not open). Blocking because the brief names this screen; `about` of the briefing has all it needs.

## NON-BLOCKING
5. When the owner has no cash at all, Home falls silent again while the bills of a company at work go on (`poor.txt`, months 53 and 54). By the handoff's design, but it can still be closed. Mend with 3.
6. Processor: "Client bank 3 bill lost $43.0K", "conversion given up, deposit refunded $21.6K", "is live, conversion cost $43.0K" are still the engine's shorthand beside the ones mended. Understandable, older.

## Moved, tests
Hash the same asked and not asked over 6 months in three saves; `save` and `economy-game` pass; no pin or test of theirs changed. The 11 test files round the work: 727 of 727. Browser: 10 of 10 of home-delegation, businesses and journeys that touch it. Existing tests changed: only added to; `family-news` stricter.

## Not run
Whole suites, `visual`, light theme, 200%, supplied data and the time of the businesses view there, the reviewers' old saves. Failed settlements only by a forced restriction. No deliberate errors but the old Dialog.tsx.
