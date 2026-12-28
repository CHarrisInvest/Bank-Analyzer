# Unit G1: Reports (paths under denovo/)
Measured from "G, base" (denovo be5ff219). Screens, words and tests alone: nothing in packages/sim changed.

## Built (Reports > Financial statements)
- **Whose books**: the whole company, the bank alone, the holding company alone, the group consolidated, and now **each company of the group** (`entityStatements`), by the names Performance gives them. A month before a company was formed says when it was formed.
- **Which months**: month, quarter, year to date, last 12 months (new), year; beside each stands the period before, where there is one.
- **Tax returns**: one row for each company and month with current tax, deferred tax and the cost of tax credit funds. They add up to the income tax of the statement, and the page says the sum. Under it each return as it stands, and the tax on the balance sheet with the credits earned, used and carried on.
- **Line results** (new): the lines down to net income by the same books and months, with a link to Performance.
- **Schedules of the businesses** (new): trust and custody, advice and brokerage, community development, rights to service loans, insurance agencies: what stands at the end apart from what was earned over the period.
- Income by account, equity by account and cash flows line by line; capital, credit by product and the holding company's schedule under Regulatory schedules; performance measures beside the period before.
- **Every table is saved as CSV** by its own button, amounts in dollars.
- The dumps "Source units, money in cents" with the engine's own names are gone from this screen; each figure has a name or is left out.

Words: `config/data/ui/reports.json` and `src/reports-ui.ts` (tax rates read from the config). Tables: `screens/corporate/report-words.ts`, pure. Screen: `Reports.tsx`, rewritten.

## Held by
- `apps/web/test/reports.test.ts` (27), on six games (a fund, a group, an insurer, trust, a closing, an agency out of license), every set of books, five spans: returns add up to income tax, a return for every month of every company, statements and cash flows add up, lines add up to net income, no code name and no cents in any cell. Six errors put in: all fail.
- `apps/web/e2e/reports.spec.ts` (2): a company's statements and its file; the returns' file added up against the sum on the page.
- Also run: `corporate.test.ts`, `corporate.spec.ts` (10), types, lint.

## Existing test changed
- `corporate.spec.ts`: one line looks for "FR Y-9C. " where the screen wrote "Y-9C ·", a mark 19 §10 bans.

## By default (the other course)
- Left out, since Corporate tells them in words: share transactions, instruments and the holding company's supervisory record (keep them as raw dumps).
- Accounts with nothing in either period are left out, and the page says so (list all 92).
- Net income stands first among the columns of Line results, for the rest runs past the edge at 1440 (keep the order of the statement).
- Where a group was formed within the chosen months, "consolidated" starts later than the lines do: the page says so and shows no table of lines.

## For the records
- STATUS item 57: the returns grid adds up; that part is closed.
- `Detail` with its raw cents is still used by five other screens of Corporate (`Equity`, `Income`, `Plan`, `Ticket`, `Workspace`): not this unit's, worth a row for H2.
- Committed screenshots that will differ: any with Reports in it.
- Left: nothing. Quarterly and annual documents are Phase 11's.
