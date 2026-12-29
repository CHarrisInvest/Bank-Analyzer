# Stage 31, four tests before landing — handoff

From `746bae59`. Tests alone: no engine, config or guidance line. All four rules were right.

| Rule | Test |
|---|---|
| A license names a place where the bank has a county | beside, "refuses a save with a license…": an application in NV loads, the same in TX and in ZZ does not. The month's order is altered with it, so that this rule alone can say so |
| What is left of a file is carried | `title-company.test.ts`, "carries what is left…": two and a half files a month, 20 opened and 10 closed over eight months |
| Late income tax alone stops new files | tax, "stops new files by itself…" |
| Money before and after the home license ends | authority, "comes until the month before…": license to month 36, money signed in 35 settles, signed in 36 is refused though the company is still open as that month begins. The rule is `titleCompanyBars` in `permitted` (`settle.ts`); `titleOrderBar` does not ask about the license |

**On the third.** No play was found that leads to tax waiting with every bill paid: bills are paid only from what is over the tax owed, so waiting tax stands beside unpaid bills. The test writes the wait in by hand, on tax the company owes, and plays on from there. The played case, with bills, is in the same file.

Checks: the four test files, 49 passed; types of `sim` and eslint clean; four new deliberate errors, each caught by its own test. `errors.json` 90.
