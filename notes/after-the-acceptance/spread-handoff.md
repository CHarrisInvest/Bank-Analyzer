# The fee for the piece the bank keeps, put off (9.36.46 overturned)

Copy `side/spread`, base 1bb31c15. Patch `unit.patch` (applied to a fresh tree it gives my copy's files; nothing in `docs/`).

## What is built, the suggested way

- **Amount** (`putOff` in `syndication-book.ts`): for each led loan, passed on × kept / placed, to the nearest cent in whole numbers, and no more than the bank has left of that loan's fee after what was passed on and a partner's share. Nothing passed on: nothing put off, and the month is as before.
- **Books**: at the desk's settlement `syndications.putOff`, Dr 7187, Cr 1480, and the product's `deferredFees` rises by it. That step comes after the month's accrual, so its first share is earned the month after, with no change to `earnLoanFees`. Payoff, loss and sale release it by the same code as closing fees.
- **Desk**: its close keeps `deferred` (loan, product, amount), there only where there is some. A close is worked out again on load, so an altered amount or product is refused. Revenue, the log, the page, the ledger check of 7187 and the desk's row are less it. The product's interest has it.
- **Tax**: as a closing fee, taxed when it is earned in the books. **Capital**: the loan is carried less it, as less a closing fee.
- **Conversion** (`syndicationValuation`): `fees` and `kept` are not less it. It is still the bank's money, and only its month is another. The sale indication reads the desk's row, and so is less it.
- **Words**: the page ("When a loan is worth less to them", a line in its figures), the fee's guidance and the log. README under Syndications, with an example.
- Save 121, rule 63. No migration, no config figure, no pin moved.

## Default taken

Where a partner shares the fees and several loans are led in a month, its share is one rounded sum for the month. It is divided over the loans in the order they were led, by running totals, so that the parts add up to it. Other course: round it loan by loan, which would move a partner's share by a cent.

## Checked

| Check | Result |
|---|---|
| `led-fee-put-off.test.ts`, new, 8 tests | pass |
| Ten rules changed one at a time (`mut.py`, `mut.txt`) | ten of ten caught by those tests, source put back |
| Related tests: led, retained, matched and traded loans, all syndication files, both pins, exits, config, the desk's page and words | 108 files, 1,372 pass. After them only one sentence of the page changed; five files run again, 342 pass |
| `synd-seeds.mts`, seeds 1 to 6, 96 months each | 102 loans led, 48 with a bank short; $487,775 passed on, $114,532 put off; 0 bad |
| Types (sim, web, config, data-schema), lint of the files touched | clean |

The seeds script (`probes/synd-seeds.mts`, not the older one) now also reckons by hand, each month, all the fees waiting on the product. `own-books.ts` reckons what is put off from the titles.
Not run: the full suite, all web tests, browser tests, examples (but for the test of `--syndications-example`, which passes nothing on), chain, backtests.
Old tests changed: `led-at-market` (the desk's income is less what is put off), `family-accounts` and `business-sentences` (one row, one sentence more), and the save version in two.

## Found, older, not mended

A borrower who leaves when asked for more collateral is not counted among the loans that went in `goneFrom` (`bank/loan-book.ts`), so where other loans of the product are left, the fees on that loan are spread over them and not earned at once. It holds for every closing fee, with or without a desk, and so for what is put off. No cent is lost: it is earned later. Seen in one trial: of about $15,700 waiting, $281 was earned the month the piece left, with one cent of another loan on the books. Mending it would move games without a desk.

## For GitHub

`long.txt`: two lines of more seeds with `probes/synd-seeds.mts`. A replay on the supplied data is not worth it for this: game 2 passed on $6,084 in all.
