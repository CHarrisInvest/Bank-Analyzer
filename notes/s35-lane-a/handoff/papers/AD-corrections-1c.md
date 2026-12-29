# Correction round 1, part c: findings 5 (two of three), 6 and 7 (paths under /home/user/Bank-Analyzer/denovo)
No month, saved field, pin or digested file changed. One line of the engine's read model changed (finding 6); the rest is tests.

## Finding 5
- **A business younger than a year** (`packages/sim/test/break-even.test.ts`, "is put at a year’s pace…"): two pieces of work in 2, 5, 8 and 12 closes read 12, 4 (4.8 of dollars), 3 and 2 a year, and nothing once both are older than a year; swaps, syndications, municipal dealer, securitization.
- **A processor's outage credits** (`performance.test.ts`, "takes what a processor’s outages gave back…"): a credit put into the last close comes off what clients pay and off what is left before the bank's charge, and leaves the bills as they were.
- (The third, two of a kind in a bulk change, is not mine.)

## Finding 6: mended for every line, in one place (`rowOf` in `break-even.ts`)
A business that does nothing covers no costs. Where its study says "covered" at nothing done, the row is now `empty`, not reached.
- Looked for on every line and way but purchases, one, two and eight months in, on a strong bank: it was so on **guaranteed lending and home loans with a partner**, no other. Left out: local agency (its launch is refused there) and a hired team's mortgage office (the board refused its capital).
- Words (`ui/business-health.json`): "No customers now", since the same row also serves a desk that has lost all it had. (The other course: "yet", as you put it, which is untrue of that one.)
- Test: "has no customers, rather than its costs covered…", both lines played, then with three loans.

## Finding 7
- **The bank's share in the swap desk**: at a price at which a desk can pay, 90% of the fee asks for more swaps than all of it, and half never pays, each beside the study itself. A second test holds the share on all nine lines studied again, against the launch's study on the same partner terms.
- **Kept studies** (new `kept-studies.test.ts`): each of the ten uses of `kept` is asked twice (made once), then with one fact moved alone (made again). For the bank's capital, room and cash a test shows that each moves by itself.
- **"Last month" of an agreement**: for a business, with the line's results handed in one month old; for a program, a month in which it was paid nothing. In play the first cannot happen today: a line's months always run to the last close.

## Each test fails on the error (made in a copy of my own, `scratchpad/d2/mut`, put back each time; `d2/mut.log`)
- The reviewer's six (year's pace, credits, the swap desk's share, an older last month, `insurer.now` without the common costs, underwriting without the bank's money): caught, each by the test named above.
- Finding 6 undone: caught.
- Every fact taken out of every key in turn, and each figure inside the underwriting key: 61 of 63 errors in all caught. The two that are not are the same: `funding` in the two underwriting keys. It is the overnight rate, which stands in `rates` of the same key (caught when taken out), or nothing for a company, which `line` tells apart. Leaving it out changes no answer.

## Checks
- One file at a time on the final text: kept-studies 13 of 13, performance 9 of 9, break-even 71 of 71, partnerships 204 of 204, web `health.test.tsx` 27 of 27. Types of sim and eslint on the changed files: clean.
- A test of mine stood on a copy whose service desks were left out, which a new line in `standing.ts` (another builder's) now reads: the copy has them.
- Not run: browser tests (no screen changed but the words above), whole suites.

Files: `packages/sim/src/businesses/break-even.ts`, `packages/config/data/ui/business-health.json`; tests `break-even`, `performance`, `partnerships`, new `kept-studies`. `performance.ts`, `partnerships.ts`, `business-health.ts` and `health-words.ts` needed no change.
