# F1b: the group and its money (Corporate > Structure)

From ba3488e3. On `claude/s35-lane-a`, in three commits after "F1b, base": the second was pushed to keep it, so they are not squashed. No result of a game moves; no saved field, pin or existing test changed.

## What a player can do now
1. **The companies of the group**, one table under the drawing: owner, stage, cash, capital, what each owes, last month, last 12 months, and the way to its page.
2. **Money for the businesses**: capital in, a first payment, the cost of setting up, a month's loan, money home. Several businesses in one signing (item 127). Each row says the most the game takes now, or why none. The page says that nothing is set aside when signed, and that more than the board lets go at once takes several months.
3. **What the holding company owes past its date** (item 135): the sum, since when, the sum that clears it with a year of bills, and each way to the cash with the month the bar is gone. Bills pay themselves once there is cash, so there is no "pay" order: the ways are money home from a company of its own, a dividend from the bank, a sale of new shares.
4. **More capital into a company at work that owes nothing**, a small municipal dealer included.
5. **What holds the money back**, in words: the bars, a closed company's money that waits, a lost standing as a financial holding company with every reason and the companies it stops (item 121).

## Proved by doing it
- Browser: the page of the bank that owes $54,686.79 is followed (new shares, reviewed, signed, four months played): the debt and the bar are gone. A test holds the month told to the month it comes.
- Browser: two businesses paid in one month by one signing.
- The dealer: paid the most, its largest issue grows.
- Every "most" is tried in 13 games: that sum is taken; for a loan and money home, a little more is refused.

## The raw data
All 34 blocks of `Detail` on the five screens (and three on Structure) are gone, and `Detail` with them. 33 became closed tables with names and units (`record-tables.ts`, words in `ui/corporate-records.json`). Gone:
- Ticket, "Applied and proposed paths" (921 fields): the table above it has both ends; months of the path in force are under Plan > Capital plan. **The proposed path's months stand nowhere now.**
- Board, the limits in force: Risk > Limits and Bank > Capital. The plans stay.
- Structure's three: the companies table, "What holds the group's money back", and Reports > Regulatory reports for the holding company's ratios.
- The model's own workings inside blocks (demand factors of an offer, price calculation, weights of a forecast) are left out and stand nowhere: they were steps, not results.

## F1b, look
- **The small dealer's way in**: "One issue" on its page has "Pay in more capital", and "Room for more" leads to Structure too (`holds.issue`). Its row says how much more carries the smallest issue; the order proposes what carries the usual one, as far as the board and the cash go. Followed in the browser: paid as proposed, the cause is gone. New game `smallDealer`.
- **Found by following it**: `?with=1` is read as a number and `useAsked` takes text alone, so a link by number led to no row. Mended in `Group.tsx`; `useAsked` is as it was (its other users pass names).
- **Structure in plain words**: the subtitle, the applications and their history; costs and odds are told only while there is something to ask for.
- **Stay as they are, since `corporate.spec.ts` reads them**: "Form BHC", "Queued · BHC", "Queued · No election" (now shown only until the standing is given), "Withdraw queued corporate filings".
- **Dividends**: "Available" is "Free cash".

## Known
- `groupMoney` tries orders on copies: 0.1 to 0.6 s on this machine, asked for by this screen alone.
- The sale of shares is followed as an order alone; six months are followed.
- A lost standing is tested on made figures and seen once, in the game of the bills.
- Status words of common orders, dividends and applications stay the engine's ("settled"): existing tests read them. Some of the engine's sentences there are still terse (`trading.basis`).

## Checks
- Vitest, all passed: the two new suites 25; config, corporate and reports in one run; sim organization, holding-capital, one-purse, bank-purse and entity-books 76; corporate, common, distributions and withdraw-hosts 78; business-orders, host, client and forecast-client 117.
- Playwright, all passed: group-money 3, corporate 10, reports. Types and eslint clean.
- Six key lines undone once: four caught at once, one after a check was added (other banks' fees, dollars for cents), one changes nothing in this game (debt and restriction lift in the same month).
- For "F1b, look": Vitest 909 (group-money, business-frame, business-words, capital-markets, risk-lines, business-games, holds, orders, organization, config), Playwright 25, all passed.
- Not run: whole suites, `pnpm verify`, save and economy-game, visual. `visual` pictures of Corporate will differ.
