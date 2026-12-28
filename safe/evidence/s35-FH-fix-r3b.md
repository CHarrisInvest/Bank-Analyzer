# fix-r3b: the sentence over "What limits it", and the figures of Corporate's record tables: READY
Copy `side/fix-r3b` (tree ace6f4e6). `git diff` and two new test files are the change. No result, save, pin, budget or config figure moved; `save` and `economy-game` 34 of 34.

**1. The sentence** (`corporate-records.json`, `notes.limits`; the pointer to the ratios' pages after it is as it was): "No dividend is declared that is over the earnings kept, over the cash it could pay with or over the board's limit, as each stands in the month it would be declared. One within every figure here may still be refused."
From `payout.ts` `capacity`: these three alone refuse every common dividend of either payer whatever its state. The rest is left out because it depends: the four quarters bind only through a short buffer, the law's limit can be passed with consent. "It pays nothing while a restriction stands" went too: restrictions can clear in the month, and one declared before may be paid.
Held in `record-figures.test.ts` by signing and playing, at and over the rows: bank with its buffer whole and short, holding company without a buffer (a small one has none) and with one that is short. The two short ones use a config with a higher buffer, and for the holding company a lower size line.

**2. The tables.** `record-figures.test.ts` (Dividends, Debt, Capital plan, 26 tests) and `record-figures-market.test.ts` (Capital actions, Stock, Guidance, Board, 21), some 25 and 12 s. "What limits it" is recomputed whole for both payers over 34 and 12 months; in one month all twelve of the bank's rows are filled and differ. "Since January" of the holding company (Reports) is held too.
Not recomputed, only held to its record or to a sum: the interest outlook in "What it earns", analysts' estimates, a fault's badness in "What shareholders ask for", growth its capital carries. Where no game fills a column (peers of the board, attestation, preferred in results, federal and state room over years, marks in the ratios) a record made by hand holds the name to the field. Ratings' points and scale are left to fix-r2a.
**Planted: 76 errors, 76 caught**: the reviewer's 10 (and Z16), 64 of mine, the old sentence. `fix-r3b/mut.log`, `mut2.log`.

**Figures that were wrong, mended in `record-tables.ts`**
- Notes held, "Worth now" showed only the gain or loss on the note; now cost and mark.
- Campaigns, "Behind it" showed a count of shares as a percentage (1,167,319,700%); now "Shares behind it".
- Older tax losses: "losses" showed unused room carried over, "Usable now" left that room out. Now older losses, used this year and room left, federal and state.
- Registration: "One-time" left out the lawyers and auditors of an offering, so a row did not add up.
- Indexes were numbers ("0"); now names, on Stock's own panel too (`Equity.tsx`, one line).
- Preferred stock "May be called: No" where the engine lets it be; consent "Not needed" on a dividend over the law's limit under review.
- The date the holding company's debt must be down was hidden when it was late but not over its limit.
- Names that said something else: "Equity" is "Common equity the ratios count"; "Over since" is "Owed since"; "What it raises or pays in" (also over dividends) is "Amount asked for"; "Added to or taken from the price" is "Taken off it for guidance changed in the month"; the two peer columns "Without the best" and "under stress" are without the fees of the five banks with most.

By default: mended all of these, since you asked for what proves wrong; the other course was to report the names only. Existing test changed: `figures-records.test.ts`, the name "Equity" in three lookups, same sums. The two peer names are long and are cut in their headings, as others are; the whole name shows on hover.
**Run**: types (web, config), lint of the files touched, the four test files that name these files and `corporate.test.ts`, `corporate.spec.ts` 10 of 10, Dividends looked at in the dark theme. **Not run**: the whole suite, `visual`, light theme, supplied data, other browser specs. Joins: fix-r3's Board line and fix-r2a's `notes.rating` are other lines.
