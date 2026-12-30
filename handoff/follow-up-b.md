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
