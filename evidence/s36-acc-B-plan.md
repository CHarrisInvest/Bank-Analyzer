# Unit B: what is played, and what each must show (written before any result)

Tree: a1ee7088. `long-play.ts` is a new script of `packages/sim/bin/`; every game keeps every invariant of the engine on, and beside them a reckoning of its own (`bin/own-books.ts`) that reads the journals, never the engine's totals.

## The reckoning of its own, each month
For the bank, the holding company and each company it owns:
1. every entry of the month sums to nothing, and the last close plus the month's entries is this close, account by account;
2. cash = cash before + the month's cash lines, and is never under nothing;
3. equity = equity before + income + other comprehensive income + what was posted straight to it;
For the group:
4. what each owner carries a company at (every entry on it since it was formed) = that company's equity; the same for the bank at its holding company;
5. assets and cash added up over all books, less what one owes or owns of another = the consolidated balance sheet; the group's equity = its holding company's;
6. the group's result = the results of all books added up, without what one takes up from another.
Each loss once:
7. repairs after storms are booked only in the month of a strike in a county with an office, and as large as reckoned by hand from the offices' cost;
8. the bank's operational losses of the month = the everyday losses + the incidents named in its record; a supplier's failure is paid for once, in its month;
9. an insurer's claims owed = claims owed before + claims of the month − claims paid, gross, on its ledger;
10. a led credit: principal, sales, losses, forgiven, taken in kind and collected later, with what is still out, come to what was placed;
11. guaranteed loans: sold = prepaid + scheduled + defaulted + still out, and paid back by the agency + still claimed = defaulted.

## Games
| Id | Data | Months | What it must show |
|---|---|---|---|
| desk-1 | supplied | 240 | Item 15: a syndications desk at work for twenty years, its month, save and load beside the budgets (1,500 ms, 40 MB, load as measured: there is no budget of its own for a load). Items 10 and 21: credits led unprompted, and each that misses a payment by its own draw put through the held-piece checks. Packet full against bounded at years 10 and 20 |
| coast-1, coast-2 | supplied | 240 | B1 and item 106: a stormy coast at the shipped odds, a bank with several lines (syndications, guaranteed loans, swaps, leasing) and companies (insurer, agency, settlement, processing, community), storms and failing suppliers |
| insurers-1 | invented, shipped figures | 300 | Item 45: one insurer opened, at work, wound down and over; another opened after it in the same group and at work; the second's books start from nothing and the first's end with nothing owed |
| processor-1..3 | invented, shipped figures | 240 | Item 94: a processor that earns over its costs for ten years on end; its tax asset recognized and its reserve released, if reached; offices in more than two counties beside it |
| packets-1 | invented, constant economy | 600 | B3 and item 60: businesses at work; at years 10, 20, 30 and 50 the forecast from the bounded packet is that from the whole game; at one of them twelve or more credit years open |
| packets-2 | invented, moving economy | 360 | the same with a group and an economy that moves |
| shocks-1..4 | invented, odds raised | 96 | B1: led, titled and guaranteed loans, two insurers, title company and agency in one group, through storms, frauds, runs, recessions, consent orders, failed banks and branch sales in random months |

Seeds are fixed in the script by the id and are not changed after a result, except where a row says "search" (processor: the first seed of the list that meets the row is named with those that did not).

## What counts as BAD
A thrown invariant; any of 1 to 11 out by a cent; a save that opens as another game or goes on differently; a packet that forecasts another future or a forecast that moves the game; a save over 40 MB; cash under nothing. A game that ends (closed or sold) before its months is not BAD but is reported, and a row of the table that is not reached is reported as not reached.
Times are reported and judged by reading: GitHub's machine is not the budget's.

## Saves and forecasts
A save each month on a large bank is slow. Supplied-data games: saved, loaded and a month played on both alike each June and December; packets at years 10 and 20. Invented games: each month, but for packets-1 and insurers-1, each quarter.

## Changes made while the scripts were tried here, before any judged game (28 December 2026)
Short trials were played on the shared machine to see that the scripts run. What they led to:
- **Point 8, suppliers.** The reckoning first asked that every failed supplier be paid for once. A trial (`shocks-2`, months 58, 85 and 107) met suppliers only the companies rely on. `src/shocks/suppliers.ts` says the bank pays nothing for those, whose companies bear the outage in their own months. The rule is now: the bank pays at most once for a company that failed, and never for one that did not.
- **Point 7, repairs.** Reckoned on the offices as the month opened and as it closed: the bill must lie between the two (they differ only in a month an office is opened, closed, sold or moved).
- **Point 5, the insurer's commission.** What an insurer owes the group's agency is netted within its assets, so nothing is taken out for it.
- **desk-1** led nothing in its first trials of 48 and 60 months. The reasons, read from the engine: what the desk keeps must be paid for from cash of its own, and other banks take a part at par only where the loan's rate makes up their discount. The player now runs funding, securities and loan pricing by hand, keeps cash, prices the kinds a desk may lead at the highest step, and offers no term loans to businesses (`ci_term`). No figure of the game was changed. The trial then led two by month 36.
- **shocks** are 144 months, not 96; the second insurer is asked for after the first is wound down. The game refuses two insurers at work in one group at once (`line-history.ts`), so "two insurers in one group" is one after the other.
- **processor** games are 300 months. The invented bank has no county market and so one office: offices in more than two counties are played in `coast`, whose bank opens four more branches and owns a processor.
- **parentage**: the holding company passes money it raised down to a bank whose leverage ratio is under 10%. In a trial of `agent-1` the bank failed in month 99 for want of capital its owner held.
- **agent-1, agent-2** (added): the invented bank of `shocks` with no shock, 240 months, for items 15 and 21 where a desk leads often.
- **economy-1** is the row called packets-2 above.
