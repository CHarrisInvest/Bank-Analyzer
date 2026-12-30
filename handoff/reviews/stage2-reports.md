# Stage 2, unit C: reports and capital (3.1, 3.2, 3.3, 3.4, 3.7, 3.8)

Reviewed `b192f088` (join-stage-2) against `join-stage-1`. Scripts and outputs: `reviews/c-scripts/`. Two untouched copies were used beside `r3`: `reviews/c-base` (join-stage-1) and `reviews/c-head`. `r3` is left as it was found.

**Verdict: FAIL.** No wrong figure was found in any posting, report, ratio or status. One finding should be mended: the new test of cash sources does not do what the plan asks of it, or what the handoff says it does. The rest is small.

## Findings (new with this change)

### 1. Should mend: the test that should catch an unplaced cash source misses most of them (3.3)

The plan: "a new test names every source that posts to cash and fails on one that is not classified". The brief adds "plays games that reach them". The handoff says "every source that moves cash named, in every desk and company at work and in the source text". That is not so.

- **A source that moves cash is not named.** `insurer.estate` (`businesses/insurer-policies.ts:399`, a failed insurer handed to its state) is in none of the four lists. Reproduced: the inherited `insurer-ends`, `insurer-tax` and `insurer-support` tests post it with cash of -$1,746,539.31, $79,772.85, -$19,699.70 and others. It falls to operating because nobody has placed it. That is probably right, but nobody has said so, which is what the test is for.
- **Another is unnamed:** `loans.matchedOpening` (`bank/matched-book.ts:324`) has a line on cash. By reading; my 120 months of loan trades never posted it.
- **A new source goes unseen (reproduced).** In a copy I renamed `insurer.estate`, `loans.matchedOpening` and `trust.failed` to names in no list. All 32 tests of `cash-sources.test.ts` still pass.
- **Why.** The scan of the source text finds only `source: '…'` written out. Names passed to a helper (`j('trust.sale', …)`, `enter(…)`, `entry(…)`, `book(…)`) are not seen. The games reach 97 of the 205 sources the test names as moving cash. Of the 108 not reached, 81 are not in the scan either, so nothing ties those names to the engine. Among them: `trust.sale`, `trust.principal`, `trust.borrowed`, `community.loan`, `dealer.principal`, `loans.matchedPurchase`, `common.retire`, `preferred.*`, `underwriting.*`, `insurer.premium` (`c-scripts/reach.json`).
- **Where:** `packages/sim/test/cash-sources.test.ts`, the scan (second test) and the two games tests. Its header, "a new one fails until someone has said where it belongs", is untrue as it stands.
- **Size today:** no misplaced cash beyond `sba.delivery`, which the builder reported. I looked for operating sources set against loans, deposits, securities or borrowings in all 20 desks and two groups, and found only that one.

### 2. Small: an election that comes to nothing is not told (3.8)

A bank elects while it meets all four tests, and misses one at that month's end. Its status is `notQualifying` and there is **no alert**. Before the change the same play gave `cblrGrace` (reproduced on both, `silent.mts`). Only the Capital page says so. The builder's test asserts the silence, but the handoff does not list it as a default. `game/month/bank.ts:144-146` tells only of a bank that was in the framework. Either tell the player, or list the silence as a default.

### 3. Small: a save altered in two fields passes the new guard (3.8)

The bank fails the leverage test and never elected. With `settings.cblrElected = true` alone the load refuses. With `bank.cblrElected = true` as well it loads, the page shows no bar, and the election stands (reproduced, `bypass.mts`). The next close still says `notQualifying`, so no grace is gained. `cblrBars` (`bank/capital.ts`) trusts `bank.cblrElected`, and nothing compares that with `bank.capital.cblrElected`.

### 4. Small: one new check has no test

`corporate/validation.ts:123`, that the last close and the bank's own position give the same framework status. Taken out, `leverage-framework.test.ts` still passes (the only file I ran for it).

## To settle before the stage closes (known to the builder)

