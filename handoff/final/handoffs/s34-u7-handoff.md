# Stage 34, U7: how the other banks' businesses hire, start and close

On top of U3 (`handoff/s34-u3-handoff.md`, commit 052419f). U3's corrections were made on top of this part; what they changed and measured is in U3's handoff. Same branch, same base (ee8aaa00). Config `industry/businesses.json` unchanged since U3 was frozen: sha256 `1937c5f6ed4053c5acce7d7d78be64e635a96f88e5f9496419d3b880ed9936e4`; its `capacity`, `entry` and `exit` are read from now on.

## What was built (all in `industry/businesses.ts`)
- **People, by the quarter.** Each business's people are what it filed for at the opening. Between quarters they can do 15% over their usual work; what is asked beyond it goes to other providers and earns nothing. At a quarter's end they move toward what its income calls for at the pay of the day, a tenth up or down at most; a post cut costs three months' pay (the player's own severance). What is paid away still moves at once.
- **Starts, each January, on what the bank knew in December.** Odds = 0.02 × the share of banks of its kind that file the business × how rich its counties are in it for each bank office there (between a half and twice). A kind is a size group and an FDIC specialization, or the size group where ten banks or fewer share both. Trust, brokerage and insurance, mortgage banking only; one a year. None for a bank closed, up for sale, short of capital, under an action, without a full year of filings, that has the business already, or whose filing shows that line in any way.
- **A start** opens with half its people and no clients, wins a twenty-fourth of its size each month from everyone in its places alike, and is not judged until it stands. Its size is the median income over assets of its kind on the assets the bank has that day, in dollars, and stays that whoever buys it.
- **A closing.** Losses in two calendar years running (the half year before a game's first January is none) wind it down over twelve months: clients leave in equal parts to others, people with them each quarter, the last with the last client.
- A buyer takes a business as it stands: half grown, closing, or at its size. A replay, a game that follows a given economy, and a game switched off have none of this. A forecast has no other banks.
- Draws: stream `agents`, entities from 1,000,000 (`INDUSTRY_STARTS`), one generator a bank a January, made only for a bank with odds. Under it stand the banks' own credit draws, by their number.
- `engine.industryBusinesses` counts businesses starting and closing; `--industry-lines-example` has a boom, a bust, a start and a wind-down month by month (`lives`).

## Defaults taken, with the other course
| Taken | Other course, or why |
|---|---|
| Work beyond what people can do is lost to others for the month, clients stay | Clients leave too: a second penalty for one shortage |
| Nobody starts accounts or trading | Accounts: every bank has them. Trading: nothing in the game builds a trading book |
| A bank with no office starts no brokerage or insurance | A national start: it has no households of its own to sell to |
| A bank does not start again what it filed, even after closing it | A new start years later |
| Every post cut costs severance | Only cuts beyond the usual turnover, since some leave by themselves |
| A bank that falls short of capital, or under an order, goes on growing a business it had started: the checklist bars starts alone | Holding or ending the growth: a second rule for banks in trouble, which already cut costs and draw no clients of their own accord |
| A kind in which nobody that files the line can say what it earns takes its size group's median | No start there: 4 kinds, 68 banks, 0.06 of the 8.17 trust starts a January (the reviewer's count) |
| A new business keeps the size in dollars it was started for | Growing with its bank's assets, or with its buyer's |
| Accounts and trading are never judged or closed | Closing them too; but accounts bear no costs of their own, and a desk has nowhere to sell its book here |

## Shared files touched beside U3's
`game/month/decide.ts` (one argument), `game/month/parts.ts` (one constant), `game/loop.ts` (one field, twice), `industry/month.ts` (one argument).

## Checks
On this session's machine, Node 24. "U3" is commit 052419f.

