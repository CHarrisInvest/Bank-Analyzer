# Part E, reviewer 2: use, first half (syndications and the loan market still to come): FAIL so far
Copy `side/rev-e2`, put back as it was. Scripts, texts and images: `scratchpad/rev2/` (`scripts/`, `txt/`, `img/`).
**How I played**: Chrome on a production build with the invariants on, port 5200. The invented counties have no funds, mortgage companies or floating loans, so I made two banks on the shipped data (Denver, $400M of capital; `rev2/real-a`, `real-b`) with 12 and 6 lines, and played orders on the pages. As in `bin`, examiners' ratings were held good. One such game has a holding company with an overdue bill (`real-overdue`), and one runs to January 2032, when most agreements have ended (`real-late-*`).

| Family | Verdict | What was played |
|---|---|---|
| Treasury management, services | FAIL (B7) | Terms past a limit refused beside the field, then signed, played as told; closed, handed over at $3.90K, done the month after |
| Safe boxes | PASS | Signed, withdrawn (focus right), signed again, two months: 21 of 200 let, sums agree |
| Cards | FAIL (B1) | Own cards for five years beside the agent program; agreements, closing; costs and result equal Performance |
| Merchants | FAIL (B2) | Next step signed; referral run out, renewed under Partnerships, started again, at work; closed and handed over |
| Sponsor, prepaid, health savings | FAIL (B3, B6) | A bid at the proposed terms, six months: 9,644 accounts, $1.30M, figures agree; a desk with no program; closed |
| Correspondent | PASS | Deposits called back as told; closed, handed over; agreement run out |
| Funds, asset-based, warehouse | FAIL (B5, B6, B7) | All investors called on ($12,976,394 told, $13.0M done); 3 lines renewed; a failed borrower: $300,000 told and recovered, its draw released; closed, handed over |
| Leasing | FAIL (B4, B6, B8, B9) | Closed, handed over, three months on; agreement run out |
| Securitization | FAIL (B5, B8, B10) | Issue drafted both ways, sold: rating, notes, loss and cost as told; closed; run out, renewed, started again |
| Customers' swaps | FAIL (B8) | 8 signed, 7 taken; one ended early; closed; run out, renewed, started again |
| E13's screens | PASS | See the end |
| Themes, 200% text, keyboard | PASS | 8 pages in one theme each (4 light, 4 dark), at 100% and 200%: nothing cut or outside; `walkPage` on boxes, treasury and cards |

