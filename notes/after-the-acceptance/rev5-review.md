# Review: the part of the fee put off (9.36.55), copy side/rev5, base 1bb31c15

Verdict: PASS. No blocking finding. Tree checksum first and last: 4ea602e0…a392df, the same.
What must be true was written first (expect.md), before the builder's hand-off.

## Checked and found right
- Amount. Own live test (tests/zz-rev5.test.ts, 3 games of 30 months, partner at 60% and own desk): 72 loans led, 64 closes with something put off, 8 of them with two loans, capped and uncapped. Each equal to a hand reckoning from the titles in whole numbers, partner's share by running totals. Example: 647,514 x 204,330,667 / 326,929,067 = 404,696. Capped: 635,782 left - 254,313 partner = 381,469.
- Ledger, each month: Dr 7187 / Cr 1480 by that sum, no cash; 7187 = fee - passed - partner - put off; cash of the fee = fee - partner - passed; each product's fees waiting = opening + closing fees + put off - earned - gone with sales.
- Order: posted after the month's accrual, so the first share is earned a month later. Sales of the month are before it too, so none takes what was just put off. Earning, payoff, sale, write-off by the code of closing fees (builder's tests, run again; foreclosure read in goneFrom, `workouts.done.taken`; not played).
- Tax and capital read the books (pretax; loans less 1480): as a closing fee.
- Desk's row less it, product's interest has it, totals = income statement in every such month.
- Forecast and preview leave the game's hash alone. Save opens the same. Forged: sign, half a cent, list emptied, revenue + 1: refused.
- All eight of the desk's products are in the ordinary pool of fees (none is SBA, asset-based, fund finance or warehouse, whose fees are validated by position).
- No desk: nothing reached; `partnerShare` is the old expression. Only the save and rule numbers differ. (By reading; the pins run on GitHub.)
- Wind-down: the desk entered runoff, played 8 months, saved and opened. That game had nothing put off, so no more than that is shown; the code does not read the desk to earn fees.
- Types of four packages and lint of eight files clean. Focused tests pass (51; and 97 in five files). None loosened.

## Findings
1. NOT BLOCKING, mend in this commit. OWNER_DECISIONS.md:2024 (9.26.4) still says "What is left is still recognized at once". False now, and it does not point to 9.36.55, which says it amends it. Mend: add "Amended by 9.36.55: where some was paid on, a like part is put off."
2. NOT BLOCKING, mend in this commit. OWNER_DECISIONS.md:2686 still holds DESIGN-PLACE. Suggested: `putOff` in `syndication-book.ts`, `syndications.putOff` in `syndications.ts`. The design log's entry (CLAUDE.md 8.5) is not in the diff.
3. NOT BLOCKING. STATUS.md:943 (item 163), first sentence says more than was measured: "loses money at every size of bank, and a larger bank does not help". One game after item 155's mend shows it, at the least hold and up to $2.0B; no game at $3B or $10B. By the item's own reckoning, for the same share of assets lent, what is placed rises to a peak near $2B (0.47 of assets lent in $B at $1B, 0.53 at $2B, 0.49 at $3B, 0.18 at $10B). So size helps up to about $2B. That game placed $3.3M a year where the study asks $32M to $48M, so a loss at any size is likely at its mix of loans, and not shown for a bank that lends mostly on business and property. Mend: "lost money in the one game played since item 155, at the least hold, and a bank beyond $2B to $3B places less, not more."
   The rest is right. Recomputed: 1 in 3.1, 12.6, 214; 1 in 35, 798, 127,000; $10B places 0.36 of $3B's dollars ("a third"); costs $300,000; $2.84M, 19 loans; $3,805,428.65 and -$637,000.00 in the log. The study's $3.8M is at the usual hold with 12 loans given.
4. NOT BLOCKING. Two changed figures are held by no focused test. (a) syndications-view.ts:160 with `putOff: 0`: the page would hide the line and overstate the desk's result, and five files (97 tests) pass. (b) syndications.ts:608 without `- deferred` in the log's fee: the same. Mend: in led-fee-put-off.test.ts assert the view's last month `putOff` = waits, and the "for a fee of" text.
5. NOT BLOCKING, older. `goneFrom` (bank/loan-book.ts:968) leaves out a borrower who leaves when asked for collateral (material.ts:831, `done.left`).
   Real. Shown with no desk (tests/zz-gone.test.ts): $3.58M leaves a pool of $16.1M with $78,304 waiting, 22% of it. About $17,000 should be earned that month; the month earned $2,572 where it would have earned $2,467 had the borrower stayed.
   Size: at most the unearned fee on that loan (0.5% to 1% of it), late by up to the pool's remaining life. No cent is lost, 1480 ties, a pool with nothing left earns all. It is not only by hand: the house's policy asks for collateral too (`secureFrom` in player/policies.json), 12% leave.
   `done.sold` (a loan sold by `sell` or `participate` outside the market, material.ts:878, 889) is left out in the same way, by reading.
   Safe to leave for Phase 12: a mend moves games with no desk and their pins. But it is in no document of the diff: add an open item.

## Not run
Full suite, browser tests, chain, seeds, supplied data; foreclosure and bank failure with a fee put off.
