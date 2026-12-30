# Stage 1, authority half: 1.2, 1.3, the authority part of 3.5, the saves, the two units together

Reviewed at `3df32bf1` against `3bb2e063`, Node 24. **Verdict: FAIL** (two "should mend", none blocks).
Scripts and outputs: `/tmp/claude-0/s/764432006832/scratchpad/reviews/auth/` (`a*.mts`, `mut.py`, `*.txt`; the same scripts on the base in `b/`).

## Findings, new with this change

### 1. Should mend. 3.5 lets a securitization company be formed, and funded again and again, on an agreement that has run out
`packages/sim/src/businesses/settle.ts:124`, in `permitted`. Reproduced (`a8.mts`, `a12.mts`), and on the base (`b/a8.mts`).

The arranger's line now asks nothing of any order but `commit`, so the expiry check is gone for a company not set up yet. While it is not set up it has no desk, so no other rule stops it: its status stays "effective" after its agreement has ended.

Steps: `companyBench`, `securitizationOffice`, `arranger.expires` 30, approved in month 24, no money paid in. Then order `capitalize` $1,000,000:

| Month | Base | Now |
|---|---|---|
| 24 to 28 | accepted | accepted |
| 29, 30, 31, 32 | refused: "An agreement or a license it rests on is not in hand, or runs out within a month." | **accepted and paid** |

With an agreement that ended in month 26: $1,000,000 paid in month 27, another $1,000,000 in month 28 and an advance of $100,000 in month 29 were all taken and settled. `commit` is then refused for good, and the agreement cannot be renewed ("It is not set up yet. Its terms can be changed once it is."). The money comes home only by closing the business (`distribute` before that: "Trapped cash or deficit").

The finding was about a company at work, and both the brief ("Keep expiry, authority, capital and cash") and the plan ("Expiry, authority, capital and cash are still checked") keep this check. The insurer's and title company's lines in the same function draw the distinction: an ending license is no reason to form a company, but one that exists may be given money. The builder followed the swap line, which has the same hole on the base (see older faults). `capital-at-work.test.ts` checks only that `commit` is refused late, never the first payment.

### 2. Should mend (tests only). Four of the rules that keep the two sums apart can be broken without a test failing
Each line was broken alone and `support-consents.test.ts` run: 9 of 9 still pass. The code itself is right in all four (`a9.mts`).

| Broken | Where | What would go wrong unseen |
|---|---|---|
| The settlement no longer keeps the answer's cash (`answer` = 0) | `corporate/instruments.ts:106` | A contribution within the month's bills of the limit is paid, and the answer lapses |
| The settlement keeps the answer's cash even after it is paid (`supportOrder` test removed) | same line | A contribution due in the answer's own month is refused though there is money for both |
| `promised` counts a pending answer only, not an approved one | `governance/consent.ts:59` | In the month before an approved answer is paid, a contribution is signed over its cash |
| `promised` counts contributions already settled or refused | `governance/consent.ts:60` | After one contribution, every later answer is held to too little, for ever |

Cases that would hold them: answer $400,000 and own contribution of (free − $400,000 − $2,000) signed in one month (answer paid, contribution refused); answer in month 16 and $200,000 in month 17, both paid in month 18; a contribution to the cent and a cent over in month 18, before the answer is paid; an answer for all that is free after a contribution was paid.

### 3. Small. The lock's own refusal of a renewal beside another order is not tested
`lifecycle.ts:312`. With the line removed, "takes no other order beside its renewal" still passes on `agentCards`, `ria`, `trust` and `privateBanking`: the test expects only that the month throws, and something else throws. Expect the message.

### 4. Small. What the player reads when a contribution is refused
- `corporate-records.json:262`, for "Support cash committed or unavailable": "...is called on for support already...". An open request no longer refuses a contribution, so this part is out of date. It should say that an answer to the request has first call on the cash. (Read.)
- A contribution short of cash is often refused as "Authority lapsed", shown as "The board's approval had run out or changed." That is untrue: the board's consent stands and the cash is short. With an answer of $400,000 and a contribution of $620,713.86 (free: $1,022,713.86), this is what the player is told. The cause is older (`currentConsent` is asked before `execute`), but an answer beside it is a new way there: 25 of the 31 contributions refused in random play said this. (Reproduced.)
- With a contribution signed, "Answer support request" shows a lower maximum, down to $0, while "Support capacity" on the same page shows the full sum. Nothing says that the contribution holds the rest. (Read: `applications.ts:495`, `Workspace.tsx`.)

### 5. Small. An answer that lapses takes the contribution with it
Answer $1,018,513.86 of $1,022,713.86, then $10 of its own the month after. In the third month the answer lapses for want of cash, and the $10 is refused too, held back for an answer that was not paid. Nothing is lost and both are told, but only one had to fail. (Reproduced; only within a month or two of bills of the limit.)

## Older faults (on the base too)

