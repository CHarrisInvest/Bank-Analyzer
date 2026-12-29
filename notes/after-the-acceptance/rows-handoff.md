# Unit "rows": points 2 (item 156) and 3 (item 157). READY

Base 7782041e. Copy: S/side/rows. Patch: S/work/rows/unit.patch (applies to 7782041e). Nothing committed or staged.

## Point 2, item 156
`allocate` (profit.ts): of a company of line `processing`, accounts and transactions weigh nothing in the bank's pools (`hosted`). Its people, their space, its one place on the desks' platform, its revenue or risk weight in overhead, and the people the bank lends it weigh as before.

**No decision moves.** `allocate` is called by views, studies, previews and a forecast's report only. No step of a month, no order, no save or load calls it. Shown three ways:
- `hosted-accounts.test.ts` counts the calls over a processor's whole game from the bank's opening: launch, contracts, capital, modes, an allocation order, save, load and one month more: 0.
- The processor's game of the study has the same hash with the old and the new rule: month 55, 97d1bb4707b6a85b, 287,466 bytes (`hash.mts`).
- The two pinned games pass unchanged (save.test, economy-game.test).
So books, cash, tax and capital of every company stand. What moves is what is shown: the processor's line bears less, the other lines more, the total the same.

**Saves.** The share is in no save. A closed month keeps what is weighed (accounts, transactions, people), and the share is reckoned as it is read. The shape and the meaning of what is kept did not change, so SAVE_VERSION stays; past months of any save are told by today's rule, and no trend jumps.

| `--processing-example`, a month | Before | After |
|---|---:|---:|
| Common costs over the bank's charge, by revenue / risk weight | $184,256.86 / $162,614.91 | $128,531.51 / $106,889.55 |
| Break-even: own costs | 129,318 | 129,318 |
| Break-even by revenue | 251,837, 1,837 over the band | 197,853, inside |
| Break-even by risk weight | 238,396 | 188,254 |
| Earned back in month, own / revenue / risk weight | 75 / 105 / 101 | 75 / 94 / 90 |
| Of 54 cases over the band / never earned back | 18 / 31 | 12 / 29 |
| Line's result in the example's month, revenue / risk weight | -$190,820.88 / -$173,324.71 | -$143,614.41 / -$126,118.24 |

In the example every other case prints the same (`study.py`). By revenue the common costs over the charge are 30% lower. What is left is mostly people: in the example's bank 7 of the 16 people at work are the processor's.

**Game 5 is not replayed yet.** Before (record, thousands a year): month 84 -5,037 by revenue, month 144 -8,784, with $13.0M of common costs. Of those, $3.0M was accounts and $1.2M transactions; the rest is people ($6.8M) and other pools. So by the record's own parts some $4.2M goes and most of it stays. Line to run: `long.txt` (rows-game-5, ACCEPT-5, 144 months, script S/work/lines/probes/lines-game.mts). Tried here for 4 months: no fault, but the processor is not open by then.

**Words.** The processor's page ("Left before tax") and Performance ("What clients pay a processor") say that its people bear a part of the common costs and the accounts of other banks none. README, study section: new figures, dated.

**Other lines that weigh something held for others. Read, not changed; none is plainly the same fault.**
- Merchant companies: card sales of their merchants weigh as work. In the test game 39,116 beside the bank's 84,176, about a third of a pool of $21,528 a month. They are customers' work, not another bank's accounts, and the bank's own merchant desk weighs the same way. The nearest case, and the one to ask about.
- Servicing for others: each loan served weighs one piece of work a month, no account.
- Insurance agency, advisers, broker-dealer, trust and custody: their clients count as accounts, and so weigh in a pool that holds deposit insurance though they are no deposits. Small in the test games: 36 to 84 beside some 2,300. Phase 12.
- Sponsor bank: right. The deposits are the bank's own.
- Correspondent banking: right by its rule. Payments run through the bank; accounts of its respondents already count 0.
- Title: files alone.

## Point 3, item 157
Only the mortgage office has the gap. `servicingOffice` earns in its own books and row. `swapOffice` and `securitizationOffice` have their people in their own books and their deals in a row of their own line at the bank, so one row has all of it.