- **`RULE_VERSION` is still 63.** Pools are checked by playing them again, so an older save with a residual written off, or projected to be, is refused as "corrupt" and not as made under earlier rules. It needs raising.
- **Marks do move while a residual still has par**, wherever the projection wipes it out. The handoff's table says "While par is left nothing moves", then gives the exception further down. The records should carry the exception: value, price and risk weight move, and the month's payments do not.

## Older faults

- **`pools.tsx:331`:** a residual written off reads "Repaid", with nothing owed and nothing kept. It is more misleading now, since on that row the bank goes on being paid. By reading; the builder lists it too.
- **Grace counters in a save are not checked:** `cblrGraceQuartersUsed` of -9 or 3, or `cblrGraceHistory` of 255, loads and plays (reproduced, `altered.mts`). -9 gives thirteen quarters in a row, up to the window's eight. The closes could prove both.
- **`sba.delivery`** is shown as operating cash, as the builder reports.
- **`labels.ts`, `cblrGrace`:** always says "up to four quarters", also where some of the window's eight are used. By reading.

## Checked and found sound

- **3.1, by my own arithmetic.** 4,000 pools of six kinds, both routes, 5% to 45% kept, four stress paths, revolving, stopped early, and tiny pools: 144,287 months. Every month interest = servicing + outside coupons + income kept, no share is negative or over the whole, and every pool ends at nothing. 81,623 months had no par left. No accepted or refused issue changed in reason, proceeds or gain; only the recorded quote moved, by up to 3.7% of a sale's pool.
- **3.1 in the game.** Four auto pools of 56 or 57 months, 171 of them with no par: 5240, 4226 and 1340 match my own figures.
- **The 1,250% charge.** The bank's capital has one `trust:` item for each pool, and its weight is each note's value times its weight, 12.5 for a residual with value and no par. The group takes the same items (by reading), so it is charged once.
- **3.2.** Four groups: leasing (under the bank and under the parent), community corporations (both), insurer, investment bank, title, mortgage, servicing and merchant companies. Month, quarter, year to date and trailing; company and consolidated; through runoff, and all again after a reload. Over 14,000 checks against each company's own ledger with no difference: allowance, provision, net losses, late leases, the ratio to loans, the filed form, the bank's own allowance. The new stop was never reached.
- **3.7.** 336 months over all 20 desks and the trust desk with its add-ons. Gross, recoveries and net match the journal, but for up to $1.43 of discount on SBA loans, which the records carry net. The stop was never reached.
- **3.4.** One figure in the parent's schedule, the organization page, the common stock page, supervision, dividends and the forecast, with a company under the parent and one under the bank, every month. It equals my own.
- **3.8, against my own model.** 95 random games, 2,850 months: elections in any month, taken back and made again, new banks, each of assets, trading and leverage crossing its limit, shorter grace limits. Order, page, status, counters and buffer agreed every month. 1,192 saves reloaded and none was refused; forecasts from the packet were the same.
- **Games that use none of this.** 20 desks, 10 months each, on both trees: bank and parent ledgers, capital, the bank's statements and cash flow are identical. The saved state differs only in the agency's game, in the valuation's `capital.investment`, as the handoff says.
- **Deliberate errors.** 31 key lines broken one at a time: 30 caught by a named test, one not (finding 4).
- **Inherited tests changed.** Five, each justified by 9.R.1, 3.1 or 3.4. The limits they hold are as before.
- **Words** on the Capital page, in the guidance and in the statuses: true and plain in the cases read.

## Not checked

- The page by eye, in either theme, and the browser tests.
- The whole suite, `pnpm verify`, types, lint, the calibrations, the ten-year game and any timing.
- The off-balance-sheet test in random play: its limit was never moved there. It was read, and the builder's tests cover it.
- A capital directive together with an election in play. By reading, it caps the category as before.
- Card pools in the game (the fixture has no issuer): at the level of the pool only.
- `loans.matchedOpening` posting cash: by reading only.
- The study outputs of securitization against the base.
