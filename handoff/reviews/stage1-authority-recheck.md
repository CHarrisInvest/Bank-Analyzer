# Stage 1, authority half: recheck of the corrections

At `70d8d956`, over `3df32bf1`, Node 24. **Verdict: PASS.** No finding blocks and none is a "should mend". Four small ones are below.
Scripts and outputs: `/tmp/claude-0/s/764432006832/scratchpad/reviews/auth/` (`mut3.*`, `mut4.*`, `r1.mts`, `r2.*`, `re-*.txt`).

## My findings

| Finding | State | How it was shown |
|---|---|---|
| 1. A securitization company formed or funded on an ended agreement | **Mended** | My script again: an agreement ending in month 26, `capitalize` in month 27 is refused, first and second time. The new test holds months 27 to 32 for a company not formed, formed, and at work: 28 is the last month for the first two, 29 for the third. A cure still passes. Four random games of 30 months are sound |
| 2. Four rules of 1.3 without a test | **Mended** | Each rule broken again: each fails a case of `support-consents` |
| 3. The lock's refusal untested | **Mended** | With the line taken out the test fails, on both business lines I ran it for |
| 4. Words | **Mended**, but for one sentence (small finding 2) | "Authority lapsed" is no longer told for short cash, and the test fails without that. The request's page is read in the source, not seen on a screen |
| 5. An answer that lapses takes a contribution with it | **Mended for an approved answer**, not for a pending one (small finding 1) | Answer of all but $4,200, then $10: the answer lapses and the $10 is paid |

## What the mends touch

- **Order of payment.** An approved answer is paid first; then the contribution is held to what is left after the month's own bills; a pending answer's sum is kept back. An approved answer stands for one month only, so holding nothing back in that month is right: by then it is paid or has lapsed. Nine more random games, with securities trades, saves and copies with the checks off: 5 answers and 6 contributions paid once each, on live consents, by my own arithmetic.
- **`supportShort`** changes the reason told and never who is paid.
- **3.5.** A company not set up is refused everything from the month before its agreement ends. Closing it and taking the money home still pass, since they are asked before.
- **Replacement license.** Agency, insurer and title company, filed in month 41. Quote and consent are one sum: $4,978.21, $27,656.71 and $2,765.67, for base fees of $4,500, $25,000 and $2,500. Withdrawing gives back the same game. Saved, sent to the forecaster and played five months on two copies alike. The two answers that came within those months were granted, on the consent of month 41. Putting the consent at base prices, or at the prices of the answer's month, fails three tests each.
- **Versions.** A save with a license consent at the old sum would be refused, and rule version 64 refuses such saves already.

## The regression gate

- **It catches both.** With 1.2 taken out, 2 tests fail and name "business.extend then business.restart". With 1.3 taken out, 13 fail and name the consent taken away. As it stands, 38 pass in 72 s.
- **It judges what it says**: the checkpoint and the packet load, the fingerprints agree, and the next month is the same on three copies, one without checks.
- **An order kind can be added without it noticing, in one field** (small finding 3).

## Small findings, all new with this change

1. **A pending answer that is already bound to be denied still holds a contribution back.** `governance/consent.ts:58`. Free cash $1,022,713.86. Sign an answer of $1,019,713.86 and a contribution of $10 in one month. After the month's bills, $1,018,553.06 is free, less than the answer, so the answer is bound to be denied at the next close. The $10 is refused in that same month, and a new contribution cannot be signed either. It is the other half of finding 5, for the month before. It needs an answer within a month's bills of the limit, and the player is told. (Reproduced.)
2. **The new sentence on the request's page is wrong once an answer has been given.** `Workspace.tsx:162`: "An answer may have what it leaves of the support capacity." It also shows while an answer is pending or approved, when the contribution is what gets the rest. Show it only while an answer can be given. (Read.)
3. **A new kind of loan pool sale would not be noticed.** I added a third kind to `poolSales` in `decisions/sales.ts:38`: the types still pass, and no test of the table lists that field's kinds. `order-table.ts` has no `satisfies` on `poolSales`, unlike the fields beside it. The kinds of `offices` and the tenures of `headOfficeOrders` are not listed either (by reading). For the other fields without a schema a new kind fails the type check, not a test. A new field of the patch is noticed.
4. **The gate never plays the month a contribution or an answer is paid in.** It plays one month; they settle in the second and third. With the contribution posted twice, the points I ran with it (the request for support, a holding company, and the order alone) still pass. `support-consents` does hold those payments. Add this to "What it does not reach" in `handoff/unit-f.md`, or play the support point on to settlement.

One thing carried over from before: the guard against a second setup of the securitization desk, now in the rewritten line (`settle.ts:126`), still fails no test when taken out. For a company another rule refuses it; for the bank's own desk this is the only one. The code is right.

## Not checked

The long part of the gate, the screens in a browser, the whole suite, speed, the shipped data, and what the other reviewer has (securities, the license fee's postings, the trade ticket).
