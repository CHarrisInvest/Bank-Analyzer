# fix-r1a: correction round 1, parts A to E, and findings 1, 2, 3, 6, 7 of review 1
Copy side/fix-r1a; `git diff` and three new test files are the change. No result, pin, SAVE_VERSION, budget or saved sentence changed; `save` and `economy-game` 34 of 34 untouched.

| Finding | Cause | Mend | Held by |
|---|---|---|---|
| 2-1, 2-2, 1-2: the page after signing | Ways were tried on a game that already held the order; a refused order kept its patch | `ownerDebts` first follows what is signed or held (money home, dividend, shares, loan or notes), tells each with its month, and gives further ways only where that is not enough, "beside what is signed". "Close a company" is gone. A dividend that would be omitted is shut | `owner-debts.test.ts` reads the panel in every month of three ways; `group-money.spec.ts` too |
| 1-3: a loan's interest | `needs` counted bills alone | `yearAhead`: twelve months of bills, interest, line fees, principal due, dividends declared. The order covers that less cash held, plus 5%, and is followed 12 months | same, a real missed loan: free for the year promised |
| 1-1: "can lend it nothing" under 6% | $1 costs nothing, so the first probe was refused | `room` climbs by ten until a sum is taken, and tells the least. Capital, loans, money home alike | same, prime 5.75% and 7.25% |
| 1-6 | Row read the bills alone | `ownerOwes`: missed payments too | same |
| 1-7 | Figures in code | `reckoned` in group-money.json | schema |
| 2-3, 2-10: Ratings | Assets are kept in dollars and were divided again | Unit mended; seven labels made true (concentration, kinds of loans, tangible equity, wholesale, loans behind, return, coverage as a multiple); the economy taken out of "no points to all"; rule of the steps; Yes/No; one decimal | `record-tables.test.ts`, the rule held to `review()` |
| 2-4: no forecast | In the month a card program is paid for, the forecast has its market and no desk yet | `clearing.ts`: that market waits, only where the old code threw | `forecast-paid.test.ts` |
| 3-3, 2-5: "bills past their date" | The rule counts what the company would owe in the coming month, withheld card money included | Sentence of that code in businesses.json, so all places that show it | `owner-debts.test.ts`, a merchant company |
| 2-6 | Asked of stopped dealers | Only of one that is open | same |
| 2-7: the storm's month | Disasters did not look whether it is stopped yet | The engine stops it as the month is played, so it is open now: Disasters says "It stops as the month is played ... start it then"; its page says the head office is shut (it said "an incident"); "the rest" only beside one named | `storm-truth.test.tsx`, seed STORM-3 |

Fourteen lines undone once: each caught. Card programs and every other line of the bank's own that could be paid for, alone and in pairs, beside ten hosts: about 1,750 orders forecast, none failed (throwaway probe). Never open to try: private banking, integrated payables, the local agency.
Every other table of record-tables.ts: unit set beside review 1's ranges of each column, and the ratings' own fields read at their source; no other wrong unit found.

## Chosen by default
- What is signed or held is enough where it lasts six months (`lasting`); the other course asks for more at once.
- A year is followed, not six months: `groupMoney` with debts takes 0.7 to 1.4 s here (invented data), without debts as before. Not timed on the supplied data.
- "None of these is open" points to Debt; loans and notes are not tried as ways.
- The two storm sentences stand in businesses.json (`headOffice`), since risk-lines.json is another builder's. They belong in its `asks`.

## Existing tests changed
`group-money.spec.ts` and `record-tables.test.ts`: checks added, none taken out.

## Checks
Types of config, sim and web; eslint on the files changed. Vitest: eight app files 1,639, risk-lines, record-tables and storm-truth 59, the new files, the pins. Playwright: group-money 4, corporate 10. Looked at Structure (light) and Ratings (dark).
Business frame, cards, capital markets, desk states, seized frame, all of config, and the sim's cards, ratings and data services: 600.
Not run: whole suites, `visual` (Ratings, Structure and Disasters will differ), Disasters in the browser, supplied data.
