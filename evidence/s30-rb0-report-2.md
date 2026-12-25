# Stage 30 [b], early review: tax credit design and pure functions (frozen copy side/w30b0)
**FAIL**, on two small faults in the pure functions and the design. Everything else is fit to wire.
Work: `s30/rb0/` (`credits*.mts`, `funds*.mts`, `cases.mts`, `errors.json`, `mutations.log`, experiment copy `tree/`). Nothing played on supplied data. No full suite, typecheck or lint run here.

## What my own arithmetic shows
| Check | Result |
|---|---|
| Table by year against an oracle that follows every cent of credit by itself: 4,500 random games of 96 months, 22,800 takings back, 80,000 cents expired | No taking back, or no change of owners: exact (used, by year, lost, back, expired, spent). Both together: wrong, B1. With `held` lowered as B1 asks: 0 differences in 432,000 months |
| Funds against a separate BigInt reckoning: 4,000 funds, 541,000 months, installments, 9,273 months overdue, bad paper, repeated failures | 0 differences. Credits + lost = promised; amortized + impaired = paid; every fund ends |
| A return over 40 months by hand rules: opening loss, a loss year with a used and an unused credit taken back, December with credits waiting, January payment | Cash and what is unsettled equal tax expense, 390,000 cents. In the loss year tax is only the 20,000 taken back |
| Room for old credits, floor and ceiling | 0 of 1,000,000 differ from exact integers, incomes to 1e12 cents |
| Yields at the frozen prices | Housing 4.95–6.28% (band 4–7), new markets 4.92–7.48% (band 5–9; the top price just under). Before failures and desk costs |

## BLOCKING
**B1. A credit taken back after a change of owners leaves the old limit as large as it was, and new credits fall under it.** `sim/src/bank/tax-credits.ts:47` (`takeBack` never sees the limits), read at `:79` and `:95`. `rb0/cases.mts` 1: $500 held at a change in June, all taken back in July, $500 newly earned in November, tax room $750, old room nothing. Used: $0, this year and next, and support $0. None of the old credits is left, so $500 should be used, as it is without the July failure. It contradicts `:85` ("credits earned since the last stay free") and design §2. It is a saved field (`held`) and the function's signature, so it comes before the wiring. Repair shown in `credits-fixed.mts`: after a taking back, each limit of that year has `held = min(held, what the row has open)`. That is 'newly earned go first', a choice to disclose. A test must have a change, a taking back and later credits in one calendar year; the property test has them and compares nothing that would notice.
**B2. In December of year + 20 the reserve supports credits that lapse that night.** `supportedCredits` (`tax-credits.ts:143`) has no year, design §6's formula has none, and neither design nor handoff says whether December's deferred entry is measured before or after `closeCreditYear`. `cases.mts` 2: $400 of 2027 credits, December 2047, support $400, carried after the close $0. With the present order in `accrueReturns` (deferred posted, then the year closed) December's net income and 1620 hold an asset that is gone, the loss falls in January, and the asset does not tie to the table saved at the same close. CET1 is unaffected (deducted in full). Settle it in the design: expire before the asset is measured, and count nothing at a December review that lapses then.

## NON-BLOCKING
1. Design §10 says a forecast takes impairment. It never does: `fundMonth` with the usual monthly share gives $0 impaired at every frozen price, while a drawn failure of a $2.5M new markets fund at month 30 writes off $1.23–1.32M before tax (`funds2.mts`). The cost comes later as amortization in tax expense. Take the expected write-off, or say the forecast's pretax income leaves it out.
2. At the frozen figures a housing fund can never be impaired by one failure (cost is about 71% of benefits, a failure takes a tenth): only by bad paper or about 29% lost. Say so; it also means the example needs a new markets failure to show B7.
3. "Everything taken back this year" (handoff) is in no field: the rows' `back` runs over all years. Name it in design §8 as saved, cleared in December, and provable from the closes.
4. The spread of losses in equal months over 15 years has no reason among the silent figures and stands under "Law"; as I recall the law's life for rented homes is 27.5 or 30 years. Mark it as judgment with its reason. Law left out and not said in `credits.json`: a community also qualifies by its poverty rate; the first new markets credit falls on the day of payment, here the month after, so a December payment earns in the next tax year.
5. A new markets date in January books an eighth of the cost at once, while its credit waits for tax to build or for March's review. That follows §4 ("new amounts await review"); tell the player in guidance.
6. Eight of my 22 deliberate errors pass the two test files (`mutations.log`, one at a time): room floor and ceiling (`tax-credits.ts:66,67`), support adding rooms (`:149`), and in `community-funds.ts` the last watched month (`:65`), the month count of a failure (`:70`), impairment held to the balance and counting unpaid installments (`:76`), a fund ending while money is owed (`:84`). The code is right in all eight; it needs tests.
7. Expected impairments apart, the outlook repeats the last year's noninterest expense (`game/month/bank.ts`, `taxOutlook`), so one write-off lowers the evidence for twelve months. Conservative; decide and say.

