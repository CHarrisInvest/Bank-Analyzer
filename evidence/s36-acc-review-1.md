# Review, first half of Stage 36's acceptance (rev1)

Linux, Chromium, machine shared with others. Work on copies: `work/rev1/tree` (as reviewed), `base` (patch taken off), `brokenweb`. `side/rev1` was not edited. The whole suite was not run again.

- **Screens: FAIL**, on one point (S1). Everything else asked of them holds.
- **Lines: FAIL**, on one point (L1). The studies, the games, the three findings and the open items hold.
Both are small to mend.

## Blocking

**S1. The open question of Continue can now say that changes are in force when they are lost.** `apps/web/src/screens/Shell.tsx`, the Dialog of `held`: it takes "no draft on the screen" for "the bank has taken them". A draft also goes in two other ways.
- *Browser back.* Change a setting on Deposits > Products and rates, apply nothing, press Continue, then the browser's Back with the question open. The page changes to Home, the draft is gone, and the question says: "Your changes are in force. The bank has taken them since you pressed Continue. Continuing now plays May 2029 with them." Nothing was ever sent. No timing is needed. By the source, the base says "without them" here, which is true: the mend made this wrong.
- *Something changed after Apply.* Set Manual, apply, set Delegated before the engine answers, press Continue, let the answer come. The question says the same; Manual is in force and Delegated is dropped ("No changes to apply."). That a later draft is dropped by the answer is older (`state/use-decision.ts`, `onApply` resets whatever stands). That the player is told it is in force is new.
- Show: `e2e/continue.rev.ts` in `work/rev1/tree/denovo/apps/web`, tests A and B: `REV_PORT=5601 pnpm exec playwright test -c pw.rev.ts --workers=1 continue.rev` (serves `work/rev1/dist-new`).
- Way out: say "in force" only where an order was accepted since the question opened and the page is the same; close the question when the page changes; and keep a draft that is no longer the one submitted. A test for each.

**L1. Ten of the 42 numbers are held by words alone.** `packages/sim/test/acceptance-lines.test.ts`. A1 asks for every line, "read from the running game by an executable test, not from words".
- Numbers 12 and 28: the steps in `within` (`fhaVaLender`, `mortgageGovernment`, `ginnie`, `servicingGovernment`, `brokerAnnuity`) are never looked up; only that the list is there. `brokerAnnuity`, `fhaVaLender` and `servicingGovernment` are not in TREES either. With the annuity step taken out of `addon-trees.ts` the catalog and tree tests still pass, 59 of 59. (`addon-trees.test.ts` names that step; I did not run it on the break.)
- Numbers 1, 2, 7, 8, 9, 14, 16, 22: the test finds a name in `business-catalog.json`, and that *some* row is a book. The comment on `books` speaks of "products that must belong to it"; no product is checked. With dealer, farm and public loans all told as commercial lending (`loanLine` in `profit.ts`) it passes, 12 of 12. I found no test that names the lines `indirect`, `agriculture` or `public`. In the test's own game the accounts have no row for dealers, farms or public finance (`work/rev1/probe.txt`).
- Way out: look up each `within` step in `addonTrees`; give each book its products and its line, and hold a row for each on a bank that has them. Record A should say what holds these ten.

## Not blocking

1. `Shell.tsx`: "Continue without them" pressed before the engine answers plays the month *with* the setting, since the month waits behind the order (test D). Old. Item 154 should not be closed without this sentence.
2. The question names one month when twelve were asked for (test C). Old.
3. The mark beside an amber figure is about 1 px wide and does not grow with the text (`icons.tsx`, NoteIcon; `work/rev1/z.png`). It is there and named; as the only cue beside color it is weak.
4. Plan > Capital plan at 1280: the wider first column puts "Exposure" wholly out of sight, and at 200% "Minimum" too. The table scrolls.
5. The acceptance test holds closing and handing over, not the sale and its Phase 10 bound that A1 names (`offer` is among the acts and is not asked). The mend of L1 could add one line.
6. The nine trial games over W8's six are told in record A as a miss. That is honest and is the owner's to judge.

## Evidence by point

