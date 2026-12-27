# Review of part E, reviewer 3: use, second half (all but insurer and title)
Copy side/rev-e3 (put back as it was). Played in Chrome on the production build with the invariants on; the state read back from the browser's own save and set beside the page, Performance and the engine. Verdict so far: **FAIL**: 14 blocking findings, most of them one sentence or one count, and one true dead end (1).

| Family | Launch form | Order: foretold and played | Refusal | Stopped or run out | Closed to the end | Verdict |
|---|---|---|---|---|---|---|
| Municipal dealer, bank and company | build, partner | take, terms by policy: every verdict came true | over limits | agreement out, renewed; no cash, paid in and restarted as told | yes | FAIL 1, 2, 3 |
| Investment bank | build, partner | sale taken; result as told | "too much" | net capital short: read, sum told | not played | PASS but for 2 (shared code) |
| Trust, estate | trust | handover: cost and month true | handover before closing | agreement out | yes | FAIL 4 |
| Program, private banking, adviser | program | service terms (what the head runs instead is told, true), record of linked clients: insured sum true | rate under the usual | agreement out | program and adviser by the engine | FAIL 4, 5 |
| Broker-dealer | yes | accounts brought over: $6.58M told, $6.58M came | trades unsettled, no room | net capital short: $133,137 told, paid, restarted when told | yes, with handover | FAIL 4, 5 |
| Agencies: full, credit insurance | limited | handover: cost true | before closing | insurers' terms out | yes | FAIL 6, 7, 8 |
| Mortgage banking | yes | purchase, new door | purchase | not played | yes | FAIL 9, 10, 11 |
| Servicing | yes | contract of $100M, handover: $13,906 and rights true | handover | not played | yes | FAIL 8 |
| Guaranteed lending | yes | part sold; handover | handover | not played | handed over; the loans go on | FAIL 11, 12 |
| Community development, bank and holding company's | not played | loan taken, bounds by policy | over the 15% limit | company without cash | winding down, 30 months | FAIL 8, 13, 14 |
| Processing | not played | 7 people and a notice: "all served from December 2030" came true to the month | not played | bills unpaid | yes | FAIL 1, 8 |

Also: community development and guaranteed lending worked by keyboard alone from draft to "Signed" (focus lands on the sentence; Withdraw reached): PASS. Both themes and 200% text looked at or measured on trust, guaranteed lending, processing, broker-dealer: no overflow, nothing cut: PASS. No console error in the whole session. Money reconciles between family panels, first panel and Performance wherever I added it up, but for 13 and the note on processing.