| Check | Result |
|---|---|
| Switch off against ee8aaa00 | the same hash at 24 months (`524efa5f6151d2b5`); 120 months were compared at U3, and `play.txt` runs them again |
| `agents`, `deposits`, `stress`, `industry` | as the base; the first three differ in the line that says how long a month took, and nowhere else |
| `failures` | PASS: 49 failures, $6.6B; quiet years 2.0; sizes' efficiency held |
| `operations` | PASS, every line |
| Standard game, quarter to month 36 | $0.05M, as before. The hash moves again |
| Month, one process | base 721, 705 ms; this 726, 722, 647 ms |
| Save after 21 months | 25,695,552 (base) → 26,187,207 bytes (+1.9% for both parts) |
| Tests | `industry-lines` 20, `industry-lines-life` 12, config 4: pass. Neighbours: the same six cases of `wealth-corrections`, `agency` and `trust` move as at U3, and no other of those I ran (listed below) |
| Deliberate errors | 58 tried in all: 56 caught. Two changed nothing that can be seen (a second way of saying nobody is called for; a guard on nothing times nothing); the first was taken out of the code, both off the list. `errors.json` held the 56; 31 more came with U3's corrections |
| Random play | seeds 1 and 2 for fourteen months, with starts, wind-downs and closed banks: tied. Longer play in `play.txt` |

Neighbours run: `industry`, `industry-costs`, `industry-credit`, `industry-split`, `resolution`, `runs`, `economy-game`, `save`, `community-totals`, `shocks-industry`, `loan-market-live`, `trust`, `agency`, `wealth-corrections`. At U3 also `business-service`, `wealth`, `brokerage`, `satisfaction`, `marketing`, `loan-saves`, `credit-game`, `matched-*`, the other loan market tests.

**By hand** (`industry-lines-life`): home lending at half as much again: 15% over the usual at once, a tenth more people each quarter, all of it done in the fifth. At half: income and what is paid away halve the same month, people stay to the quarter's end and then go a tenth a quarter with severance, down to half in seven quarters. Odds: 20,000 Januaries drawn, within four standard errors of the frozen odds.

**On the supplied banks, ten years (FAILURES-1, `probes/families.mts`)**

| | Filed and carried at the opening | Year 10 |
|---|---|---|
| Trust | 411 banks | 458 |
| Brokerage and insurance | 1,832 | 1,948 |
| Mortgage banking | 2,247 | 2,341 |
| Closed for losses | | none |

**The five banks at year 20 (FAILURES-4)**: 32.594% of their group's fees (82.319% off, 34.356% at U3); the group's fees $28.2B, its return 1.801%; all banks' return 1.506%; 106 banks over 3% (92 off, 99 at U3). 2851's trust income is lower than at U3 ($314M against $527M): its people's cost now follows its income where it had stood still, it earns less, spends less on marketing and is chosen less (I: read from its first nine years, not from all twenty).


## Corrections after the review (one round)
No figure of the config moved. The saved state has one more array, `goal`.
- **A. Growth is not judged.** The months of growth count for nothing in the year's earnings, so both its calendar years pass; the first January that can count a loss is the one after a whole year at full size. Played through the game with a business that loses money all along.
- **B. How common a business is counts every bank of the kind that files the line**, with a volume or without, as the frozen text says ("the share of banks of its kind that file it"). The median size and yield still come from those that can be measured. This is settled by the words that were frozen, not by what it does to a result. Expected starts a January on the shipped banks (`starts.mts`): trust 3.92 before, 8.17 after; brokerage and insurance 12.86, 12.90; mortgage banking 11.30, 11.34.
- **C.** Tests of one start a year (a bank that could start two), of the FDIC's specialization (eleven of a kind) and of `fewest` (ten exactly).
- **D. A business sold while it grows** goes on to the size it was started for, and holds the people that calls for.
- **E.** Among the defaults above.
- **F.** Tests of the floor under a new business's people, and of the starts' own generator, ten seeds through the engine.
- **G. Bands on yields:** trust and trading by the size the costs were built at, less at most the loans and plus at most the allowance filed, since the opening month's provisions alone lie between; what a bank started, by its kind's yield exactly. No judgment figure. Accounts' yield rests on the deposits of the first month's end, which are not kept: not held, and the comment says so.
- 12 more deliberate errors, 100 in `errors.json`: all caught on the corrected code.