## BLOCKING
**B1. Own cards end the agent program's intake, and nobody says so (E2).** `clearing.ts:148` sets the agent program's room to 0 for as long as the bank has own cards. Neither the launch of own cards (all five steps read; only the takeover tick names the program) nor the agent program's page says it. That page shows "Applications 0 of 0", "Nobody won", and "Room for more: No. Its plan, its people or its cash left no room", which is false. The player pays about $1,080 a month for a desk that can never win anyone. Show: the project's own game `issuing`, business 1.
**B2. "Raise its agreement to the next step" closes the merchant business at once (E2).** The form says "The one in force ends with it, and its merchants come along as it opens". Signed in January 2029: that month the referral is "Winding down", takes no shop, and cannot be restarted, while the new one waits for a review (March, odds 97%) and opens in June at the soonest. If refused, the old one is still closing. `closing.handed` says this for a conversion; here it is missing. Words: `ui/families/cards.json:44`.
**B3. Prepaid cards beside a sponsor bank: approved, then refused for ever, for a false reason (E3; `settle.ts:118` and `:219`).** Both use one deposit product, so the second can never be set up while the first is at work. Projection, review, page and refusal all say "An agreement or a license it rests on is not in hand, or runs out within a month". The page says beside it "Every approval is in hand" and "One payment opens it". The proposal can be signed and its filing paid for. Show: `partnered`, start `prepaid_payroll`; or `real-a`, business 6. The true sentence exists already in `submitEntities`, for two in one batch.
**B4. Handing leases over: sentence and projection say opposite things (E6; `ui/families/pools.json:68`).** "Serving costs more after", beside +$126,878 of operating expenses saved in 12 months. Played: $20.9K a month at work, $2.47K in the month of the handover ($2,000 of it the move), $462 three months later. Only the fee for each lease is dearer; the desk's people and systems go.
**B5. Handing over the service of lines changes nothing (E5; `files.json:49,61`).** It says "The bank named deals with the borrowers from this month" and "What it affects: the work left for this bank". The projection is $0, and after it fund finance still has 4.5 people and $97K a month, the warehouse 6.8 people and $110K, as before; orders for the funds stay open. In `ndfi.ts`, `abl.ts` and `warehouse.ts` a successor is a name and nothing else. Same in securitization (E6, `pools.json:43`) where another company collects already: "has the fees for it", "Fee income, which ends", and nothing moves. Say that it eases nothing, or do not offer it.
**B6. A desk that is barred says all is well, or names a false cause (E5, E3, E6; `words.ts:176`, `files.tsx:158`).** The holding company has an overdue bill, so the group is restricted (`ndfi.ts:81`, `abl.ts:78`, `warehouse.ts:68`, `equipment.ts:183`). The three lending pages say "Allowed: Yes, nothing bars it", "Working: Yes, nothing interrupts it", then "New lines: Stopped. Something the desk needs was missing: see Can it do business", where nothing is. "Room for more" blames "its plan, its people or its cash" with over $350M in cash. Leasing blames "the bank's capital" at 85% leverage. The player loses months of business with no way to learn why. The same sentence stands on a sponsor desk whose only want is a program. Show: `real-overdue`, businesses 1 to 4.
**B7. "Working: No. Its own checks stopped it from taking new business" on a desk told to close (`words.ts:164`, `businesses.json:317`).** Seen on treasury, merchants, fund finance and warehouse, from the moment the closing is signed until the last customer. Correspondent and own cards say "Yes" in the same state; leasing, securitization and swaps say "It is winding down", which is right. E1's handoff saw it; it was not mended.
**B8. "Paid for three months more" is false for three lines (`business-orders.json:18,19`).** Securitization: people $17.0K a month, $34.0K in the month it closed, $0 the month after, so one month. Leasing the same (`equipment.ts:454`). Swaps: one month by `swaps.ts:144` (read, not played). The sentence is B3's, on these families' closing panels.
**B9. Leasing counts its people two ways on one page (E6; `standing.ts:83`).** Top: "1 person worked there". Below: "1 lender, 1 more to serve the leases", and salaries for both ($17.5K). Once closed: "0 lenders, 1 more" beside "1 person". `TEAMS` has no entry for leases.
**B10. Securitization's "Set how it works" opens as changed (E6; `pools.tsx:258`).** With nothing touched it says "Not yet in force. Select Set its terms to apply these changes", works out a projection and lets the desk's one order of the month be signed for nothing. `planPoolTerms` writes the keys in another order than the desk holds them (`mode, review, utilization, override`), and the two are compared as text. Show: any desk whose terms were never changed (`real-late-b`, business 5). No test opens the form untouched.

## NON-BLOCKING
1. **Swaps the month turned down** (E9): 8 foretold, 7 signed ("as things stand" covers it). The page then gives a sum alone, "Not signed $1.21M", and Home says "Refused: loan changed." The close keeps the loan and the reason: name the customer.
2. **Words of a business at work on one that is closing**: leasing "Expected to bring 75% of the leases, until November 2031", also in January 2032, and "What it signs"; swaps "Its fee is 0.35% of each new swap, and it may use 100% of its room"; lines "Interest on a new line, at the price the desk asks now"; "No order makes it longer: see it under Partnerships". One condition each.
3. **A closed securitization desk costs $12,000 a month until its last loan is repaid** (343 months here), and no order ends that. The closing says "watched and reported on" and no sum.
4. **Release a draw** (E5): the guidance names cash and closing, not that it gives back what was set aside ($900K here; the projection shows it). "Which closes its line" of a sale is untrue while a draw waits.
5. **"Asked for"** means two things in one row of the funds' table: "In order, $775K asked for and not paid yet" (a draw the bank owes) beside "$1.21M asked for" (of investors).
6. **Safe boxes** open with 100 at $10 and "No changes to apply": the proposal can be signed only after a figure is touched (`Boxes.tsx:69`).
7. Lots of loans run "354 months" and "28 years" in one column. Income and what is left are two near blues in the chart (it has a table).
8. "Its order for ..." is the name of two regions, one inside the other (`MonthOrder`).

