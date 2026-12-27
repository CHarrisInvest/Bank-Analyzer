# fix-r2b: correction round 2 of parts F to H. READY
Copy side/fix-r2b (index = ba5c3da0). No saved field, SAVE_VERSION, pin, saved sentence, budget or timeout touched. fix-r1a's present diff applies on top of it (`git apply --check`).
**1. A minute told of the wrong business.** `askedOfBoard` (engine/corporate.ts) took the case with the minute's number; it now takes it only where it was signed on the minute's own terms. Held in test/board-words.test.ts: two lines both ways round, and a handover beside a proposal both ways: refused, withdrawn in its month, withdrawn later, not filed at the lock, run out and renewed, money that failed at settlement; the next one in the same month and the month after.
**2. The engine's own words.** I read all of some 150 places the businesses write from, and every reason they can put in. test/desk-lines.ts has each line of a month in every state (1,400), told and checked; a test reads the code and fails where a reason has no line there. Found and mended beside the two reported (business-words.ts):
- a processor's contracts and notices while stopped or closing; "Client bank 5 refused: Supervisory hold"; its shorthand of bills, conversions and outages (non-blocking 6)
- a leasing desk's reason with a successor's name run into it ("Prior losses Outside servicer 2")
- "Structure.", "Rating", "Cash or margin" and the like of securitization and swaps (the words their own pages have)
- an insurer "held by Nothing may be written"; a program's results ("Verify owner file")
news-faults.ts now catches plurals and any clause that is one of the engine's words. family-news plays a processor that runs dry with a client, is stopped, gives notice and closes.
**3. The owner told to pay where it does not do it.** One judgment, `payIn` (sim) read by `verdictOf` (businesses/words.ts), gives Home, the page and the form their sentence: enough by itself, one payment, several, next month, later, close it, bring its owner money first, or nothing may be paid now and why. New in `payIn`: `shut`, `closes` (the closing followed to its end), `next`, `owner`.
- Played as told: without the money, closing does NOT end it (bills go on, $52K a month), so "close it" alone would have been untrue; the sentence says both need the owner's money. Shares sold, then paid: cleared. Shares sold, then closed: over within 14 months. A company of the bank's: the board's liquid floor put back, one payment does it; with $80K to spare, closing does it, followed to its end.
- Home is no longer silent when the owner has no cash or is restricted (non-blocking 5); still one thing for the stop of the months.
- Home asks `engine.owing()` apart: until it answers the line says only that bills wait. Months played ask only whether a payment is needed.
Held: owner-asks.test.tsx, restart-words.test.tsx (14 cases on all three places), home-delegation.spec.ts; test/owner-game.ts makes the poor owner by orders alone.
**4. Corporate > Board.** Each row says what was asked, for which business and sum, and what came of it; the row chosen shows Home's own sentence. Same source as Home (`minuteRow` over `minuteText`, `boardOf` in the engine host). Looked at: look/board.png, home.png, form.png in s35/fix-r2b/.
**drawnAnew**: the line is added.
## By default (other course)
- The board's table has "What came of it" in place of Decision and Accepted (or: keep both beside it).
- "Same terms and holders, capacity and standing rechecked at commitment" is now a plain sentence, shown only of a consent not carried out yet.
- Where to bring money is named in words (shares, a dividend, other companies), with no link and no sum: Structure reckons those.
- Program orders keep "Your bid: approved. Onboarding.", which a browser test holds.
## Existing tests changed
- owner-asks: "not laid before an owner who can do nothing" asserted silence, which was the fault; it now asserts what is said and that the game refuses the payment. Its emptied ledger is gone (it cannot be played forward); a poor owner made by orders replaces it. "Asks for nothing the game would not take" skips companies told that no payment does it.
- corporate.spec line 39: Home's words in place of the raw "Excessive delinquency", in full.
- sponsor.spec 43, 91 and files.spec 38: they FAILED on the joined tree, since round 1 (FH3-8) begins the sentence with a capital; now the whole sentence. Found by running them.
- business-frame, restart-words: the new fields in their fixtures.
## Run
Types of web, sim, config; lint of my files; the tests round the change (some 1,500, all pass, with save and economy-game); 13 browser files whole and 4 of journeys' 7: all pass after the changes above. Undone once: 1; 2, 3 and 4 together: their tests fail.
Not run: whole suites, `visual` (Home, Board and Changes may differ), light theme, 200% but for corporate's own test, supplied data. Judging one company nothing helps took 0.4 to 1 s here on invented data, once per change of the game, on Home and on its page only.