| After this round, both parts | |
|---|---|
| Off = base at 24 months; `industry` | the same hash; byte for byte |
| `agents`, `deposits`, `stress` | the line of timings alone |
| `failures`, `operations` | PASS (49 failures, $6.6B) |
| Standard game, month 36 | $0.05M |
| Five banks, year 20 (FAILURES-4) | 32.520%; the group's return 1.802%; all banks' 1.508%; 114 banks over 3% |
| Saves | shipped banks, four eager years, 8 closed: 15 of 15 load alike |
| Tests | `industry-lines` files 50 and the inherited neighbours: the same six cases move |

The tables further up are of the first hand-in.

## Second round: a good save refused
- **Mended.** A failed bank's earnings of the year were added to a buyer still growing the same business, which the check on saves rightly takes for impossible. A growing business now takes none, since those months count for nothing.
- **Tests.** The reviewer's sale through the engine (Alder to Elm, growing, Birch barred), saved and loaded each month to the January that first judges a year (month 42, not 30). And by state: the buyer's business none, standing, losing, growing or closing, by the failed bank's, by whole bank or deposits alone, for each way round the two banks allow: all load at the sale and a month on.
- **Every check of `problem()` asked the same: can a sale, a start, a closing or an exit write what it refuses?** Looked at: the empty row; the filed business that must be there; where a business can come from; clients against income; standing; share of costs; people; the band and the exact yield; growth, goal and earnings; years and wind-down; the calendar of both; the outside providers. Found and mended two more, neither ever seen in play: accounts that fall to the last dollar left a share of costs behind on an empty row (the business is now cleared), and such a bank buying another was asked for accounts it had lost; and a business in wind-down whose clients asked nothing at a quarter's end was refused for having nobody left. The rest hold: a buyer without the business copies the row whole, one with it keeps its own growth, wind-down and years, and what depends on a bank having bought nothing is asked only of such.
- **Long play**: `sales.mts`, thirty invented banks that start, lose, wind down and buy one another. Four seeds of six years: 53 whole banks sold, 284 saves loaded alike, sales to buyers standing, losing, growing and winding down among them. With the old line it stops at the first such sale (seed 2, month 12).
- A started business's yield has its altered record. 5 more deliberate errors, 105 in all (the last, a wind-down with nobody left, came after the review with its test); the new ones caught, and the two whose lines changed again.
- Run: the `industry-lines` files, `resolution`, `save`, `industry`, `industry-costs`, `economy-game`; shipped banks three eager years, 11 saves alike. The calibrations were not run again: what changed is the year's earnings of a business bought while the buyer's grows, and accounts at nothing.

## What the records need
As U3; the saved state has five more arrays (`goal`, `ramp`, `closing`, `losing`, `earned`). One save version for both is enough. Decision rows for the defaults above. A lesson for CLAUDE §8.7, if you want one: a test of the banks' starts gives `review` its own draws, and `engine.advanceMonth` reaches it in January alone.

## Open points
- **No bank closed a business in ten years of supplied play.** At most 14 businesses of some 4,500 ended a January in the red, one of them counted a first year, and none a second. The rule works by hand and in random play, but as the figures stand a filed business earns a third or more over its own costs and its people follow it down, so two years of losses hardly come. The figures were frozen and I have not touched them. **Phase 12 should know that the test itself may have to change, not only `years`:** its people follow its income down, so a business filed at a third or more over its costs loses money only when its income halves and then falls by about a third again, over two years running. As built the rule can hardly ever act on a filed business. It also wants evidence of how many banks leave these lines a year. My recommendation: leave it, and say so in the log.
- So businesses only grow in number: about 1% a year of the banks in them, less those that fail.
- Trading and `p.ai`: as at U3.
- A start or a closing at a rival in the player's counties raises no alert. The read model counts them for the nation; naming them by county is a screen's question (35).