## E13, checked by my own sums
- Credit quality: rows add up to the balance and the allowance on three banks, one with a fund's loan ($33.9M, $501K).
- CRA: $1.30M set, $750K held, the rest costs $10.9K a year: right.
- Products and accounts: the line and its state are right for lines at work, stopped, approved and not paid for, and not had; "none on the books now" is right.
- Customers: 527 and 132 card holders are the desk's 659. Facilities: people by line are the desks' own. The first explanation shows once, closes, and stays away on the next page.

## Not played
Syndications and the loan market (not handed over). A held processor's statement, a failed client bank, a held program and a lost swap dealer never came in 72 months of play. `merchantSub`, `merchantCompany`, `leasing`, `leasingCompany`, `securitizationOffice` and `swapOffice` were not opened; health savings with a program neither. The launch forms were read for prepaid and own cards but not signed there: my businesses were launched on the forms' proposals by the engine. No page in both themes, no 1440 wide but E13's. No project tests were run (reviewer 1, GitHub).

# Second part: syndications, the loan market, swaps as mended: FAIL
Copy `side/rev-e2b` (tree 220f97a0), put back. Scripts in `rev2/scripts2`, texts `rev2/txt/l-*`, `o-*`. Games: `loan-games.ts` (seven banks; thin, stopped, 60 days late, written down, closed), a bank with the desk on the shipped data (`real-c`), and the swap, leasing and securitization companies on `borrowerFiles`. B1 to B10 were reported on the older copy and are not mended in this one.

| Row | Verdict | What was played |
|---|---|---|
| E9.1 rule and proposals | PASS | Rule cut from 25% to 10%: the proposal went from $992K to $397K at once, on the desk and on Participations; orders inside, over and lighter than the rule marked right, before and after signing; cash and room shown |
| E9.1 stopped; not well capitalized | FAIL (B12) | "It is stopped" and "by hand the desk cannot lead either" stand where they should; the page's first panel says the opposite |
| Item 23, a led loan behind | PASS | 60 days late: the sentence and its figures are there; written down: "collateral being sold", the pieces of all banks cut alike |
| E9.2 why an order was not filled | FAIL (B13) | 12 purchases signed on the screens, none filled; 2 filled in the game's own play are told right |
| Item 25, a bought loan sold on | PASS | $1.02M and $1.89M paid, beside "about $1.04M and $1.92M" a month earlier; well and thinly capitalized alike |
| Material loans keeps the sale | PASS | Both ways: a watch set there kept the sale; an offer taken here kept the watch |
| Closed to the end | PASS | 61 months after the first month of closing the last loan was repaid and the page says so |
| A swap signed, ended early | PASS | 29 chosen, 12 foretold for $7.04M and $24.7K; exactly those came, the refusals told by row; one ended: gone, its cash back |
| A dealer failed, another found | FAIL (B11) | Loss $131K told; a new dealer took the one swap that was given him |
| `swapOffice`, `leasing`, `leasingCompany`, `securitizationOffice` | FAIL (B9 again, B14) | Opened and read; figures add up |
| Looks | PASS | Both pages in both themes, at 100% and 200%: no page wider than the screen; `walkPage` on both |