## Blocking
1. **A company that is winding down and owes money can never finish, and no screen says so or offers the cure.** Frame (`BusinessPage.tsx:78`, `sim/businesses/pay-in.ts`, which answers null for `runoff`), shown by E12 and E10. Play `processing` with 7 people and a client given notice, close in February 2031: from August it owes $492,789 and holds $0. The page says "Funded: No" and "Nothing has a date or waits for a decision", offers no order, and stays "Winding down" for good. The engine knows (`entity.support`: lacks $492,789, "It cannot finish winding down until what it owes is paid", read by no screen) and takes a payment of exactly that: the company is finished within two months. The same with a municipal dealer's company ($553,500). E12's own "Closing it" for a corporation says "its owner may pay in what it lacks".
2. **Negative limits.** E10, `capital-markets.tsx` panels and `capital-markets-view.ts` `limits`. A dealer company whose equity is used up shows "One issue may take −$39.9K at most", "may take −$79.8K at most", "At most, on −$160K of the company's own equity". Form a `muniDealerCompany` on $600,000 and play to the stop.
3. **People who never come.** E10, `capital-markets-words.ts:172`. A desk stopped before its first people joined says "They start in August 2029" beside "Staffed: No". Played on: nobody starts, then or in the four months after. Show: agreement that ends 14 months after the signing.
4. **Trust and wealth: clients of a stopped or closing business pay nothing, and the page says they go on paying.** E7, E8: `trust.json:15`, `wealth.json:35` and `:63` ("The fees go on while clients are served"), `wealth.json:11` ("the bank's share runs out as they go"), `clients.json:49` ("The fees its clients still bring"). Trust: $30.9K in July, $0 in August as it closes and in every month after, with 98 clients and "Fees in September 2029 $0" on the same page. The same for program, adviser and broker-dealer, and when the agreement runs out (111 clients, $0; "It serves the customers it has until you close it"). A player closes or waits on income that ends that month. Spec record (24, close 51: "Zero new fees") says the engine means it, so the words are wrong.
5. **A sweep promised for next month, for ever.** E7, E8: `wealth-view.ts` `brokerageOf` (`ready`), `wealth-words.ts:33`. In a program or dealer that is closing or stopped for good, "Cash sweep into deposits" stands as "From October 2029", next month "From November 2029", then "From December 2029". It has ended.
6. **Agency with a second insurer: three different ends.** E8, `agency.tsx:160`. "Its insurers appoint it until May 2029. When it ends the business takes nothing new", while the table above gives the second until October 2029 and 100% of new policies, and "Next date" and "What waits" name only the license, September 2032. Played: it sells on after May and stops in October 2029. Partnerships has it right. Show: `appointmentEnd` +20, `alternate.end` +25, `expires` +60 months. The date it really stops is on neither "Next date" nor "What waits" (frame).
7. **Policies sold and gone are not policies.** E8, `client-months.ts` `clientMonth`: `won` and `lost` are units of $2,000 of premium, `clients` are policies. At work: "Policies 217", "sold 275", "gone 2.7" in all its life. Credit insurance: 19.8 in force, 10 sold. Handed over: 216 in force, "Policies gone 272".
8. **"Yet", of a business that is over.** Agency handed over and closed: "No policy has been sold yet" above "Policies sold 250" (E8, `agency.json:30`). Servicing after its handover of $110M: "It services no loans yet. They come as mortgage banking sells loans" (E4, `lending.json:386`). Processing after 93,409 accounts left: "It serves nobody yet", "Nobody yet" (E12, `processing.json:66`). Community desk that closes: people "Nobody yet" (E12). Municipal dealer wound down: "Team's time used: No team yet" (E10). Also "Gone with clients who left −0" written "-0" (`processing-words.ts:13`).
9. **"It can buy the month after": it cannot.** E4, reason in `sim/businesses/mortgage.ts:107`. A bank that serves its own borrowers promises loans every month: I waited two months, the same sentence stood each time. What does it is to set the door to "Loans of other lenders" first and order a month later, which the page says nowhere.
10. **Turned away "for want of room".** E4, `lending.json:127`. With the door set to other lenders, or closing, or closed for good, its own borrowers stand as "Turned away for want of room, $1.22M: more than its people or its limit could take", with $6.40M of room free. In a closed business the row goes on month after month (November 2030, $951K).
11. **Two sentences that are not so.** E4. "100% of these loans are sold" beside "Kept by the bank $27.9K, the part that is not sold" (4% each month: the weakest tier stays, as Loan sales says; `lending.json:205`). In a closing mortgage or guaranteed desk whose people have left: "0. 2 are asked for", "1 are asked for".
12. **Guaranteed lending's handover shows no effect.** E4. The page says it costs $500 and writes off $5.88K of rights, and the panel beside it "Change in book net income $0.00. All six earnings lines are unchanged." The forecast always finds a loan behind (a fraction) and refuses the transfer: forecast and baseline are identical in 3 of 3 months tried, and in all 3 (and in the browser) the game carried it out. The panel has to say so, or the cost be shown.
13. **"In the bank's tax" is not in it.** E12, `community-desk-view.ts:100`. A homes fund shows +$7.42K for the month and $44.5K for the year, "credits and what tax losses save, less what the shares cost". The bank pays no tax, so nothing is saved: on the same page after tax is $19,476 worse than before tax, the whole cost of the share. So in every month played, 30 months on ($89.1K told for a year against −$234K written off). Say what is only carried forward, or tell what was used. Show: game `development`.
14. **Two counts of people.** E12: "1 person worked there" and "People: 1 person" (frame), "1 officer and 1 analyst" (panel). The line is missing in `TEAMS` (`standing.ts:78`), as the family pattern asks.

