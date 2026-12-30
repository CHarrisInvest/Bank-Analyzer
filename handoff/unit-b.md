# Unit B: orders and authority (1.2, 1.3, 3.5, 3.6)

Branch `claude/review-9-unit-b`, over `3bb2e06`, a commit for each finding and one more for a test of 3.6. **No pinned game moved, no config figure moved, no saved field was added.** `SAVE_VERSION` need not be raised; the raise of `RULE_VERSION` that the plan speaks of is needed (see "Versions").

## What was built

| | Mend | Tests that fail without it |
|---|---|---|
| 1.2 | `renewedBeside` in `agreement.ts`: a business renewed this month has no other order of its own beside it. Asked by the submission (so by the screens, which try each order on a copy), both ways round, by the lock (it throws) and by the load | `agreement-renewals.test.ts`, "takes no other order beside its renewal": all ten lines with such an agreement, at work, and stopped with time left. Without the mend all ten fail, at the restart |
| 1.3 | `consentFor` finds a consent by kind and terms. A change of filings withdraws the consents of the filings it changes and nothing else. `promised` holds an answer and a contribution to one purse, each as it is signed | `support-consents.test.ts`, 9 tests: the review's tests 1 and 2 as they are, both sequences and both at once, the purse to the cent, withdrawal, a charter filing. All nine fail without the mend |
| 3.5 | The arranger's line in `permitted` applies to setting up alone, as the lines beside it | `capital-at-work.test.ts`, 8 tests: the six lines of the review's script before setup, the month after and at work; near expiry; a cure. The three on securitization fail without the mend |
| 3.6 | `filingCents` in `game/applications.ts`: a month's fees at that month's prices, rounded once and divided over the filings. Quote, payment, refusal and lists read it | `filing-costs.test.ts`, 124 tests: every line and way that is open, in month 14 and in month 38; the review's $38,298.21; a property test of the division. 61 fail with the quote put back, 60 with the refusal |

**Every action beside a renewal (1.2).** Restart was the only one let through. Runoff and conversion were refused already; renewing an approval and cancelling a proposal cannot meet a renewal, since they are for a business not yet set up.

**Settlement of both (1.3).** The contribution settles the month after it is signed and the answer the month after that. The holding company's cash falls, and the bank's surplus rises, by each sum in its month. To allow it, the settlement no longer refuses every contribution while a request is open: it refuses one there is no cash for beside the answer.

