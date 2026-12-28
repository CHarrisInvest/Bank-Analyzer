# fix-last: the last corrections of F to H. READY
Copy side/fix-last on tree 3e804761; `git diff` is the change (7 files). Nothing a game plays, saves, pins or budgets moved: the read model `groupMoney` and words only. The hash of a game is the same before and after asking (909 pages).

**A. A shortfall before the signed cash comes.** `follow` (group-money.ts) now also notes, in the months it already plays, the first in which something is unpaid again after its debts were paid (`settled.dips`). Where there is one before the month it is free for good:
- owing nothing now: "As things stand, its cash lasts until September 2029, unless more comes by then. More has to come before that: with what is signed alone, it is free, and stays so, only from December 2029."
- freed for a while by a loan first: the sentence `lapses` that was there, then the same second one.
- where even the last cash does not last: `lasts` or `lapses` for the first shortfall, then `lapses` for the second. One new sentence in all (`owed.signed.stays`).

Held by owner-debts.test.ts: the loan that lasts a month (corrected: it expected the assurance in the two months before the shortfall; it now expects the month named there, and the assurance only once that month has come), and a new one, by orders alone, for a sale that settles after the cash is gone.
**B. The bar of confidence.** The board's "too large" becomes `DOUBT` (exported from pay-in.ts, no second copy) for every order of the group's money on Structure: capital, loan, setup, money home, and the way "a company sends money home". The engine's refusal stays "Risk exceeds mandate" (asserted). Held in group-money.test.tsx at the bar, under it and above it.
With both mends undone, the three tests fail.

**By play**
- A: 909 pages after 386 random orders (loans, notes, lines, preferred, sales settling in 2 to 8 months, money home, dividends with a lag) on up to 13 saves (one that would not load is passed over) and a made bank that pays dividends; about 980 months between a page and its last signed cash. 332 pages say it pays its own debts, 29 name a shortfall first. Every shortfall ahead was named by its month but for 3 pages, and 2 more gave the assurance and it never came free. Four of the 5: the sale's price was gone in the month it settled (known). One: $118 short in the twelfth month, where the projection just reached. On 4 pages a sale told to bring nothing found its price again (known). A further, unfinished run (it stopped on a save of other data) showed only sales whose price came back.
- B: 74 states (6 low-confidence saves played 3 months on, 5 saves at 10 confidences each). $1, and sums up to $10M, signed for each order: wherever the page says no sum, none was taken (26); "a smaller sum" stood on none of the 74, above the bar either; the 5 refused by that word but told otherwise give another reason, 2 of them that nothing is earned to send, 3 below.
- Browser, dark: both states on Structure (fix-last/gap-0.png, low.png, look.txt).

**By default.** Where it owes already and stays unpaid until the signed cash comes, "With what is signed it pays its own debts ... free again from X" stays: the lines above it tell what is unpaid and since when, and group-money.spec.ts and the tests that play a way to its end (owner-debts) hold it. A loan payment missed meanwhile is not foretold there (gap.save, a month on). Read to the letter, your "no month in between" would drop it there too; that is one condition in `signedTexts` and those tests.

**Left as they are**
- "Hand it to an outside company" still says "Ask for a smaller sum" at low confidence: another path (`ordersOpen`), another change.
- Money home that waits at low confidence says "The board does not consent: Risk exceeds mandate." (the engine's own sentence): no false advice, but not plain.

**Run**: types of config, sim, web; lint; all of config with the 7 sim test files, `save` and `economy-game` 482; 10 web files 440; group-money.spec 4, corporate.spec 10. `groupMoney`, best of 5, turn about twice, ms before and after: supplied data owing 791/776 and 752/813, a way signed 503/536 and 505/471; invented 167 to 272 and 167 to 286. Not run: whole suites, `visual`, light theme, the undo of A and B apart (undone together, each failing its own tests).
