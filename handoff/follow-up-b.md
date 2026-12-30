# Follow-up to the review: open items 166, 167 and 169

Branch `claude/review-9-unit-b`, over the three joined stages (`claude/review-9-stage-3-final`), a commit for each item. No figure in config moved, no saved field was added.

| Item | What was built | Tests that fail without it |
|---|---|---|
| 166 | `permitted` in `settle.ts` asks one question of every line, `restsUntil`: when does what it rests on end? What ends this month or the next forms no company and sets none up. One set up may be given capital to the last month before the end, and from then on what a stopped one may (its cure). The lines' own words are gone | `capital-at-work`, "one rule for an agreement or a license about to end": all 21 lines that can own a company, in the five months round the end, not formed, formed and at work; 17 of them fail on the old code |
| 167 | `supportMost` in `governance/consent.ts`: what is free, less the other promise, less the company's own bills that fall due before this one is paid, with its debts' interest and any debt that comes due. The settlement reckons with the same `ownerBills` and `monthInterest`. The board, the submission and both tickets read it ("Maximum" is new on the contribution's ticket) | `support-consents`: at, a cent under and a cent over, alone and together, both ways round, each played until it is paid; with a loan of the company's own, through its quarter and its last month; and a bill that comes unforeseen |
| 169 | `stateFee` in `title-company.ts`, by `filingCents`: the check on cash, the payment, the month's record and the load all read it. The order states the sum; the two texts name none | `title-company-beside`, `-orders`, `-people` |

## Worth knowing

- **A bill known only later takes no consent away.** The bills ahead are asked as a promise is signed, never again of what is signed. My first version asked again, and a rating ordered in the same month then made the save unreadable. The test for the unforeseen bill found it and now holds it.
- **What still refuses a signed promise** is something new: a rating ordered, a dividend declared or a debt taken on after it. The player is told that the cash was short.
- **166 changes who may be paid in three ways besides the nine lines:** swap, municipal, community and investment banking companies cannot be formed in the last two months; an insurer or a dealer that was formed and never set up is given nothing more once it is stopped, since nobody is covered yet; and a trust department cannot be set up on an engagement about to end.
- **169 changes what is posted**, for a title company that files in another state, and nothing else.

## Inherited tests changed

- `agreement-renewals`, one: it held that an advisory company at work is refused capital in the month before its agreement ends. That is what 166 changes.
- `support-consents`: the cases that signed more than could be paid now sign the most that can. Two that needed a refusal have a bill that comes unforeseen.
- `title-company-beside`, `-orders`, `-people`, one line each: the flat fee. `family-insurer`: an import moved.

## Checks (Node 24)

- The gate (38 and 113) and the pinned games (`save`, `economy-game`): passed, no pin moved.
- With those four files, 69 files and 1,861 tests of the engine and the screens: all passed. Run on `0c673fc`; after it only an unused import was removed.
- In the browser, `insurer`, `corporate` and `corporate-words`: 17 of 17. The contribution's ticket and the order for a license were looked at in light and dark.
- Each mend taken out: 17 of 21 lines fail (166, on the old code), 6 tests fail without the bills and 1 without the debts (167), 2 with the flat fee (169).
- Types of `sim` and `web`, and eslint on changed files.
- Not run: the whole suite, `pnpm verify`, the other browser tests, calibrations, timing.

## After the review of the follow-up (30 December)

`origin/de-novo` (stages 1 to 3) is merged in. A commit for each point; no pin, no figure and no version moved.

| Point | What was done |
|---|---|
| The random withdrawal test | `withdraw-fixture.ts` asks the orders refused in the replay once more, and they must then be taken. The rule stands in a comment: some order of signing, not the one signed (`reach` in `withdraw.ts`). The case found by the draw is held by name in `withdraw-random.test.ts`, in month 31, built by hand; it fails on the old fixture |
| 2 | `supportMost` takes off what else is signed and gone before the promise is paid (`signedFirst`): capital for the holding company's own companies, an insurer's among them; a loan it pays back; and, unless a request is open, its dividends and shares bought back. A listing's costs are counted in `ownerBills` (`listingBill` in `access.ts`): the preparation, the entry and the new market's yearly costs, each in its month |
| 4 | The limit shown is what would be taken now. Where that is under a signed answer, the page says the answer stands as signed, and what one in its place could be |
| 5 | A listing's yearly costs have a test. `commit && set` is needed: without it a swap line of the bank's own is set up and paid for twice; it has a test. Of `unsigned`, only the two swap papers could ever be reached (approval refuses all the rest, and so does opening a save): that part stays, with a test, and the rest is gone |
| 6 | Both comments stand over their own functions |
| 7 | A contribution over the most is refused with its reason, in words that say what holds the rest |

### Left alone

- **Company capital signed after a contribution for all the cash** is still accepted, and the contribution then denied. It is more than a line or two: most companies' capital is not held to `ownerFree` as it is signed (only the processor's is), so the check would be a new refusal on every line, and it would have to count the bills up to the month the promise is paid.
- **A signed dividend or purchase of shares that is refused in its month** was still taken off the most, which is then lower than it had to be. A purchase counts at its full price. A standing dividend policy is not counted before its month: nothing is signed for that month yet.
- **An answer over its limit, sent past the ticket,** still gets the general sentence about pending applications.
- **Met on the way, older:** a listing signed first and then a contribution for the most: the listing lapses in its month, though what is left covers what it still has to pay. Its consent is asked again with the whole cost, the preparation already paid among it. To show: a holding company with $100M, `list` on `otc` in month 8, the contribution in month 9.
- `ownerBills` now counts a listing's one-off costs wherever it is read: also the board's figure for a company's capital, the insurer's page and the holding company's year ahead.

### Checks

- Withdrawal: all five files (23, 9, 17, 6 and 4 tests) passed. 360 random games on seeds of my own (901 to 906, 60 each): no fault. With the withdrawal's question taken out (`if (stuck)`), `withdraw`, `withdraw-hosts` and `withdraw-lines` fail. With `if (left[0])` taken out, the random file alone fails, on the mended check.
- 18 lines of the mends taken out one at a time: 17 were caught. The other was a sum written twice; it is written once now.
- Neighbouring files: 123 files, 3,339 tests, all passed. At the last change to the code (`ecee282e`), again: the gate, the pinned games (`save`, `economy-game`), `support-consents` and `instruments`, 129 tests; and in the browser `corporate`, `corporate-words` and `insurer`, 17 of 17. The two changed texts were looked at in light and dark.
- Types of `sim` and `web`, and eslint on the changed files. Not run: the whole suite, `pnpm verify`, the other browser tests, calibrations, timing.