## BLOCKING
**B11. After its dealer fails, the swap business can never sign again, and the page tells the player to start it (E9).** A failed dealer stays failed for good (`swaps.ts:342`), the form signs with the agreement's dealer alone, and a renewal must be with the same one (`swapBar`). Yet the page says "What stopped it is cleared. It waits to be restarted". Restarted, five months on: "Allowed: Yes", "Room for more: Yes, it can take on more business", "Room for new swaps $15.0M", "Swap dealer: Clearing. Takes the other side of every swap. It runs until July 2041. Renew it under Partnerships", where the failed dealer stands as "Works". Each new swap is then "It would not be signed. The dealer has failed", and the company pays $30.5K a month until it cannot pay its bills. "Find another dealer" mends one old swap, not the agreement. Say at the failure and at the restart that nothing new can be signed under this agreement, and that closing is the way on. Show: `rev2/o-failed.denovo`, business 1.
**B12. A bank not well capitalized: the first panel says the desk may take on more (E9, `selectors.ts` and `words.ts:169`).** "Allowed: Yes, nothing bars it", "Room for more: Yes. It can take on more business", above "It leads no new loans as things stand. The bank is not well capitalized". The same page says yes and no. `standstill` knows the answer already. Same root as B6. Show: `thinned` in `loan-games.ts`.
**B13. "Other banks paid more for the rest." where nothing was bought (E9, `families/syndications.json:53`).** All 12 orders I signed on the screens came to "Done: None" with that sentence. The alert of the same order says something else: "the part was no longer on offer" (`business-words.ts:153`). One wording for nothing bought, another for a part, the same in both places.
**B14. A leasing company of the holding company is written up as the bank (E6, `families/pools.json:6,71`).** Its own page says it is "outside the bank"; below, "The bank buys equipment a customer has chosen", "What is left of the bank's money in equipment on lease", "The leases themselves stay with the bank".

## NON-BLOCKING
1. **On the shipped data the bank never buys a loan** (for Phase 12, and the page hides it): with every offer ordered for 36 months, 0 of 56 orders filled: 53 outbid, 3 withdrawn. The player pays the price shown and never more (9.27.8), and the rule goes on proposing. Until the figures change, say on the page how seldom such an order is filled.
2. A desk winding down still offers "Set how it leads", with "Lead new loans" and its fee; it can be signed and does nothing (projection $0). Every other desk closes that form.
3. After a dealer fails: twelve lines "$765 is to come back from Clearing", one for each swap, where one sum would do; and one new dealer a month for twelve swaps that all end within eight, which the form does not say.
4. A swap company run by its head: "it may use 100% of its room" beside room of $24.0M where its people can carry $30.0M. Its head keeps to 80%; say so there.
5. A led loan 60 days late, and one written down, are still "Graded strong". It is the grade on file: say "graded strong when last looked at".
6. The tables of Participations scroll sideways at 200% without the line "More columns across" the borrowers' tables have.
7. Looking after one led loan of a closed desk costs $25,150 a month against $2,000 of fees, for five years. The closing names no sum (see 3 of the first part).

## Not played
An order filled in part, over the limit on one borrower, for want of cash, or declined after a look: none arose on the screens. A loan of the bank's own led in a month I played (the game's fixture leads it). The dealer's failure was made certain for one month, as `dealerFails` does.

# Recheck after round 1 (tree 302d8215, copy `side/chk-2`, put back): FAIL, on small things
The same games and pages, on a new build with the invariants on; scripts in `rev2/scripts3`. Beside them, fund finance, asset-based lending, warehouse, leasing, treasury, cards, merchants, sponsor and correspondent were each put under six states (as they were, a most of 0, 1% of their time, a department head, weak compliance, an overdue holding company), the first panel read and a month played.

| No. | Now | How |
|---|---|---|
| B1 | GONE | The program names the bank's own cards in both panels; the launch says so at its terms |
| B2 | GONE | Before signing: "starts to close as this month is played and cannot be started again, whatever the review says ... the bank is left with neither" |
| B3 | NOT quite | Barred with the true cause in catalog, launch and payment once a sponsor bank is set up. **Not before**: see N1 |
| B4, B5 | GONE | "Paid no more ... dearer for one lease"; "It eases nothing here"; issues: "nothing changes" where another collects |
| B6, B12 | GONE | One cause in both panels, and nothing new came where one was named: overdue bills, thin capital, a most of 0, no time left, a head with a borrower behind, weak compliance, no program |
| B7, B8 | GONE | "It is winding down" for all; one month for leasing, issues and swaps |
| B9 | GONE at work | 2 people above and below. Closing: see N2 |
| B10 | GONE | "No changes to apply" |
| B11 | GONE on the page, NOT in Partnerships | Played as told: closed, 4 payments foretold, each paid as proposed ($18,150, then $30,180 twice, and the last), over in January 2032, the month told. Partnerships: see N3 |
| B13, B14 | GONE | "Nothing was bought: other banks paid more, or its seller had none left to sell"; the leasing company speaks of itself |

