# Unit A. Securities and trades: 1.1, 3.9, 2.1, 2.2

Files: `packages/sim/src/bank/securities-book.ts`, `packages/sim/src/game/month/treasury.ts`, `apps/web/src/screens/TradeTicket.tsx`, words for the player where needed. Hand in as `handoff/unit-a.md`. Do them in this order.

**1.1 A full transfer leaves a residue.** `transferToHeldToMaturity` moves `made * part / par` and subtracts it from the original. With `part === par` move the original itself and set the source to exactly zero. Keep the strict check of `securitiesProblems` as it is. Look at every other place that splits `made` (a sale, a taint, a month's repayment) and say what you found; 72 small cases of runoff and part sales were clean at the base.
Tests: the review's bank on the shipped data (`kit/review-probes/mbs-repro.mts`: buy $18.03M, transfer all, save, load, forecast, play on); a part and then the rest; a sweep over many amounts and ages, since only about one in eleven fails.

**3.9 Offsetting frozen amounts.** `beginSecuritiesMonth` skips amortization when the net total is zero. Amortize whatever is frozen, what matures this month included. Test: `kit/review-probes/offset-repro.ts`, and a property test in which the ladder adds to the control total and to equity at every close, with the zero-net edge given a test of its own.

**2.1 Selling held to maturity sells a separate position.** Today the engine taints first, then sells the share of the merged holding. Sell the lots the order names out of held to maturity first, limited by what pledges leave, then taint what is left, in every class. Nothing filled: nothing tainted. Traps: which gain account the sale uses; what was frozen on the lots sold; what is pledged is reckoned for the lots together; a second order in the same month finds the holdings already reclassified; an order placed as held to maturity after an earlier one tainted the book.
Tests: `kit/review-probes/mechanics.ts`, first scenario: $9M par stays; part fills; pledged lots; no fill; two orders.

**2.2 Repeated sales overstate the cash to buy with.**
- *Ticket.* Price the queue in the order it runs: each sale takes from what the ones before left. Recompute when an order is removed, and say so when a purchase no longer has its cash. Put the reckoning in one pure function with tests of its own, and let the engine do it if that keeps screen and month on one rule.
- *Month.* A purchase is cut to the cash there and never leads to borrowing by itself (decision 9.R.6). By default "the cash there" is the balance at that step above the bank's operating minimum, since the funding step borrows to restore that minimum. Advances and certificates the player orders come in earlier in the month, so buying with borrowed money stays possible that way: test it. What was cut is told in the month's change list, with words on the screen. A ladder is cut evenly.
- The investment rule's own purchases must come out the same to the cent.
- If many inherited tests depend on a purchase that borrows, stop and send the coordinator the list before changing them.
Tests: `mechanics.ts`, second scenario: four sales of one lot raise cash once, and nothing is borrowed for the $48M; a sale deleted under a purchase; forecast and month agree.