**One more place for 3.6.** The list of reviews on Risk > Applications showed base prices too. It now shows what was paid (`filingCosts` on a business's view).

## Corrections after the review

| Finding | Mend | Test that fails without it |
|---|---|---|
| The fee of a replacement license (3.6) | Quote (`agency-view.ts`, `company-license.ts`), the board's consent, payment and lists are one sum, at the prices of the month it is filed in. The filing keeps its month, so the consent still holds when the answer comes, also in a save | `filing-costs`, "asks one sum for a new license": agency, insurer, title |
| 3.5 let a company be formed on an ended agreement | Until it is set up, an agreement about to end bars every order for its money. Set up, it bars setup alone | `capital-at-work`, "is neither formed nor given more", months 27 to 32 |
| Four rules of 1.3 untested | None: the code was right | `support-consents`, four cases; each rule was broken alone |
| The lock's refusal untested | None | `agreement-renewals` expects its message |
| A contribution short of cash was told as a lapsed consent | The reason alone changes: who is paid does not | `support-consents`, "is told of short cash" |
| Words for the player | The refusal says that an answer comes first. The page of the request says when a signed contribution holds part of the capacity, as long as an answer can still be given or changed | `apps/web/test/support-words.test.tsx`. Looked at on screen, light and dark |
| An answer that lapses took a contribution with it | Mended, two lines: an approved answer there is no longer cash for holds nothing back | `support-consents`, "though the answer beside it lapses" |

**Fixed prices in texts.** Three of the four texts now name no sum (`agency.json` twice, `wealth.json`). The fourth, `insurer.json:871`, and `:595` are about a title company's license in *another* state, which the game charges at the flat sum in the config, so what they say is true. I left them. Whether that fee should follow prices is a question of what is posted, for the owner's list.

## Taken by default

| Taken | The other course |
|---|---|
| A contribution may be signed and paid while a request is open and unanswered, if there is cash. It used to be signed and then always refused at settlement | Refuse it as it is signed, until the request is answered |
| An answer the Federal Reserve has approved is paid before a contribution. If the month's bills leave too little for both, the contribution is the one refused | First signed, first paid |
| The most an answer may be, on its screen, is less a contribution already signed | Show the full sum and let the board refuse |
| The lock throws on a renewal beside another order, as it does for a missing consent | Drop one of the two quietly |
| Rounding falls on the rows in order, so two equal fees may differ by a cent (three of $25,000 at $25,061.66, .66 and .65) | Put the difference on the last row alone |

For the lines that pay a filing with the bank's other professional fees, those are rounded together, so the ledger's line can differ from the quote by a cent. Trust and broker-dealer filings have an entry of their own and match exactly. What is posted did not change.

## Inherited tests changed

All of them held base prices as right (3.6): `family-dealer-agency.test.ts` (two: the launch fee, and a text that named $1,500), `family-insurer.test.ts` (one), in `apps/web/e2e/` `launch.spec.ts` and `dealer-agency.spec.ts` (one each, by `feeNow` in `support.ts`; no other browser test holds a filing fee), `line-catalog.test.ts` (two), `addon-trees.test.ts` (one), and in `apps/web/test/` `business-catalog`, `risk-lines` and `figures-risk` (two). Each now reckons the fee at the month's prices from the config.

## Files shared with other units

- `game/applications.ts`, `governance/consent.ts`, `corporate/instruments.ts`, `game/month/organization.ts`: not touched by Unit A. Units C and D should know that `consentFor` takes `{ kind, terms }`.
- `apps/web/src/risk-lines.ts`: one function. `Orders.tsx`, `StartBusiness.tsx` and `Ticket.tsx` needed no change: they show what the engine answers.

## Versions

No field was added. One thing the coordinator should weigh: a save of an earlier build with a replacement license filed for holds the board's consent at the old sum, and is now refused. The raise of the rule version already planned for stage 1 covers it. A save of the reviewed build that held a renewal beside a restart was refused before and still is.

## For the records

- 9.R.7 as built, with the first two defaults above. `06`/`10`: a contribution may be paid while a request for support is open.
- `18` line 173 (support authority for voluntary contributions) still holds.

## Other faults seen, left alone

1. **The merchant line has 3.5's fault near expiry, and so have eight more.** With an agreement or license that ends in month 36, a company at work is refused capital in month 35: `merchantSub`, `merchantCompany`, `leasingCompany`, `leasing`, `brokerDealer`, `ria`, `advisory`, `limitedAgency`, `agency`. The securitization, swap, municipal, title and settlement companies take it. Cause: their lines in `permitted` (`settle.ts`) ask the end date of every order, not of `commit` alone. The merchant line has no other part of the fault. To show it: launch the line with every `expires` at 36, set it up, and submit `capitalize` in months 34 and 35.
2. **A contribution, or an answer, for all of the holding company's free cash is signed and then refused.** The month's own bills (about $4,100 in the review's game) come off the cash before it settles. It was so before for a single contribution.
3. The swap company has the hole that 3.5 opened and that is now closed for securitization: it can be formed on an ended agreement. It was so before.

## Checks run (Node 24)

- Passed, new or changed: `agreement-renewals`, `support-consents`, `capital-at-work`, `filing-costs`, `line-catalog`, `line-history`, `addon-trees`, `business-catalog`, `risk-lines`, `figures-risk`, `start-business`.
- Passed, the pinned games: `save`, `economy-game`.
- Passed, neighbours, after 1.2: 14 files, 660 tests (renewals, restarts, withdrawals, desk orders, refusals, standing, exits on every line). After 3.6: 22 files, 450 tests (instruments, governance, holding capital, common, distributions, applications, agency, securitization, trust, dealer and others; one failed on its base price and is mended). 20 files, 1,093 tests (the screens' words and orders, host, random withdrawals, group totals).
- Passed: types of `sim` and `web`; eslint on changed files.
- Not run: the whole suite, `pnpm verify`, calibrations, browser tests, and any timing. Unit A's work was not laid under these.
- After the corrections, on Unit A's `69272e6`: 32 files, 1,120 tests, all passed (the gate, both kinds of consent, instruments, governance, licenses, renewals, families, securities orders, the screens' words). On Unit A's `5285918`: the pinned games, `support-consents` and the gate, all passed; and in the browser the two tests below.
