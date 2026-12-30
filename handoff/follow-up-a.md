# Follow-up A: open item 165

Branch `claude/review-9-unit-a`: the three stages merged in (the result was the same as `claude/review-9-stage-3-final` under `denovo/`), then the mend. **No pinned game moved, no config figure moved, no version needs raising.**

**The rule.** `mostToSell` in `bank/pledging.ts`: the most of some securities that can be sold and leave every lender and every secured deposit covered by what is *left*, each holding its slice of the whole portfolio as before. It is worked out on the mix after the sale, not before it.
- The player's orders and the ticket use it for the class and holdings named (`mostOfClass`).
- The funding step sells `freeToSell`, now the same rule for an even sale of all that is for sale. `fundingAhead` reads the same figure, so the two go on agreeing.

**Tests** (`pledged-sales.test.ts`), each lender reckoned from the holdings and not by the engine:
- The review's bank keeps the notes its advance rests on, and sells the rest. Before, all went.
- Random banks (three lenders, public funds, all classes) sold down in random order: always covered, and never held back by more than $1,000. Run once at 15,000 banks.
- The funding step on mixes where what is for sale differs from what is held to maturity. Run once at 8,000.
- A bank whose advance rests on loans alone sells everything, as before.

With the old figure put back in the funding step its test fails; put back in the orders, the first two fail.

**Speed.** The rule takes 0.05 ms of a 24-month forecast, and 0.25 ms with an advance resting on securities. Ten-year games turn about, three each:

| Middle of three | Before | After |
|---|---|---|
| Forecast, 24 months | 188 ms (184 to 194) | 195 ms (193 to 207) |
| Mean month | 983 ms | 1,008 ms |

I take the 4% to be mostly the machine, since the rule itself accounts for a quarter of a millisecond at most. The state hash was the same in all six runs. The forecast is over its strict 150 ms on this machine before and after, and inside the 225 ms of a stage.

**By default, with the other course**
- The rule can also allow *more* than before: bonds no lender takes can go when the old average held them back. The other course is never to allow more than the old figure.
- A lender that takes nothing the bank holds counts as before (what it is owed, of anything). Holding back everything would stop the funding step from raising cash and help nobody.

**Seen and left alone**
- Notes that come due, or loans repaid, can still leave a lender short. That is no sale.

## Corrections after the review (findings 1, 3 and 5)

`origin/de-novo` is merged in.

**1. What a bank may lend.** There is now one walk down the waterfall, `walkWaterfall` in `bank/funding.ts`. It repays what is owed overnight, takes each step in the bank's order, and reckons the pledges again after each. `fundingAhead` (stage 3), `fundingRoom` (what each step shows), `lendingSources` and `lendingCapacity` all read it. The old averages are gone.
- **The reviewer's bank lives** and turns loans away; it is a permanent test in `pledged-sales.test.ts` (month 7 fails on the old estimate). Of the script's variants I played seven, by order of the steps, size and lenders: all live.
- **The property**, in `funding.test.ts`: a bank that lends all it is told ends the month's funding with its cash at the minimum, for any order, any steps off, a run, the emergency facility, and money owed from the month before. It allows a shortfall of one lot ($1,000), the Home Loan Bank's stock (4.5% of advances) and the month's interest. Run once at 12,000 banks; it fails on the old estimate.
- The property found one more. A step that funds no lending (the discount window, brokers) but comes *before* one that does takes collateral at a haircut. So no more is promised than all the steps together raise.
- **A change in meaning:** what is owed overnight on a step switched off, or closed in a run, now counts against what may be lent, since the month repays it.
- **The house's order:** the same to a dollar in a third of 864 readings (nine games of up to 48 months), and otherwise at most 0.2% lower, never higher. I take this to be mainly the whole lots of an advance for a term.
- **Speed:** `fundingRoom` takes 4 to 14 millionths of a second, where it took 1 to 4. The ten-year timings above were not run again.

**3. The words.** The three screens now say "$X could be sold today, taking the same share of every holding for sale: one security alone may fetch more"; the second half only where something is pledged. The ticket's line is "Available for sale", at market value.

**5. Sweeps.** A test in `pledged-sales.test.ts`, seen to fail without them.

**Pinned games did not move.** Run after the last change to the code: `save`, `economy-game`, `funding`, `treasury-policies`, `pledged-sales`, `rate-risk`, `lending-room`, `lending-holds`, `game`, `forecast-closure`, `family-lending`, `policies`, `automation`, `trade-ticket`, `host`; types of `sim`; eslint; the four browser tests of `treasury.spec.ts`. The three screens were looked at in both themes. Run just before it (that change takes a sale in one part, not eight, where only the total is asked for): `wholesale`, `runs`, `securities-orders`, `securities`, `promised-lines`, the asset-based, finance-company, warehouse and correspondent desks, `loan-market-room`, `syndication-funding`, `shocks-table`, types of `web`. Screenshots to regenerate: Securities, Funding, Trade ticket.

**For the records:** close item 165; two defaults for `OWNER_DECISIONS.md`.

**Run for the first version (Node 24), all passing:** `pledged-sales`, `save`, `economy-game`, `funding`, `wholesale`, `securities-orders`, `securities`, `runs`, `game`, `treasury-policies`, `promised-lines`, `forecast-closure`, `rate-risk`, `loan-market-pledge`, `trade-ticket`, `host`; types of `sim` and `web`; eslint on changed files. The property that `fundingAhead` and `fundBank` agree also passed at 1,500 banks with corporate bonds in place of mortgage pools. Not run: the whole suite, `pnpm verify`, calibrations, browser tests (no screen had changed then).
