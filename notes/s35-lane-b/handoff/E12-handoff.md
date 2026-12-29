# Unit E12: community development and processing (paths under denovo/)
Lines communityDesk, cdc, cdcCompany, processing. Built. No month, saved field, `SAVE_VERSION`, pin, saved sentence or digested file changed.

## Built
- **Community development's page**: offers for the month with rate over or under the Treasury, payments, and for tax credit funds their price, credits, losses and **paper, with what is wrong with it**; what the coming month would make of each; what is held, what is still promised and the next payment; the **15% limit with what counts to it and what is chosen**; tax credits still to come by year; months, with the credits' part in the bank's tax apart; what moved the holdings (write-downs and the cost that runs off); payments that found too little cash (`missed`), what an order came to, what a corporation lacks.
- **Processing's page**: requests term by term with room for each; clients live, brought over, leaving and why; platform, people, last outage with credits and repair; **what the bank charges it, by the three prices and the most signed for, apart from what clients pay in all and for an account** (item 96); months and accounts, each adding up.
- **A contract or an offer signed and dropped by a closing of the same month is told** on the page as soon as the closing is signed (item 91).
- **Guidance of `community-view.ts` reads its figures from the config** (item 57), as do the page's words; a test changes a figure and finds the text changed.
- Launch terms of all four lines. Words in `ui/families/{community,processing}.json`.

| Order (one a month) | Control | Refused or left when | Held by |
|---|---|---|---|
| `community` takes | Take on offers | over the limit, offer changed, stopped; people, cash or capital: told by `monthAhead` | sim, web, browser |
| `community` policy | Set its terms (who decides, most in all, most of one, least rate, kinds, review) | figures out of bounds, winding down | sim, web, browser |
| `community` renew | Partnerships (E10's), linked from the page | not longer, another network | sim (its refusals) |
| `dataServices` signs, step, stop, policy | Sign contracts, Add room, Stop serving a client, Set its terms: **one order holds all that is drafted** | no room, cash or people, behind on bills, stopped, a client gone | sim, web, browser |

## New in the engine
- `community-desk-view.ts`, `processing-view.ts` (reads). Reasons in `submitCommunity`, `submitDataServices`, `servicesConflict`: the old checks one by one. 800 random orders on four desks over 160 months, by this engine and the base's: same answers, codes and hashes, a reason for each of 476 refusals.

## Shared files changed
Lines of my own in `family-views.ts`, `families.ts` and the index files. `clients-words.ts` (mine): one type widened. Nothing of `Orders.tsx`: the closing's own form does not warn beforehand, the page does once it is signed.

## Choices by default (the other course)
- An order the game would refuse cannot be signed: its button is off, with the reason (let it be tried and refused).
- An offer keeps the change list's number, "Development fund 41001" (number them afresh each month, and two would share a name).
- Several things for the processor are drafted under their own headings and signed together, since the desk takes one order a month.
- A policy of $0, as every desk opens with, is told as one that takes on nothing.

## What a reader should know
- At the usual rates no size of community lending covers the desk's costs; the page and the launch say so.
- **Left of item 57**: the returns grid of Reports and the names of risk-weighted items on Capital are other screens', and are as they were. **Left of item 96**: Profit by line itself (`health.ts`).

## Afterwards ("E12, look")
- **The desk works, and the answers at the head are right.** Its bounds are $0, so its head leaves every offer. The page now says that beside each offer; a test holds the words for eight states (bounds of $0, not chosen, a fund only you may sign for, the limit, a kind left out, too large, nobody there, really stopped).
- A name keeps its number on one line.
- **Processing with too few people**: the desk's own month is played on for three years, with nobody new. In the game shown 2 people never bring over the 3 clients signed for; 7 would serve all from December 2030. Said beside the bound and under "What stands in its way", and held by playing the game itself. "Staffed" and "Room for more" are of the month closed and of the platform, and were left.
- Break-even: lane A's sentence stands here too (commit 7627ddb9).

## Existing tests changed
- `family-capital-markets.test.ts` (lane A's): it took guaranteed lending as a line without a team, which it has had since E4; it now asks for a line that is not there. **It failed on my E4 commit 67cca772, which I had not run it on.**
- `business-games.ts` gains `development`, with a row.
- `lending.spec.ts` (mine, E4) waits for the signed line before Continue.

## Checks
- Vitest: family-community-processing 6 and community-processing 8 (new); all 13 community files, all 8 of data-services, title-company-with-community; business-refusals 10, business-words 263, launch-ahead 17, launch-terms-form 593, save 22, economy-game 12, withdraw-lines 6, business-games 23, start-business 863, capital-markets 25 and 13, config 207: all pass.
- Playwright: community-processing 5 (new), lending 6, active-businesses 12, businesses, partnerships, add-ons and capital-markets 27: all pass.
- Types and eslint of the changed files: clean. Looked at: dark at 1440, light at 1280; community development at 200% text.
- Not run: whole suites, `pnpm verify`, visual.

## Records needed
OWNER_DECISIONS rows for the choices; STATUS items 57 (the line), 91 and the page's part of 96; the design log. Committed screenshots: none beyond A1's.
