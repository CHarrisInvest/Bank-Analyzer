# Findings of the full review of part E, by who mends them (coordinator's list; numbers are the reviewers')
Rules for every mend: the tree is the joined one (its id in your message); one commit or one hand-in for the round; each blocking finding gets a test that fails without the mend; no result of a game moves; every sentence true in every state (forming, at work, stopped, closing, over, taken over, approved and not completed); look at each page you change.

## Here (frame, E11, E13)
| No. | What | Where |
|---|---|---|
| R3-1 | Winding down with bills unpaid: say it, offer the payment the engine takes, and see it finish (E11's settlement form is the model) | `BusinessPage.tsx`, `pay-in.ts` |
| R3-6, frame part | An agency's "Next date" and "What waits" name the month it really stops | `standing.ts` / `words.ts` |
| R3-15 | How a seized or closed insurer ended is told the wrong way round | `insurer.tsx:451` |
| R3-16 | A seized insurer told to add capital and start again; the same of a closing one | frame and E11 |
| R3-17 | A stopped insurer's teams that "start" every next month | `insurer-words.ts:41` |
| R3-18 | Money left in a closed company: "nothing is left of it", and no order to send it home, though the engine takes it | `BusinessPage.tsx:217`, `company-orders.tsx` |
| R3-19 | "Nobody has been hired" beside three officers | `businesses.json:276` |
| R3-20 | A refused draft reads "Being worked out" for ever | `title.tsx`, `insurer.tsx` |
| R3-21 | Many months' arrears told as "last month's bills" | `words.ts:140` |
| R3-22 | The way told to mend a missing review leads away from the control that does it | `businesses.json:332` |
| R2-B6 | A desk barred by the holding company's overdue bill: "nothing bars it", "its plan, its people or its cash" (frame part: the five answers and their cause) | `words.ts:176`, `standing.ts` |
| R2-B7 | "Its own checks stopped it" of a desk told to close: treasury, merchants, funds, warehouse; one true sentence for all that wind down | `words.ts:164`, `businesses.json:317` |
| R2-B8 | "Paid for three months more" on the closing panel is one month for securitization, leasing and swaps | `business-orders.json:18,19` |
| R1-4 | "in ten years" is `insurer.study.horizon` | `insurer.json` `outlook.noMonths` |
| R1-5 C | Insurer and title: results against the accounts, net claims ratio, the sign of what is sent | sim and web tests |

## Lane A (E10, E1, E2, E3, E5, E6, E9)
| No. | What | Where |
|---|---|---|
| R3-2 | Negative limits of a dealer whose equity is used up | `capital-markets-view.ts` |
| R3-3 | A stopped desk's first people who "start" and never do | `capital-markets-words.ts:172` |
| R3-8, E10 part | "No team yet" of a desk that is over | same |
| R2-B1 | Own cards end the agent program's new customers for good: said nowhere, and "Room for more" gives a false cause | launch of own cards, `cards.tsx`, `clearing.ts:148` (read only) |
| R2-B2 | "Raise its agreement to the next step" winds the old merchant business down at once, for good, before the new one is approved | `cards.json:44` |
| R2-B3 | Prepaid cards beside a sponsor bank: may be proposed, approved and paid for its filing, then never set up, for a false reason. The form has to bar it with the true sentence (what the engine takes does not change); the reason in the engine corrected | `settle.ts:118,219`, the launch |
| R2-B4 | Handing leases over "costs more after": costs fall | `pools.json:68` |
| R2-B5 | Handing over the service of lines (funds, asset-based, warehouse) and of issues another collects changes nothing: say so, or do not offer it | `files.json:49,61`, `pools.json:43` |
| R2-B6 | The families' part: "New lines: stopped. Something the desk needs was missing", with the true cause; leasing names the bank's capital | `files.tsx:158`, leasing |
| R2-B9 | Leasing counts its people two ways | `standing.ts:83` `TEAMS` (add leases) |
| R2-B10 | Securitization's terms form opens as changed and can be signed for nothing; look at every other `MonthOrder` form for the same: untouched means nothing to sign | `pools.tsx:258` |
| R2-B11 | After a swap dealer fails the desk can sign no swap again; the page says it is cleared and has room, and names the failed dealer until its end | swaps view and words |
| R2-B12 | A bank not well capitalized: "It can take on more business" over "it leads no new loans" (family part; the frame's answer here) | syndications |
| R2-B13 | Nothing bought: "other banks paid more for the rest", and the alert says another reason | `LoanTrades.tsx`, alert |
| R2-B14 | The holding company's leasing company told as if it were the bank | leasing words |
| R1-1 | The two merchant companies' result leaves out $600 a month they pay themselves (`service.sharedCents`) | `service-view.ts:27` |
| R1-3 | A swap's fee may be set to 0.6% against the usual 0.35%, and nobody refuses: the form takes no more than the usual (answer 9); its test and the topic with it | `swaps-words.ts:13,19,36` |
| R1-13 | The fee for leading a loan may be 1% against the house's 0.5%, and nobody refuses: no more than the usual, as the swap fee | syndications words and form |
| R1-14 | Ten errors of syndications and the loan market that no test holds, the change list's weakest credit among them | sim and web tests |
| R1-5 A | One test a family that sets the page's result row against the line's own accounts, over months of work and of closing; and a test for each figure of R1-5's list that is yours (treasury, cards, sponsor, correspondent, files, leases, pools, swaps, capital markets) | sim and web tests |

## Lane B (E7, E8, E4, E12)
| No. | What | Where |
|---|---|---|
| R3-4 | Fees of a stopped or closing trust, adviser, program or dealer end that month; the page says they go on | `trust.json`, `wealth.json`, `clients.json` |
| R3-5 | A cash sweep promised for next month for ever | `wealth-view.ts` |
| R3-6 | Two insurers, three ends | `agency.tsx:160` |
| R3-7 | "Policies sold" and "gone" are $2,000 units | `client-months.ts` |
| R3-8 | "Yet" of agencies, servicing, processing and community desks that are over; "-0" | several |
| R3-9 | "It can buy the month after": it cannot | `mortgage.ts:107` |
| R3-10 | "For want of room" where the door is set to others, or the desk is over | `lending.json:127` |
| R3-11 | "100% are sold" beside 4% kept; "0. 2 are asked for" | `lending.json:205` |
| R3-12 | The guaranteed handover shows $0 | E4 |
| R3-13 | "In the bank's tax" that the bank does not have | `community-desk-view.ts:100` |
| R3-14 | People counted 1 and 2 | `standing.ts` `TEAMS` |
| R1-2 | Guaranteed lending never tells the government's yearly fee it pays (`record.annualFee`): in the result, how it works | `lending-view.ts:192`, `lending-words.ts` |
| R1-4 | "half of the limit at most, a tenth of it for one" is `community.house.share` and `.each` | `community.json` `modes.delegated` |
| R1-5 B | As for lane A: results against the accounts, and the list's figures that are yours (lending, client-months, wealth, agency, community, processing, servicing's people at the head office) | sim and web tests |

## Non-blocking, to be taken along where cheap
Lane B: accounts over with "Most new customers" 0 (both reasons at once); "about" before what a purchase would come to; processing's first panel counts the bank's own charge as revenue (one sentence); two sums to pay in at a corporation; "How it works" of services the agreement has not; a contract drafted with too few people. Here: an insurer just set up "takes on new policies". Lane A: reviewer 2's notes 1, 2, 4, 5, 6, 8 (customers whose swap was turned down by name; words of a business at work on one that closes; what a released draw gives back; "asked for" in two senses; safe boxes' proposal can be signed untouched; two regions of one name) and 3 (a closed securitization desk's $12,000 a month told in its closing); "0% of the $12.5M it may hold" of a desk that is over.
For the owner or Phase 12: contracts to service others' loans; four people kept to the last insurance claim.
From reviewer 1: middle-market customers and hiring (a word in the topic, lane A); "over the overnight rate" speaks of repurchase agreements alone (lane A); holding one borrower's draws named on the page (lane A); mortgage interest until the sale, a word (lane B); leasing's advertising left out, a word (lane A). For Phase 12: contracts to service others' loans ($109,060 in 24 months), own cards with no reward ($91,738 in 30 months).
R1-15 (lane A): in the last month of a run on deposits `standstill` still says the desk leads nothing. Reviewer 2, second part, notes 1 to 7 (lane A): say how seldom an order to buy is filled; the leading form closed while winding down; one sum after a dealer's failure; 80% where the head decides; the grade on file; "More columns across"; what looking after the last loans costs, in the closing.
