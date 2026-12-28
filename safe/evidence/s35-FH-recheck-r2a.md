# Recheck of fix-r2a (round 2 of F to H, the last): FAIL. The three findings are gone as reported; 1 new BLOCKING, made by the mend of finding 2
Copy side/rev-r2a, tree 94c20d9d, put back as it was. Probes, saves, texts, pictures: s35/rev-r2a/ (`*.mts` run by `t.sh`; `chk.mts` sets every sentence of the panel beside the game played on; `mut.txt`; `gap-told.txt`, `gap-*.png`).

## The findings
| Finding | Verdict | How I know |
|---|---|---|
| 1 a signed sale told to bring nothing, one too large drawn up | GONE | `A3-loan-1`: 35,000 shares (was 120,000), told free from October 2029 in each month, and so it was. `dry-A2`: 54,000, told January 2030, so it was |
| 2 what is signed not told while nothing is owed | GONE as reported, **but see the new fault** | The cost-invented-4 case again: the sale told in every month, and "its cash lasts until May 2031" once the price is gone |
| 3 the rule of the steps | GONE | The sentence read as a rule beside `review()`: 200,000 random runs of 12 quarters (2.4 million), calm and stressed, none differs, never two rises in a row. BBB- to A in 6 quarters |
| 4, 9 | GONE | "As things stand" in each sentence; "its own debts" beside five companies' pages, forms and Home: no contradiction, same sums |
| 5 | GONE | A sale without a price is shut with "it would bring no cash" |

## BLOCKING
1. **The page says the holding company "pays its own debts" while it runs out of cash before the signed money comes; it had warned of that before this mend.** `group-words.ts:111` drops "Its cash does not reach that far: more has to come ... before it runs out" as soon as anything is signed, and lines 128-129 choose `settles` by `clears > now`, whether it owes now or not. `stretch` gives only the run from the last cash, so a shortfall before it is told nowhere.
   Shown in the browser, by orders alone (`gap.save`: the reviewer's `A3-loan-1.save` a month on, then a sale of 60,000 shares at the form's own default of two months). August 2029: "owes nothing past its date ... its own cash of $890. Signed: it offers 60,000 new shares ... due as October 2029 is played. With what is signed it pays its own debts: as things stand, it owes nothing past its date and is free again from December 2029." What came: $3,491 unpaid in September, $7,335 past its date in October, **a payment on its bank loan missed in October**, free in December. The engine knew: its own play gives free 1000111111111.
   What it costs: past its date, a rated holding company goes to D at once (`gap5.mts`; `gap4.mts`: CCC to D, and 15 months later still a step under the same game with a $15,000 loan signed beside the sale, which left nothing past its date). For the same state tree ace6f4e6 said that more had to come before it ran out.
   When: whenever its cash is less than the bills up to the settlement (2 to 8 months by the form); a dividend with a lag or under review is told by the same lines. `lapses` ("it is free again from X, but ...") has the same hole. The new test holds it in place: `owner-debts.test.ts`, the loan that lasts a month, expects the assurance in the month it owes nothing and runs out next (`short` true, false, true).
   Mend: where it owes nothing now and is unpaid before the cash comes, tell that month too ("its cash lasts until September 2029; ... free again from December 2029"), from the months `follow` has already played; and the same where a loan frees it for a month before a later sale.

## NON-BLOCKING
2. Two choices in the mend are held by no test: which run is told where it is never free after the last cash (`free.lastIndexOf(true)` in `stretch`), and that a larger sale which does no more leaves the smaller (`>` as `>=`). Both behave rightly in my runs.
3. The month after a sale "owes nothing in the 12 months followed", the page may say again that its cash does not reach the year. True, told in the handoff.

## What was played
- Random orders (loans, lines, notes, preferred stock, sales told and of my own with 2 to 5 months to settlement, money home, dividends) on a dozen of the saves and on a made bank that may pay dividends: 515 pages, 216 orders. 514 told what then came; 1 was a price back in the month of settlement. 5 pages had the hole of finding 1.
- A dividend that is paid, never played before: taken as told, reviewed, paid in the month told, free in the month told; one of $3,000 with a lag; two at once; one denied under an order. All as told.
- Money home from two companies in one month: too little, enough, and one alone with the next a month later. The holding company restricted (`ownerOwes`): sales too small, and one as told. All as told.
- Every sentence seen and true to its end but `settles` and `lapses` in the state of finding 1: free from, free for the year, cash lasts until, no cash comes, not free within, shut, none open.
- `groupMoney`: twice a month for 6 months on two saves, hash and 12-month forecast the same as not asked. Time on the supplied data: 1.0 to 1.15 s owing, 0.74 to 0.80 s with a way signed; as told.
- Tests: `owner-debts` 10 of 10, `group-money.spec` 4 of 4. 17 deliberate errors: 12 failed a test. Of the 5 that did not, 2 are finding 2; 3 change nothing a player sees (a horizon, an early stop, a restriction that ends with the bills).

## Not run
Whole suites, `visual`, `save`/`economy-game` pins, `corporate.spec`, light theme, 200%, Ratings in the browser (read from its own function). The dividend cases, and the D of `gap4`, stand on a bank whose first income was posted by hand, as `distributions.test.ts` does; the case shown in finding 1 is by orders alone.