## BLOCKING
**N1 (B3, E3; `settle.ts:216-226`).** The bar looks only for a business already set up. On `real-c` I signed a sponsor bank and then prepaid cards in the same month, by the forms: no word that the two shut each other out, both reviews to be paid for, and the second's review still says "It is set up in December 2028 and works from the month after". Whichever is paid for second can never open. This is how my first game came to it. Say it wherever the other is proposed or approved as well.
**N2 (new with `TEAMS`, `words.ts`, "fewer than it needs").** Leasing that winds down with one person left to serve its leases: "Staffed: No. 1 person worked there in the month last closed, fewer than it needs". It needs no lender any more and has the one it needs. Before the round it said "Its people have left". Show: `real-late-b`, business 4.
**N3 (B11, Partnerships).** One screen says of the same dealer "The company has failed" (twice over in its entry) and, in "Companies the bank relies on", "Works". Its text on renewal still says "An order in any month makes it longer on the same terms, with the same company".

## NON-BLOCKING
1. "The holding company has bills or debts past their date. Pay them. Go to Structure": that screen shows neither the sum ($87,571) nor any way to pay it, nor does another Corporate screen. The cause is right and Corporate is part F's: **F1 has to show the sum and the way**, or this sentence sends the player nowhere.
2. A sponsor desk with no offer waiting is told "Answer an offer of a program", above "No program asks now. One asks about every three months".
3. Asset-based lending with no borrower and 1% of its time: above "It had no room left", below "New lines and renewals: Open". The share is too small for one line.
4. The news of a purchase says it twice: "nothing was bought: other banks paid more ... Nothing was bought."

Not checked: a run and a regulator's hold (the builder's test plays them), "Send money home" (my swap company ended with nothing left), looks of the changed pages, suites.

# Recheck after round 2 (tree 59b11454, copy `side/fin-2`, put back): PASS
Played on a new build with the invariants on; scripts `rev2/scripts4`.

| No. | Now | How |
|---|---|---|
| N1 | GONE | `real-c`, both orders, each through seven points: open before; barred in the launch and the catalog once the other is signed; open again when that order is withdrawn; barred while it is reviewed, being set up, approved and told to close; open once it is gone. The other is named, with what has to be done first ("withdrawn", or "closed ... and wound down for good") |
| N2 | GONE | "Yes ... for what is left to serve": leasing on `real-late-b` (1 person) and just closed (2), funds, warehouse, issues, syndications |
| N3 | GONE | A failed swap dealer: "The company has failed" once, "None: the company is gone", "It cannot be renewed", and no "Works" any more. A clearing firm that failed (`providerDown`): "Down until May 2029", then its successor "Works" and the dealer is "Stopped" until started again |
| Notes 2 to 4 | GONE | "Answer an offer of a program once one comes"; asset-based lending at 1%: one cause in both panels, "Renewals alone"; "Nothing was bought" once |
| B1, B6, B12 again | still gone | Agent program, overdue holding company (three desks), thin capital, treasury with 23 waiting |
| What the round added: a closing company's bills | works as told | The swap company with a failed dealer, in debt: paid $18,150, $48,330 and $60,360 as its page asked. Over in December 2031, the month told from the first payment on; $7,330 left was told, sent home by its panel, and "nothing is left of it" |

## NON-BLOCKING
1. In the second month of those payments two sums stand on the page. The form and "What waits" ask for $48,330, all it owes; "Funded" by its code (`lacking` in `words.ts`) says that it lacks $30,180 of that. The larger ends it sooner, and what is over comes home. Both are true; one word on why more is asked than is lacking would do.
2. "What waits" told of about $4,600 and $4,200 more in November; when November came nothing was asked. The payment due now stands under the later ones there, since it has no date.
3. Still for F1: "Pay them. Go to Structure" leads to a screen with neither the holding company's overdue sum nor a way to pay it.

Not checked: the capital of a new bond dealer and its study (W1), companies with clients that close in debt, suites, looks.