New read model `office-work.ts`: fees, interest and costs of the office from its own months. `profitability`, `performance` and `businessHealth` carry it as `offices`, beside the rows and in no total. No entry, row amount, total or order of lines changes.
- **Its page:** "Its last month closed" shows the figures of the bank's row and says whose books they are in. It showed $0 before.
- **Performance:** a note under the list; with the office's row, what its work brought, cost and left, and what the bank's row comes to; with "Mortgage banking", that the office's work is in it, and a link. The office's own row stays at its setup cost.
- **Business health:** "Its result is in the row Mortgage banking". The bank's row no longer says "Closed" where the bank never had a desk.
- **Active businesses and Home:** one sentence under the list, since both showed $0. Not asked for; small.

**Whose is what.** The group may have one mortgage business at a time, so two never work in one month. A year can have both: an office closed, then the bank's own desk paid for. Then each part comes of its own records (the test: the row is the office's months plus the desk's opening, to the cent) and the screen says that money and common costs are not told apart. A row with an office's work in it is no longer named for a desk of the bank's: it carried the number of one closed or not yet open.

## Tests that held old figures (listed first in `old-figures.txt`)
Only `data-services-study.test.ts`, two tests, for the one cause above: 251,837 -> 197,853 (188,254 by risk weight now held too); reached 45 -> 49, earned back 23 -> 25, accounts 36/18 -> 42/12, months 23/31 -> 25/29, misses with common costs 26 -> 24, base case above -> within; and its worksheet counts hosted work as nothing. `common-costs.test.ts` passed unchanged (its processor is idle); its worksheet takes the rule in. `acceptance-lines.test.ts`: the mortgage office is now among the lines that must earn, equal to the bank's row. Nothing loosened.

## Run here
- New: hosted-accounts (5), office-work (sim 5, web 4), office-work.spec.ts (1, keyboard, both themes, 100% and 200%). Pictures in `shots/`, looked at.
- Neighbours: 79 test files and the whole of packages/config/test, one after another, all pass (`passed.txt`), the 186 acceptance tests and both pins among them (t2 to t6.txt). 44 browser tests of 7 files pass (e2e.txt).
- Deliberate errors: 18, of which 16 caught at first. The two missed (loans written down; another company's books) have a test now and are caught, and so is one more (losses on loans bought back).
- Types of config, sim and web, and eslint on every changed file: clean.
- **Not run here:** the whole suite, the other browser tests, the other worked examples, the chain. Of the sim tests that read these views 29 were left to GitHub (`not-run.txt`: insurers, families, title, treasury and others). Two of my batches were cut off by a time limit; the files left over were run again, but for those 29.
- To expect of the examples: `--processing-example` moves. Any other that prints a line's share beside a processor with clients may move too.
- One new game, `office`, joins BUSINESS_GAMES, so the web tests that go through all games have one case more.

## Taken by default
- Left out of the shared pools at the reading, not in the kept facts. Other course: keep 0 in the close; it would change saves and hide the work done.
- The office's own rows stay as they are and point to the bank's. Other course: name the bank's rows for the office, as swaps have it; it changes what closed months keep.

## For the coordinator to write
STATUS 156 and 157 closed, item 89's figures, findings 2 and 3 in phase_9_acceptance.md, a decision row that amends 9.34.49, 20 §5's note, 24 §7. No spec or record was changed here but README.

## Seen, older, left
`mortgageQuote` takes the last year of rows by product. In the year that has both an office and a desk of the bank's for the same product, its yearly revenue and indication hold both. The amounts told on the screens above do not use it.

# Round 2 (after the review): READY
Delta alone, on top of unit.patch: S/work/rows/round2.patch. Five files; no docs, no engine code.
1. Finding 7. Where the loans of an office brought a loss, Performance and Business health say "its work lost $500.00 on loans sold, with their interest and their hedge counted ... In all that is a loss of $900.00" (`offices.lost`). Test in office-work.test.tsx: a loss, one cent of loss, and exactly nothing.
2. A desk of the bank's first, then the office (office-work.test.ts). It showed no fault, so nothing was mended. The two cannot stand in one year in this order: an office may be proposed only once nothing is left of the desk (the test asks each month and is refused until then), and its reviews and setup take the rest. At least 12 months lie between the desk's last cost and the office's first, and no span told is longer than a year. So the row is the office's alone and names no closed desk. Over all the months of both, each keeps its own part by its records, to the cent.
Run: office-work (sim 6, web 5), performance.test.tsx, packages/config/test; types of config, sim and web; eslint. All pass. The browser test was not run again: its office has no loss, so its words did not move.
