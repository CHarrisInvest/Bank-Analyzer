# Stage 30 [b] step 1: design and pure tax credit functions, for the early review
**Design:** `s30/design-b.md` (written before the code; figures and study bands fixed there; none changed since).
**New files, on top of [a]. Nothing calls the functions; `accrueReturns`, `bankConfig`, `community.json`, saved state and every step of the month are untouched.** Shared file changed: one export line in `config/src/index.ts`.
| File (`denovo/packages/`) | Holds |
|---|---|
| `config/data/tax/credits.json`, `config/src/tax-credits.ts` | Every rule of law in one place, owed the owner's source check |
| `sim/src/bank/tax-credits.ts` | The return's table by year of origin: `earnCredits`, `takeBack`, `creditRoom`, `useCredits`, `closeCreditYear`, `restrictCredits` (§383), `supportedCredits`, `heldSupport` |
| `sim/src/businesses/community-funds.ts` | One fund's month: `unfit` (paper), `monthOf` (schedule), `takenBack`, `fundMonth` (failure, impairment, benefits, amortization) |
| `config/test/tax-credits.test.ts`, `sim/test/{tax-credits,community-funds}.test.ts` | 33 tests, two of them properties |

**Hand figures in the tests.** Two years of credits against 75% of tax, a loss in September and its reversal; expiry at year + 20; taking back from unused then used; a change of owners in June 2028 with $210 of room at 21%, its December and the next year; two limits at once; support at $157.50 on $1,000 of income. Housing fund: $127 of benefits a month costs $76.20 for 120 months, then $16.20 for 60, to nothing; a tenth lost in month 13. New markets fund: 400, 400, 400, 480 × 4 on 3,120. Impairment at one cent; two months running; bad paper.

**How it will be wired (step 2), for the reviewer to test against `bank/tax.ts`.** The bank's month passes `accrueReturns` one optional input: credits earned, credits taken back by year, both from phase 9. Losses passed through come off both bases in `accrueIncomeTax`, impairment is added back beside penalties. After `liability()` for the federal return: `takeBack`, `earnCredits`, then `useCredits` with `creditRoom(federal.current)`; `federal.current` becomes that less use, plus everything taken back this year. Rooms come from `Limit` after `usage()` (available + carry − use since the change); in December `roomSpent` comes off the carry that `roll` leaves. Reserve, posting and recognition gain one term. None of it is entered by a return without credits.

**Please look hardest at**
1. A row's use is worked again from the year's start, while `takeBack` changes `lost` and `back` for good: an amount taken back in March cannot move when June's tax changes.
2. Credits taken back are matched to their own year's unused credits first. A strict recomputation could let a later year's unused credits fill the gap; that is left out and disclosed.
3. This month's credits fall after a change of owners in the same month.
4. Impairment is undiscounted and ignores whether the bank can use the credits (the reserve does that).
5. Installments stay off the balance sheet as commitments, so `carrying` is paid money only. The schedule puts the last one before service.
6. A credit month that opens with an installment overdue is lost for good.

**Checks (Node 24, from `denovo/`):** the three new test files and `config/test/community.test.ts`: exit 0, 39 passed. `@denovo/sim` typecheck: exit 0. `eslint` on `config/src`, the new sources and tests: exit 0. First run had 3 failures: two were my hand figures (an addition; a used-up row that stays listed at zero), one led to a change: a fund with nothing left to bring or to take back now ends at once, not at the end of the months watched. No deliberate errors have been run yet; they come with step 3's probes.
**For the owner, already owed:** source check of `tax/credits.json`. No new question.