## The builder's six questions
1 sound: `open` ignores this year's use, so March's taking back does not depend on June's tax. 2 sound and disclosed; only the timing of tax differs. 3 agrees with how losses are treated (`restrict` runs in the corporate phase, before tax). Use before the change may be replaced by other old credits, which is right. 4, 5, 6 acceptable, disclosed.
Gates: none beyond the specs, the owner's answers and checklist B6. Recalled law is said to be recalled. Tax expense against cash, the 75% limit before what is taken back, state tax, one-time impairment, full CET1 deduction (10 §2) and the bank alone as holder all agree with the specs.

## What the wiring is likely to get wrong, and the test that shows it
| Risk | Test |
|---|---|
| Room taken from tax after credits or with what was taken back in it | Loss year with a used credit taken back: tax is that amount, room nothing |
| Taken back counted monthly, not for the year, or kept past December | Taking back in July: September, December, January and April by hand; `current` in January starts at nothing |
| Archived return check compares `current` to `liability()` alone (`corporate/validation.ts:278`), or is loosened for parents and children too | A bank's save with credits loads; the same field on a parent, CDC or insurer is refused |
| Ties that know two parts of the asset: `bank/bank.ts:383-387`, `corporate/validation.ts:252,290`, `bank/capital.ts:532` | Supported credits: CET1, RWA and leverage in cents, bank and group; each altered by a cent refused |
| `valuationAllowanceInPlace` ignores credits, so a release is missed or shown twice (`game/reporting.ts:14`) | A bank with only credits supported at a review |
| Support uses this year's rooms, or rooms before losses and timing take theirs | Change of owners, then a March review, with both a loss and credits held |
| `restrictCredits` left out where `restrict` is called (`corporate/common.ts:190`), or run in a quote on the live state; December's `roomSpent` before `roll` | Quote twice, settle once; two years with both a loss and credits under one limit |
| The funds' losses taken off the federal outlook alone, or off the asset's rate twice | State and federal support by hand |
| Accounts: amortization left in pretax, impairment not added back on the state return | Taxable bases with and without a fund differ by its losses only |
| No-credit path | Pinned games byte for byte, and a bank whose funds have ended but still carries credits |
| Packet cut below the oldest open year | Pack, continue and load at year 12 of a carry |
What a save cannot prove, and should say: the recorded luck, the cash that made an installment wait, and the outlook figure behind the support (as today).

## Recheck, 25 December 2026: **PASS**
The files of `rb0/fixed/` over `side/w30b0`; nothing from the main tree. Scripts `rb0/recheck-a.mts`, `recheck-b.mts`, `errors2.json`, `mutations2.log`.
- **B1 closed.** Cents followed apart, with the limits `takeBack` gives back: 432,000 months, 0 differences. Again through `creditMonth`, several years taken back at once, up to three changes of owners: 384,000 months, 59,608 of them with a taking back under a limit, 0 differences in use, tax, spent room, carried, support and rows.
- **B2 closed.** `creditMonth` lapses before anything is measured. $400 of 2027: December 2046 supports $400 (2047 can still use it), November 2047 $400, December 2047 carried $0 and support $0. Design §2 states the order. It holds as long as the wiring measures the asset from what `creditMonth` returns.
- **Each repair taken out:** `held` left as before, `held` against what was earned, no close in the month, and lapse a year late all fail a test. One lives: `creditMonth` handing `useCredits` the old limits in place of `gone.limits`. The code is right (recheck-b covers it) but no committed test holds it, and the wiring goes through that line. NON-BLOCKING: put the June, July, November case through `creditMonth` too.
- **My eight survivors:** seven are now caught. The eighth, support adding rooms, is no fault: with room to spare the result is held to what is carried anyway, so the change makes no difference. I was wrong to list it.
- **Nothing else moved** in what was reviewed: `fundMonth`, `monthOf`, `takenBack`, `unfit` and the other credit functions are the same but for a type's name and a zero's sign in `roomSpent`. The three test files pass, 41 tests. No full suite, typecheck or lint run.
- **NON-BLOCKING.** The design says the poverty-rate test and the month's delay are "named in the file"; the frozen `credits.json` is unchanged and names neither.
- **Not reviewed:** `community-funds.ts` also carries new step 2 code (`isFund`, `offered`, `possible`, `expected`). It imports `FUND_KINDS`, which the supplied config does not export, so it could not be tried here. Nor the new design text on a forecast's write-off, beyond reading it.
