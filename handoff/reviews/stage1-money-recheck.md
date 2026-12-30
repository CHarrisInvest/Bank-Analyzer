# Stage 1, the money half: recheck of the corrections

`70d8d956` against `3df32bf1`. Scripts and outputs: `reviews/money/`. 1.2, 1.3 and 3.5 are the other reviewer's.

**Verdict: PASS.** All my findings are mended, and I found no fault in the mends. Two small gaps in tests are left.

## 1. My findings

**1. The license fee: mended.** Quote, board, payment and lists are one sum.
- The agency of my first review: the panel now quotes $4,809.46 in month 27, the board is asked for $4,809.46, and the applications list and the business's view say $4,809.46 (`zz-lic.mts`).
- `filing-costs.test.ts`, "asks one sum for a new license", does the same for an agency, an insurer and a title company, with a save and a forecast packet while the filing waits, and a save each month until the answer. Putting back the old sum in either quote, or at the board, fails it. So does reckoning the board's sum at another month's prices.
- Fixed sums in words: the three that were wrong name no sum now. **I was wrong about the fourth**, `insurer.json:871`. It is about a title company's license in another state, which the game charges at the flat sum in the config.

**2. The two sentences: mended.**
- "Nothing is moved: an order before it gives up held to maturity." now stands where that is the reason, on the row and on the ticket.
- The row now says "There is cash today for $X of it. The $Y ordered in Funding is not counted here: what is raised of it comes in first." I found no case in which it is false (`zz-ref.mts`):

| Ordered beside a purchase about $2.0M beyond the cash | Told on the ticket | The month |
|---|---|---|
| Advance of $3.0M, taken whole | $3.0M not counted | Raised $3.0M; all bought |
| Advance of $60.0M, cut by the lender | $60.0M not counted | Raised $3.36M; all bought |
| Certificates of $40.0M, held by the business plan | $40.0M not counted | Raised $3.19M; all bought |
| Advance by a bank that is no member | The order is refused as it is signed | Nothing ordered |

"What is raised of it" is what keeps it true when the money is cut. Both kinds of money come in before the securities step. The sentence names what was ordered, not what will come, and says so.

**3. The six lines: each is held.** I broke each again; each now fails a named test in `securities-orders.test.ts`. The pledge limit is still caught as well.

## 2. What the mends may have broken

I read every changed line of the license, the ticket and the securities orders. Nothing found.
- The board's sum is reckoned at the month the filing was made, so consent still holds when the answer comes and when a save is opened.
- Games without orders: the same hash and ledger as the base at all 50 points.
- Filing costs posted: the same as the base at all 184 points in month 20.
- Random play against my own arithmetic: 60 more bank-months, no difference.

## 3. The regression gate, the securities half

- **It catches 1.1.** With the mend taken out, `order-gate-alone` fails 2 of 99 tests, at the points and with the message the handoff gives.
- It judges what it says: that a game with these orders saves, opens, forecasts, and plays on alike with checks on and off. It does not judge whether an order did the right thing, and the handoff does not claim it.
- I feared that giving up held to maturity made the transfers idle in the batches where everything is signed together. It does not: something moved in 27 of 44 (`gate-batches.txt`).

## Small, left

1. **No test holds the advance in the ticket's sum.** With `settings.advanceOrders` taken out of `ordered` (`securities-orders.ts:149`), `trade-ticket` and `securities-orders` both pass. Only certificates are tested. The code is right; my first finding was about an advance.
2. **In the gate, no purchase that is filled is followed in the same month by a transfer that moves something.** In the forward batches either the cash is gone before the purchase, or the sale out of held to maturity comes first and nothing moves. The transfer's own search for 1.1 rests on one size of pool at six ages, of which two show the fault. The 300 sizes in `securities-orders.test.ts` are the stronger guard.

## Not checked

The browser, the whole suite, the gate's long part, and `order-gate.test.ts` itself (read; I ran only `order-gate-alone`, with 1.1 taken out).