## Non-blocking
- E8: the order to bring accounts over says "trades have to settle first … order the move again next month" though "Most new customers" is 0, which also bars it. I did as told, a month's trading pause was lost, and then "no room for them now". Said before that second signing, hence not blocking; both reasons belong in the first.
- E4: "In June 2030 it would buy $1.05M" bought $1.26M: say "about". It rests on what other lenders have, which moves.
- E12, item 96: the first panel says revenue $44,133, the page "Paid by clients $15.9K". The gap is exactly the bank's own charge, $28.2K, counted as revenue of the line. One sentence there would do.
- E12: a corporation without cash shows two sums to pay in, $78,790 and $79.5K. Either does it.
- E7: "How it works" of a program tells of margin and crypto when the agreement has neither.
- Frame, to be mended with F1: a closed dealer with $3.33M still in it says "nothing is left of it", and nothing on the page brings the money home, though the closing promised "by an order of yours". A trust department that can never start again still "is to be restarted, or wound down".
- E10: of a wound-down desk, "0% of the $12.5M it may hold at most" is still told. Forecast of a company sale at 59% counts the whole fee; said in "What a forecast leaves out", not beside the +$1.75M.
- For the owner, as E4 says itself: contracts to service others' loans have no price and no bound but the people ($100M signed: +$23.8K a year for nothing asked). Against answer 9 as written.

