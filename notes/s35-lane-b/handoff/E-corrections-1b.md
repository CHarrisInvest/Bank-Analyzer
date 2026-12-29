# Part E, correction round 1: lane B (E7, E8, E4, E12)
Measured from "Round 1, base" (tree 44f705ae). No month, saved field, `SAVE_VERSION`, pin or saved sentence changed; one refusal's words did (R3-9). "Held by" names the test that fails without the mend; each was tried with the error put back in.

New tests: `apps/web/test/desk-accounts.test.ts` (A), `apps/web/test/desk-states.test.tsx` (S). Beside them `lending.test.tsx` (L), `lending.spec.ts` (B, in the browser).

| No. | What changed | Held by |
|---|---|---|
| R3-4 | Trust, program, advisers, dealer: the closing says the fees end with that month while people and systems are still paid, and that what was billed before comes in the month after. While stopped or closing the page says "its clients are billed nothing" in the place of the price. The handover no longer names "the fees its clients still bring" | S, on five kinds of business, stopped and closing |
| R3-5 | A service of a stopped business reads "Stopped with the business", of a closing one "Ended with the business"; no month is promised, nor for funds and models | S |
| R3-6 | The page names the month the last insurer's appointment ends ("Its last insurer appoints it until"). Played with the second running longer and shorter: it sells to that month and stops | S. "Next date" and "What waits" are the frame's |
| R3-7 | Policies sold and gone are policies: what is in force is always what was, with those sold, less those gone | S |
| R3-8 | "Yet" is said only of a business that never had a client, policy, loan or account; else that none is left. A department that closes: "Nobody heads it any more". No "-0" | S |
| R3-9 | "Set its loans to come from other lenders first: it can buy the month after." Said as before where that door is set already | S plays both: waiting changes nothing, the way told works |
| R3-10 | Two lines: turned away for want of room, and for another reason (it bought from others, was stopped or closing, or the bank did not lend) | S |
| R3-11 | "Buyers do not take the weakest of these loans, which the bank keeps. Of the others 100% are sold". People of a closing desk "leave" or "have left"; "1 is asked for" | S |
| R3-12 | The projection gives way to why it cannot show the handover, and what the handover costs and ends | L, B |
| R3-13 | "Taken off the bank's tax" is what the bank's own return saved, by month; "Cost of the shares written off" stands apart; and under them what is carried forward and what of it is counted on | A, with a bank that pays tax and one that does not, against the line's accounts |
| R3-14 | `TEAMS` has the community desk: officers and analysts, as the panel | S |
| R1-2 | The government's yearly fee is a line of its own, in the result, and in how it works | A |
| R1-4 | `{percent:community.house.share}` and `.each` | S |
| R1-5 B | Sixteen businesses: what the page has left before tax is what the books have of the line, every month, at work and for eight months of closing with the handover in it, to the cent; its row says the same for the month and for twelve. Every table's lines add up with their signs. Then the figures this does not reach: issuer's net worth, loans it can carry on the way up, track record's window, cost of a handover, room for insurance, cancelled premium, limit with the corporation's part, the bank's charge, servicing's people at the head office | A |

## Taken along (non-blocking)
- Accounts brought over: where trades have to settle and there is also no room, or "Most new customers" is 0, both are said before the first signing (S).
- "It would buy about". Mortgage interest is told as the loans are sold, and Performance has it as it is earned: said.
- Processing: the revenue at the head of the page counts the bank's charge: said beside the charge. A contract drafted with too few people says so before it is signed (S). "There is room for it on the platform".
- A corporation without cash names one sum to pay in, the frame's; its own note tells only by how much its cash falls short.
- "How it works" of a program or dealer leaves out services its agreement has not (S).
- Found on the way: once mortgage banking has closed the bank makes no more loans of that kind, for good. The page now says so under "Closing it". Whether the game should do that is for the owner or Phase 12.
- Contracts to service others' loans stay as they are, as you asked.

## For you to know
- `MonthOrder.tsx` (shared, not on your list) has one new optional property, `untold`: what stands in the place of a projection that cannot show an order. Nobody else's page passes it.
- `standing.ts`: my line in `TEAMS` and its import alone. `tax-credits.ts`: one new read, `waitingCredits`.
- `family-lending.test.ts` held the result without the yearly fee, which is finding R1-2: that one line now takes the fee off. In my browser tests one sentence reads "about", and one step waits for a drop-down to close before the next key.
- R3-6: "Next date" and "What waits" still name only the license until your mend; `AgencyView.expires` is the month to use.

## Checked
Tests of all four units and their neighbours, and the two new files; types and lint; 34 browser tests (lending, trust and wealth, dealer and agencies, community and processing, active businesses): one failed once from that drop-down, passed 6 of 6 repeats, and passed again after the wait was added. 2,596 random orders over 446 months beside the base: same answers, codes and hashes. Pages looked at: trust, program and dealer closing; mortgage with its door set to others and closed; servicing handed over; guaranteed lending with the handover drafted; community with a fund and closing; processing at work and over; agency stopped. The second insurer was played, not looked at in the browser. No whole suite and no `pnpm verify`, as agreed.