**C1, the screens**
- Coverage: 82 tabs in `sections.ts` and 8 of Corporate are the 90 of PAGES; `router.tsx` has 92, the two more being a business's page and a launch, both visited by `all-screens`.
- Touched browser tests on the reviewed build, one worker: 21 of 21 (7.2 min). ESLint of the touched folders and new files, and the web typecheck: clean.
- 79 boxes: exactly 79 opening tags changed, each keeping its `onFocus`. My sweep of all 90 pages: 11 stops at 100% and 87 at 200%, every one named, no name twice on a page, none inside another that scrolls, and the sentence "More columns across" only where a table goes on. The balance sheet, income statement and save list use boxes of their own, unchanged; arrow keys scroll them.
- Pictures, 10 pages and 3 steps of founding at 100% and 200%, before and after: the mends do what record C says. Founding "How it opens" at 200% and the marketing button are plainly better. Nothing lost but point 4 above.
- KNOWN has one entry, one page, one theme and density, anchored to its words; the record tells it. Honest.
- Breaks, one build with nine: scroll box without a name; no mark; the old marketing row; founding's body and its two columns (two breaks); a heading's width in Reports; "1 months ago"; Continue asking nothing; "· This game". Each was told by its own message. The three `after-signing`, both `on-its-way`, the first `recovery`, the six parts, reports and founding failed.
- `recovery.spec.ts` reads the new words (", this game") as strictly as the old; `tour.ts` only gains pages. Both right.

**C2** As recorded, but for S1. An order taken, several months asked for, and going back to the screen were played and are right. A refused order was read, not played on this question: the draft stays and so do the old words.
**C3, C4** Only the largest memory sample was traced to its log: 597.16 MB, 508 of it buffers. The other figures were not checked.
**C5** Asked of the owner, not assumed.

**A1** The hand-made list agrees with 12 §3 in number, owner, ways and size for the 29 numbers with lines of their own. Breaks:

| Break | Result |
|---|---|
| Trust loses its lift-out; broker-dealer under another owner; agent cards pay nothing | refused by schema or registry before any test |
| Advice for correspondents $1B; closing refused; no reason for a hand-over; a purchase not told as a proposal | each fails its own test |
| Annuity step removed; dealer, farm and public loans as commercial | **pass** (L1) |

**A2** Worked apart from the code, from the config: processing 129,318, 251,837 by revenue and 238,396 by risk weight; title 8; closings alone 40; correspondents 22; warehouse 15. All agree. For the last two the team's pay and the rates are the study's own. The bands are classed rightly in the rows I read against the config, and "does not hold for the phase as a whole" is the right judgment.
**A3** The totals of the table, summed again from the six logs, agree for every line; 0 BAD; 972 months. One year by hand: the settlement company, game 5, year to month 60: 12 × $7,500 + 12 × $6,820 + 4 × $100 + 3 × $200 = $172,840 of costs and 4 × $1,100 = $4,400 of fees, as printed. The next year, $173,640, also agrees.
**The three findings are right**, each by a small case of mine (`work/rev1/probe.test.ts`, `probe.txt`):
- Syndications: a business loan at the market's rate is worth 97.50% of face to another bank, 98.34% at the dearest price, and face at 1.26 points over; offices 96.09% and 99.30%. By hand: 1 + (points − 0.25%) × life − 2%. The refusals in game 2 are 14 for want of takers and 14 of the bank's own.
- Processor: `profit.ts` weighs hosted accounts as the bank's. With 10,000 accounts of the bank and 300,000 hosted, 97% of the pool of accounts goes to the processor. $13.0M in game 5's last year is as logged.
- Mortgage office: twelve months at work, nothing in its own row; $54,955 of fees and $424,762 of costs in the bank's.
**A4** STATUS has 154 items, 80 closed and 74 open; the table has the same 74. Read against STATUS: 10, 23, 33, 45, 89, 95, 109, 111, 113, 117, 130, 131, 144. Each says what STATUS says and has a home. The two figures of item 89 are rightly corrected. The tests named for the closed items were not run again.

**Rules** No file of config or engine, no pin, budget, timeout or tolerance in the diff; the only new file outside the screens is the test. No test loosened. No real bank's name seen in the four new files.
