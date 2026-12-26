# Part E, correction round 1: the frame of a business's page (copy `side/fix-frame`, from tree 220f97a0)
No month, saved field, pin, `SAVE_VERSION`, digested file or refusal changed: read models, words and screens alone. Of `family/` only E11's `company-orders.tsx` was taken over, word for word, with its lines of `insurer.json` (`company.left`, one sentence of `orders.home`) and `insurer-ui.ts`.

| No. | What changed | Test that fails without it |
|---|---|---|
| R3-1 | `pay-in.ts` answers for a company that winds down: what it owes by its line's own rule (as `entity.support`), the payment the engine takes to the cent, further payments where it comes to owe again, the month it is over. Told in Funded, What waits and "Pay in what it lacks"; a cent over is refused at the field. Insurer and title companies keep E11's own form, and the frame's is not shown beside it | `closing-money.test.ts`: 17 kinds of company, each closed owing: left alone never over, paid once over in the month told. Browser: a municipal dealer's company and processing, played to the end |
| R3-18 | E11's `SendHome` on the page of every company that is over. "What became of it" says the sum it still holds, and why it cannot go home where it cannot; "nothing is left" only where that is so | `closing-money.test.ts`: 20 kinds sent home to the cent; browser: settlement company |
| R2-B6, B12 | `holds.ts` (new), `standing.holds`: for each line the questions its own lock asks of the bank and its owner: a run, not well capitalized, a new bank's capital, the regulator's hold, the holding company's overdue bills, restriction or capital; then its head, a most of 0, no program, no room. "Room for more" names each with where it is mended; "nothing bars it" only where nothing does; where nobody asked, it has room and says so; where the engine knows no cause, no cause is named | `business-frame.test.tsx`: every open business of every game x four causes, the month played: named, it takes nothing new; not named, it goes on, or its bars say why |
| R2-B7 | "It is winding down." for every line; the bars of a launch and what mends them are not told of one on its way out | same file, every business of every game told to close |
| R3-16 | `standing.seized`: stage, answers, What waits and orders say its state has taken it over, and nothing else; `payIn` is null. "Add capital, then restart it" is now a mend, shown only where a restart can come | `seized-frame.test.tsx`: a storm of $12M played, every month from the seizure to the end; `business-frame` |
| R3-6 | An agency's next date is the last of its insurers' ends, or its license if that is first | same file, four orders of dates; every other business: no later than its first agreement to end |
| R2-B8 | `standing.severance`: 1 month for leasing, securitization, swaps and syndications, 3 for the rest | `closing-money.test.ts`: 20 companies, wages of the closing months read from their books. Syndications are a desk of the bank: read in the code, not played |
| R3-19 | "3 people worked there… Nobody who brings in new customers worked there." | `business-frame` |
| R3-21 | "It has not paid $X that is past its date", tax with it | `business-frame` |
| R3-22 | "Tick its review again among its terms on this page, or hand it to a department head" and no link away | `business-frame` |

Beside the list: a stopped business whose agreement cannot be renewed "is to be wound down: nothing starts it again" (reviewer 3's note on the trust department).

## For the others
- **E11 (`company-orders.tsx`)**: nothing has to change. `SendHome` draws nothing where money is left and may not go: that is said in "What became of it".
- **Lane A, B6 and B12**: `business.standing.holds` with `businessesUi.holds` gives the true cause for "New lines: stopped" and for leasing.
- **Merging**: I edited `businesses.json`, `business-orders.json` and their schemas, `standing.ts` (new fields, `runsOut`, `joins` untouched, `TEAMS` untouched), and added the game `owing` to `business-games.ts`.

## Existing tests changed
`businesses.test.tsx` (the bills' sentence), `restart-words.test.tsx` (new fields; the review's link), `business-orders-ui.test.ts` (months paid after are no longer a figure of the config text; `closing-money` plays them).

## Checks
- Vitest: all of `apps/web/test` and `packages/config/test` 2,585 of 2,585 on the final text; 14 engine and config files 735 of 735, `save` and `economy-game` pins, `restart`, `partnerships`, `line-history`, `launch-ahead`, `break-even` among them; `seized-frame` by itself after.
- Browser: active-businesses, insurer, community-processing, files: 26 of 27; the one that failed asks for "three months" in words, mended, and passes. The whole of them was not run again after that.
- Types of sim and web, eslint on what I changed: clean.
- Looked at, light and dark: a processor that owes in its closing, a settlement company with $525,000 left, fund finance with nobody asking (`s35/E-fix-look/`). Not looked at: a seized insurer (read in text only), 200% text, touch.
- Not held by a played month: a run (it may end as the next month opens; the hold is said while it stands), and `capital` in games with a bond dealer.

# The three joints with lane A (copy `side/fix-frame2`, from tree 79d6a575)
| No. | What changed | Test |
|---|---|---|
| R2-B11 | `holds.ts` knows a swap agreement whose dealer has failed (`dealerGone`, which `SwapsView.dealerFailed` now asks too), of a stopped business as of an open one. Allowed: "It may be started again, and could then sign nothing new"; What waits: it is to be closed; Room for more and the order "Start it again" say why and what is left to do | `business-frame`: stopped and started; browser: the dealer's failure in `family-corrections.spec.ts`, now through the first panels |
| R2-B1 | The hold `ownCards` (`cardsReplaced`, which `CardsView.replaced` asks too): the program names the bank's own cards | `business-frame`, game `issuing` |
| R2-B6 | One cause, from `holds.ts`: the lending desks and leasing show its words (`heldBecause`). `credit-cause.ts` keeps only what stands before it (people, cash, an incident). New holds: a line too large for the bank, a borrower behind, a draw that waits. "New lines and renewals" may read "Renewals alone" (`files.tsx`), where a full desk, its head or a most of 0 stops new lines only | `lending-holds.test.ts` (new): 3 desks x by hand, policy, head x 24 months: said to be stopped exactly in the months the lock then stops it; `business-frame`: both panels in every game x 8 states |

Found on the way: lane A's cause blamed a waiting draw where the lock of funds and asset-based lending does not ask for one; and the family panel said "Open" in a month whose lock would stop the desk, since it read last month's.
Lane A's `family-corrections.test.ts` changed: the words are the holds' own, and a bank that is not well capitalized is named as that on leasing.
Checks of the three joints: all of `apps/web/test` 2,508 of 2,508 (`business-frame` over every game of `BUSINESS_GAMES` in it); the `family-*`, closing, restart and standing tests 328 of 329, the one mended and passing since; `lending-holds`, `save` and `economy-game` pins pass. Browser: the seven files 38 of 38; after the last change of `holds.ts` only `files` (2) and the dealer's failure (1) again. Types and eslint clean. Not looked at by eye: these three pages.
