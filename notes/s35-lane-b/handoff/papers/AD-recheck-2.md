# Recheck 2 of parts A to D (tree abe31b3b): the use of it

**FAIL: one new BLOCKING fault, in the form that round 1 added ("Pay in what it lacks").** B1 to B4 are gone, and so are N1, N2, N4, N5, N7 to N11; N6 is gone but for one date.

Played again in Chrome on a production build of side/ad2-2, invariants on: the real data from founding (seed REVIEW-2) to May 2027, a $60M bank, and eight of the browser’s saves. My scripts are out of the copy.

| Finding | | How seen |
|---|---|---|
| B1 stopped | GONE | the 12-month Syndications again by the screens: "Its agreement has run out. Renew it…", its link leads to the very row, renewed, "Start it again" opens in July, at work in August. The clearing firm down: named, with May 2029. Review missing: mended as told, restarted |
| B2 closed for good | GONE | the closing form says so, with the services that go with it; catalog, add-ons and launch say "for good"; nothing says to start it first. Leftovers: R3 |
| B3 refused | GONE | who, October 2026, $25,000, "from April 2027" on page, catalog and launch; closed in November, open in April as told |
| B4 deadline | GONE | new words true: a year later paid and set up |
| N1 table | GONE | names, stage and headings whole at 1280, 1440 and in touch; the columns to the right are named |
| N2 odds | GONE | 92% on the real bank, two reviews at 82% and 97%, none for a service nobody reviews |
| N4 purchase | GONE | said at approvals, projection and signing, with its $25,000; no blame on capital |
| N5, N7 | GONE | "Approved in", "At work from"; bps in catalog, terms and review |
| N6 people | GONE but R4 | "Its first people start in October 2030" |
| N8 focus | GONE | heading takes it on arrival; renewal, payment and restart their status line |
| N9 | GONE | both sentences |
| N10 leaving | GONE | Back (also twice), a tab by click and Enter, Alt+3, a typed address: asked; staying keeps the draft and the focus, leaving goes there, Forward works, Ctrl+Enter still gives its own question |
| N11 | GONE | |

Also looked at: the team of a payment service (3 people for room of 90; one person "too few"; no basic remote deposit told before signing), bulk change and terms in the month staffing is taken by hand (reason given, the rest of the change still taken, the terms panel cannot be signed), handover, the launch before the first month. 200% text: catalog, refused page, stopped page, closed line, lane, odds, the question of leaving: nothing cut. The bulk and pay-in forms were not looked at at 200%.

## BLOCKING
**R1. "Pay in what it lacks" asks for the wrong sum and does not do what it says.** Unit B3 (`Orders.tsx`, `PayIn`; `restart-words.ts`, `wantsCapital`; `stands.unpaidCompany` in `ui/businesses.json`).
`desks`, played to June 2032: the settlement company is stopped and "has not paid $16,580 that it owes. Its owner pays in what it lacks, by an order below"; the form proposes $16,580. Paid. In July the page says it has not paid **$30,900** and asks for that, while the company holds the $16,580 just paid in (read from the engine). Money paid in settles bills only in the month after, and each month adds some $14,300. Doing as told every month: 16,580, 30,900, 28,640, 12,060; the restart opens after the fourth. $88,180 is put in, "for good", for a debt of $16,580, and the player thinks each time that the payment was lost. Nothing on the page says when the money works, what the company already holds, or that its bills go on. Needed: count its cash in what it lacks (sum and sentence), and say that money paid in this month settles bills in the next and what a month costs.

## NON-BLOCKING
- **R2** (B3, `Orders.tsx`, `NotOpen`). Once an order is signed for a stopped business, every order that is shut by it shows the restart's reasons instead: after signing the payment, "Close it" and "Withdraw the proposal" are not open because "It has not paid $16,580". The cause is the other order. The grouping gives the restart's reasons to all that share its `why`. Right again next month; one line to mend with R1.
- **R3** (C1, B1). Add-ons say "Not yet. The bank cannot take it up any more" of a line closed for good, and "Not there yet, and must be at work first" of the desk it stood on; Integrated payables is told to open card issuing first, above "closed for good".
- **R4** (`words.ts:138`, `standing.ts` `joining`). A stopped business shows a date that is past: in July 2029 "Its first people start in June 2029".
- **R5** (A1, B3). With a restart signed, "Allowed" says "A restart is ordered…" and then "Another order for it is signed this month. Give this one next month."
- **R6** (B3). The button reads "Pay it in in June 2032".
- For F1: a company still open that could not pay its bills has no way on its page to be given money, nor a word of where.