1. **`swapOffice` has the hole of finding 1**: capital was accepted on the base in months 29 to 32 with an agreement ending in month 30. By reading, the municipal company (`underwriter`) has the same line. Mending finding 1 by the swap line's pattern keeps it.
2. **The most a ticket offers is always refused later.** An answer or a contribution for all the free cash is signed, then denied or lapses, because the holding company's own bills (about $4,160 a month) come off first. With $1,022,713.86 free, any sum within about $8,300 of it fails; $8,400 under it is paid. The same window holds for the two together: a sum exactly equal to the free cash is signed, and the contribution is then certain to be refused. So "refused when it is signed, not later" is met only outside that window. The builder reports it. It is told to the player, wrongly worded (finding 4).
3. **A save altered by hand opens and then stops the game.** With a request pending or approved, withdraw or delete the answer's consent, change its month or terms, or mark it effective: the load accepts it, and the month it is due throws "Missing source-of-strength mandate". `governanceProblem` checks the consents of charters, holding company cases and new states, not of an answer already with the Federal Reserve. No order of the player's reaches this any more (156 random games of 7 months).
4. A contribution whose consent is marked withdrawn by hand also opens; it is then refused at settlement. Harmless.
5. On lines whose agreement is an order of the desk's own (swaps, securitization, and the like), a renewal signed first and a closing or hand-over after it are both taken, and the renewal is dropped; the other way round is refused. Restart after renewal is taken there and works. Saves, forecasts and both copies agree in every case.
6. `entryConsent` with its check for a withdrawn consent removed fails no test in `governance` or `organization`.
7. The securitization desk inside the bank: its guard against a second setup works, but no test in `securitization`, `capital-at-work` or `desk-orders` fails without it.
8. The builder's list of nine lines whose company is refused capital a month before its agreement ends was not re-run.

## Is the changed behaviour right?

Yes, by the documents. A contribution may now settle while a request is open. `10` §7.2 sets the request's own course and bars nothing else; `18` §8.8.1 gives a voluntary contribution its own support authority; `06` §4.7 keeps "independent funding and support instructions"; 9.R.7 lets both stand if the parent can pay for both. On the base such a contribution was signed and then always refused, so the change also mends that. Paying an approved answer first is a sound default. `06` or `10` should record it, as the builder says.

## Checked and found sound

- **1.2, pairs.** Every action beside a renewal, both ways round and in one patch where a patch can hold both, on `swapOffice`, `securitizationOffice`, `merchantSub`, `merchantCompany`, `ria`, `brokerDealer`, `advisory`, `muniDealerCompany`, `cdc` and `cdcCompany`. States: at work, last month, stopped at its end, and stopped with about 4, 2 and 1 months left. Actions: closing, restart, renewing an approval, cancel, hand-over, a price asked, capital, advance, dividend. Each accepted pair was saved, loaded, sent to the forecaster, and played two months on two copies alike. No failure. One patch cannot carry a renewal and a restart: both are the one `business` order.
- **1.2, others.** The agent card program renewed beside its take-over by the bank's own cards, both ways and in one patch. Random play of 26 months with renewals, restarts, closings and withdrawals on cards, networking and private banking. No sound save refused, no month threw.
- **1.3, sequences.** 119 random games of 7 months, begun at seven points of the invented bank's life (answers at 1 cent, at, one under and one over the limit; changed, taken back, zero; contributions; charter, plan, waiver and financial holding filings; notes, stock, dividends). Each order was followed by a save, a load and a packet; each month was played on three copies, one without checks, with equal hashes. By my own arithmetic each month: what left the parent equals what entered the bank, equals the settled orders plus the settled answer, and each sum had one live consent that became effective then and only once. With the joint games below, 88 answers and 127 contributions were paid, none twice, none without consent.
- **The two units together.** 37 further games of the same kind with purchases, sales and transfers of securities in the same months. No failure. No code conflicts between the halves.
- **Callers.** All callers of `consentFor`, `authorizedFiling` and `currentConsent` were read: formation, financial holding, charter, new states, budget and support each ask for the right terms. Default and insolvency: a bank with no capital is closed at the close, so an answer never settles on one.
- **3.5 otherwise.** A second setup, too large a sum, distributions with no earnings, and an advance over its collateral are refused. Capital and advances beside an issue of securities settle both ways round. A cure works. Four random games of 30 months sound.
- **Mutations that a named test catches**: consent by kind alone; all support consents withdrawn with a filing; none withdrawn; kept ones withdrawn; contribution blind to the answer; approved answer held to the contribution; signed answer not counted; load taking both orders; restart, renewal and closing beside each other; the arranger's expiry at setup; the arranger's mend undone. Two guards for the answer's limit (the board's and the screen's) back each other up, so breaking the board's or the screen's alone fails nothing.
- **Inherited tests changed for this half** (`line-catalog`, `addon-trees`, `business-catalog`, `risk-lines`, `figures-risk`) held base prices as right; each change is justified by 3.6.
- **Versions.** No saved field added; I saw no accepted save laid out otherwise.

## Not checked

Shipped data; the browser and the screens on screen (words were read in the source); the whole suite, calibrations and speed; a second contribution in one month (one order for each company at a time, by reading); the parent in default on its debt (read only); the securities trades and the money of 3.5 and 3.6 (the other reviewer).
