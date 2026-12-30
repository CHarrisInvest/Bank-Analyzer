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
- `fundingRoom`, the estimate of what each step could raise, still takes what earlier steps pledge off at the average, so it can put the sale step too high on a mixed portfolio. What is then sold keeps to the rule.

**For the records:** close item 165; two defaults for `OWNER_DECISIONS.md`.

**Run (Node 24), all passing:** `pledged-sales`, `save`, `economy-game`, `funding`, `wholesale`, `securities-orders`, `securities`, `runs`, `game`, `treasury-policies`, `promised-lines`, `forecast-closure`, `rate-risk`, `loan-market-pledge`, `trade-ticket`, `host`; types of `sim` and `web`; eslint on changed files. The property that `fundingAhead` and `fundBank` agree also passed at 1,500 banks with corporate bonds in place of mortgage pools. Not run: the whole suite, `pnpm verify`, calibrations, browser tests (no screen changed).