## Not done
Insurer and title companies (not built). Not opened: retirement, custody, institutional, collective, advisory (`advisory` line), limited and small-place agency at work (the invented counties refused the latter's launch), mortgage and servicing offices, `cdc`. A signed contract with a new client bank, tax credit fund offers, provider down, and crypto or margin in use were not played. Random orders, bounds of each form, deliberate errors: reviewer 1's.
The tool I played with is kept for the second round: scratchpad/rv3 (zz-repl.ts, all-lib.js, do.sh).

# Second part: insurer, settlement company, title agency, and what was left (copy rev-e3b, tree 673a6b97, put back as it was)
Played as before. The invented data has no storms, so a storm of a given size was handed to the engine by a temporary hook in my copy (removed); the page shown is the untouched build. Verdict: **FAIL**: 8 more blocking findings.

| What | Foretold and played | Verdict |
|---|---|---|
| Insurer: launch, first payment | $3M refused by the form, $9M by the board with the reason, $5.5M taken; the setup the month after | PASS |
| Insurer: cover and a storm | $311K storm, $100K kept, $211K the reinsurer's: page, months, ratios and "before and after cover" agree; a second cover refused | PASS |
| Insurer: short of capital | $385,800 told, paid, started again in the month told | PASS but 17, 19 |
| Insurer: taken over | storms of $5M and $9M, no cover | FAIL 15, 16 |
| Insurer: closed | 39 months of claims, then no cash | FAIL 15, 16 |
| Settlement: stopped without review, mended, restarted, closed | came true | FAIL 18 |
| Settlement: closed with bills unpaid | its own form takes $49,860 to the dollar, and it is finished: the model for finding 1 | PASS |
| Title: closers to 0, capital at the exact limit of $7,572,496.62, withdrawn or beside other orders | came true; the order in the way is named | PASS but 20 |
| Title: license in another state (loan office in Maple, NV) | fee in October, granted January 2030 as told, runs to January 2032, then "No license" | PASS |
| Custody, retirement, collective, institutional | read once: parts add up to the department's $113M and 340 clients | PASS (4 holds for them) |
| `advisory`, `limitedAgency`, `mortgageOffice`, `servicingOffice`, `cdc` | read once | PASS but 21; 7, 8, 9 and 14 hold here too |
| Processing: a new client | $30.1K a month told, billed $30.1K from May 2031, inside the 8 months asked; two things signed in one order | PASS |
| Tax credit fund offer | homes fund taken: 4 payments, credits by year add up to the $2.78M told; a new markets fund told as past the limit | PASS (13 holds) |
| Investment bank closed | sale in hand seen out, $1.30M fee earned | PASS but 18 |

200% text on the insurer's page: no page overflow. The names of the order kinds stick out of their panel by a few pixels (non-blocking).

## Blocking
15. **How an insurer ended is told the wrong way round.** E11, `insurer.tsx:451`: `estate` is what it had less what it owed (`insurer.ts:44`; `insurer-stress.test.ts:110`, `toBe(has-owed)`), so a figure under zero is what the fund bears. The page takes it for a gain: after a $9M storm, "What it still had was worth $4,103,896 more than it owed", with a surplus of −$3.84M the month it was seized. The same after a quiet closing ($580). Swap the two; the unit's test holds the figure, not the sentence.
16. **A seized insurer is told to raise capital and start again.** E11 with the frame. In the month after the seizure: stage "Stopped"; "Its state has taken it over. Its capital is below what its state requires. Add capital, then restart it."; "Pay in what it lacks … What it holds will do: nothing more needs to be paid in. From June 2030 money stands in its way no longer"; "It is to be restarted, or wound down". Lower on the same page: "Its state holds it. No capital can be added." It says "5 people" beside "3 officers and 1 claims adjuster". "Add capital, then restart it" also stands on an insurer that is closing, months on end (`businesses.json:241`): it can never restart.
17. **People who never come, again.** E11, `insurer-words.ts:41`, `insurer-view.ts:176`. A stopped insurer's "underwriting teams start in April 2029"; a month later "in May 2029": the date moves on for as long as it is stopped (engine: none in May). The twin of finding 3.
18. **The money left cannot be sent home.** `BusinessPage.tsx:217` draws no order of a business that is finished, and E11's "Send money home" goes with it, just when it opens: until then it says "What is left goes home once nobody is served, nothing is owed". Settlement company closed in October 2029 with $386,000 in it: "nothing is left of it", no form, no word of the money. The engine takes the order at once and settles it. The page's own "Closing it" promises "it can then send home all it has left on a new order". By the same line it holds for the insurer, and the words for an investment bank with $28M.
19. **"Nobody has been hired for it yet" beside "3 people".** E11's three officers count in `TEAMS`, and the answer "Staffed" and "Why it took no new business" still say nobody (`businesses.json:276`, code Hiring): from the first month until the teams come, restarts included.
20. **A refused order is "Being worked out" for ever.** E11, `Saids` in `title.tsx` and `insurer.tsx`: `closingAhead` and `insurerAhead` give null where `monthAhead` answers with a refusal (`why`), which is read as still waiting. Sign capital, then untick "A check of its files": the reason stands in the guidance panel alone, not beside the control (0.4).
21. **Bills of many months told as one month's.** Frame, `words.ts:140`: "It could not pay $1,024,325 of its last month's bills", and "Its own costs $119,044" for that month on the same page (`advisory`, many months behind). Also $569,600 at the title agency and the $492,789 of finding 1.
22. **The way told is not the way.** For a settlement company stopped for want of its review the page says "Hand it to a department head … Go to Active businesses" (`businesses.json:332`). Its own tick "A check of its files" now does it, as I did: signed in June, restarted in July, open. The player is sent away from the control that mends it, and told to give up a decision that need not be given up. The insurer has the same tick.

## Non-blocking
- E11: "It takes on new policies as far as its room goes" of an insurer just set up, with a bound of $0 and nobody hired. The bound is said lower down.
- E12: a contract drafted with too few people says "There is room for it" and "it would sign 10,106 accounts". That it would never be brought over is said two panels lower, for those signed already, and for this one only after signing. In my first try it waited nine months unserved.
- E11, for Phase 12: an insurer with $75K of claims open keeps four people at $136K a month to the last claim, and so eats $5M of capital and is seized in its closing. The closing form says only that it "may take years".
- `localAgency` could not be opened: in the invented counties the engine refused its launch order. Not read at work.

## Not done
A reinsurer that fails, late income tax, a mistake in a closing, the loss of the holding company's standing, a lead insurer (partner), an appointed agency in the group. Units hold these; I did not play them.

# Recheck after round 1 (copy chk-3, tree 302d8215, put back as it was)
**FAIL**, on finding 1 alone. Each finding was played again in the state I had it in.

| Finding | Now |
|---|---|
| 1 closing company that owes | **NOT**, where clients are still served (below). GONE where nobody is: an insurance agency of the holding company paid $227,098.14 as told, once, and was closed in the month told, July 2033 |
| 2, 3 negative limits, people who never come | GONE |
| 4, 5 fees and sweeps of stopped and closing businesses | GONE: trust, program and dealer, closing; trust and program stopped |
| 6, 7 the agency's end, policies counted | GONE: two insurers played over both ends; every month's policies roll; 177 handed over, 177 gone |
| 8 "yet" | GONE: agency, servicing |
| 9 buying loans | GONE: door first, then $900K ordered and $900K bought |
| 10, 11 turned away, share sold, people of a closing desk | GONE |
| 12 guaranteed handover | GONE: said to be unforeseeable, with its cost; carried out |
| 13 tax of the funds | GONE: $0 saved, −$19,476 written off, which is the page's step from before to after tax. A bank that pays tax, played in the engine: shares −$74.3K, saved $88.5K, and the rest shown as carried forward |
| 14, 19, 21, 22 | GONE |
| 15, 16 seized insurer | GONE: two storms, every month to the hand-over (8 and 4 months); no page asks for capital, a restart or a filing; "owed $4,103,896 more than it still had" |
| 17 | GONE: no month is named while it is stopped |
| 18 money home | GONE: adviser ($634,376.29) and mortgage office ($250,000) sent it home from the page, nothing left |
| 20 refused order | GONE: the reason stands beside the control |

## Finding 1, what is left: BLOCKING
A company that closes owing while it still has clients is told a way that never ends, and that there is no other. Played: `brokerDealer` and `ria`, formed on $600,000, closed in debt.
- The page of the dealer: "Even $2,073,709.54 now, and as much as may be paid each month for two years, does not do it." I paid the sum it draws up, month after month: 24 payments, some $54,000 to $56,000 a month after the first, and still owing. Its clients cannot be handed over all that time: "It has not paid all of its bills."
- That is not so. The company may be paid all it owes, and not only what it owes beyond what it holds. The proposed sum (`pay-in.ts`, `closing()`: `lacking = owes - holds`) leaves it a month behind for ever, since a payment pays bills a month later. Paid all it owes in the second month too, as the engine accepts, the dealer and the adviser were clear in the fourth month, their clients were handed over by the page's own order, and both were over in the sixth. What was over came home. The field takes such a sum; the words beside it say that it is useless.
- To mend: draw up a second payment that also covers the bills of the months until it takes effect, count the handover, and name it as the way ("once its bills are paid, hand its clients to a successor").
- New in the same place: the month after a payment "What waits" still says "Its owner is to pay in the $227,098 it owes: it cannot finish winding down before", beside "What it holds will do: nothing more needs to be paid in". For the dealer it asks for $2,127,965 where $54,255 is lacking. Told so, a player looks to pay twice.

## New, non-blocking
- E4: "Turned away for another reason" of a month with a purchase is what was approved less what was bought ($355K beside a purchase of $900K; about $1.26M where nothing is bought). None of the bank's own borrowers was taken in either case.
- Frame: a trust service on the department's platform (estate) is told to "take the business by hand among its terms": the terms are the department's.
- Frame: a dealer whose head has set 25 new clients reads "Room for more: No. It had no room left for new business as its last month closed", and takes 19 the month after.

`standing.holds` was read on 17 businesses of 9 games, and played with a most of 0, a department head and a run on the bank: each cause named, with where it is mended. Not played again: the reasons of the other lines (reviewer 2's), processing and the municipal dealer in the debt of finding 1 (the builder's browser test plays both).

# Last word after round 2 (copy fin-3, tree 59b11454, put back as it was)
**PASS.** Finding 1 is GONE. I did each month what the page said and nothing else: the sum it draws up, or nothing, and the handover when it said so.

| Closing in debt | Told in the first month | Came |
|---|---|---|
| `brokerDealer`, owes $2,073,710, in the browser | 2 payments (the second about $362,400), handed over in August 2033, over in October | $359,500, August, October: 2 payments |
| `ria`, owes $948,195, in the browser | 2 payments (about $382,700), August, October | $379,800, August, October: 2 payments; $10,926.94 left to send home |
| `ria` just run dry, owes $362: "Pay in nothing this month", in the browser | nothing until July 2031, 4 payments, handed over in October, over in February 2032 | 4 payments, October, February 2032 |
| Both, at three depths each from solvent to 4 payments, in the engine | payments and months | 6 of 6 the same |
| Credit insurance with nobody left | 1 payment, over in July 2033 | the same |
| Credit insurance with 21 policies | no month, and why; paid as it comes | 7 payments in all; once its last policy had ended it told July 2030, and was over then |

The month after a payment, "Funded", "What waits" and the form say one thing: "Not yet … holds enough to pay it", nothing asked. Where more is asked, it is what is lacking.
My three notes are mended: $1.26M turned away beside a purchase of $900K; estate settlement is sent to the terms of the Trust department; a desk that filled its month reads "Not yet … It took all it had room for".
Of what the round added I read "Room for more" on eight businesses, and the first capital, offers and limits of a dealer company on $2M: it told me it can sign for none, and none could be signed in 8 months.

**New, NON-BLOCKING (E10 and the frame, for F1):** that dealer company is told "Closing it ends what it costs" as the only way on (`businesses.json:325`). The engine takes more capital for a company at work: with $6M one issue may take $1.87M, over the smallest of $1.5M, and the hold is gone. No page offers that order yet and the sentence does not say so. It is true as it stands, but it sends a player to close what a payment would mend. When Structure takes the order, name it here.
