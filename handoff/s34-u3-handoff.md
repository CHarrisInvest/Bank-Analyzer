# Stage 34, U3: where the other banks' fee income comes from

Base ee8aaa00. Branch `claude/phase-9-stage-34-industry`. Config `denovo/packages/config/data/industry/businesses.json`, sha256 `1937c5f6ed4053c5acce7d7d78be64e635a96f88e5f9496419d3b880ed9936e4`, frozen on 25 December 2026 before any game with the change was played, unchanged since. It holds the figures of U7 too.

## What was built
- `industry/businesses.ts` (new): every filed fee line of every bank is put in one place: one of five families, or the rest with its reason (`noColumnOfItsOwn`, `noFullYear`, `nothingEarned`, `noVolumeFiled`). Each family earns on a volume of its own; the rest stays its filed share of assets.
  - Accounts: the bank's domestic deposits, which the deposit markets already clear (so a deposit lost to the player loses its charges with it). Trading: its trading assets.
  - Trust: client assets, one national contest. Brokerage and insurance: by county, by the banks' offices and each county's households' wealth and premiums. Mortgage banking: by county and in the nation, as the bank's own home loans are placed, times how brisk home lending is and how much of it banks make.
- The contest, each month: a share of every provider's clients move (the pools' own rates); they choose among banks and outside providers by standing and by how each is liked (satisfaction, brand; a bank short of capital draws none). Then what the player's desks won comes off the others once: the banks bear their share of the pool, outside providers the rest. Home loans the player makes come off the month's lending in their county.
- Costs: at the opening the families' costs are taken out of the bank's built costs and put beside them. What is paid away moves with income at once; people stand until U7.
- The first month of a game is the opening: fees, costs, tax and balance sheet are the base's to the last bit.
- A closed bank: everything to the buyer of the whole bank; the accounts that came along to the buyer of the deposits; the rest ends, its clients going to outside providers.
- `game/contest.ts` (new) reads the markets for it. `bin/industry-lines.ts` is `pnpm sim:run --industry-lines-example`. Read model `engine.industryBusinesses(state)`; `industryCostsView` counts the families' people and payouts among salaries and other costs. New invariant `industry.businesses-tie`.
- Switch: `on: false` and nothing of it exists.

## Where I left the design, and why
1. **Trust in the player's counties.** The design takes the change of the pool's own column of banks (`p.ai`). That column drifts toward the banks wherever there are many offices (outside providers weigh 2, the banks their offices), at up to half again a year, which would have paid the banks clients nobody lost. I take the player's net wins instead, borne at the pool's opening shares. `p.ai` stays what it was: how hard the banks compete with the desk.
2. **Base figures at the opening size.** The base carries a filed line at the bank's size now over its average size in the year. I keep that, so that the opening month is the base's. The filed dollars themselves are in `placed()` and add up exactly.
3. **State** is in double precision, not single, or the contests would not tie.
4. **Clients choose by standing, not by what a bank holds by now.** My first version used what each holds. The first 20-year run showed small lasting differences compounding without end (one bank's home lending ×6, another's ÷6). The national contest of advisers beside a wealth desk of the player's draws by filed balance times liking (`nationalAdvisers`), so I brought all three families to that rule. (The game's deposits and home loans are drawn by what each holds now: for brokerage and home lending this is a choice, and stands among the defaults below.) I saw a result before making this change, and say so; it is a rule, no figure was touched. The first rule's run is below for comparison.

## Defaults taken, with the other course
| Taken | Other course |
|---|---|
| A family line that is nothing or a loss stays in the rest | A business with a negative volume, which means nothing |
| A bank whose lines come to nothing in all, or without a full year, has no business | Its peers' median split over families: a guess |
| Brokerage and insurance weigh wealth and premiums half and half | By dollars of commission: the filed line does not say |
| Home lending of a bank that holds no home loans is the nation's | Its office's county |
| A wealth desk of the player's comes off trust only, an agency off brokerage and insurance only | Splitting a desk's wins over two filed lines: counted twice or guessed |
| No season in home lending's income | The season of the loan market: the yearly line is unchanged by it |
| Clients choose by standing: apart from takeovers and its counties' growth, a bank is chosen for twenty years by its standing of 2026 and by how it is liked | By what each holds now, as the game's deposits and home loans are drawn: small lasting differences compound (the first rule; both tables below). The owner decided for standing, 25 December 2026 |
| A county's own agents hold what the county pays in commissions, less the banks' part of the pool (or what the banks filed there, if less) | Nine times what the banks filed there: nothing where nobody filed |
| Trading stands still, since nothing in the game moves a bank's trading book | Growing with assets, as before: the fault this stage mends |

## Shared files touched
`config/src/{bank,index}.ts`; `sim/src/index.ts`; `industry/{month,costs,resolution,runs,state}.ts`; `game/{loop.ts,month/{parts,business,markets}.ts}`; `businesses/{clearing,demand}.ts`; `save/save.ts`; `bin/run.ts`. A few lines in each.

## Checks
All on this session's machine, Node 24, run by me. Speeds are of a machine I had to myself.

| Check | Result |
|---|---|
| Filed dollars placed once, 4,249 banks | exact; the yields add up to the base's within 6e-17 |
| First month: fees, costs, tax, net, balance sheet beside the switch off | the same to the last bit |
| Switch off against ee8aaa00, supplied data, FAILURES-1 | the same hash at 1, 12, 24 … 120 months (`974914190b2930ea` at 120) |
| Backtest of the banks, beta backtest, severe recession (`agents`, `deposits`, `stress`, all `--markets`) | the same reports but for the one line that says how long a month took |
| `industry` | the same report, byte for byte |
| `failures` | PASS. 49 failures (51 before), $6.6B of assets (7.1); quiet years 2.0 (2.0); returns by year within 0.04 points; efficiency by size held |
| `operations` | PASS, every line; the costs of winning a customer move by a dollar |
| Standard game (`DE-NOVO`), quarter to month 36 | $0.05M before and after. The hash at 36 months moves |
| Month, one process, turn about | base 785, 793, 859 ms; this 797, 770 ms. No difference beyond the machine's own |
| Save after 21 months | 25,695,552 → 26,117,005 bytes (+1.6%) |
| New tests | `industry-lines` 20, `industry-businesses` (config) 4: pass. Types and eslint clean on what I changed |
| Deliberate errors (`errors.json`, 30) | all caught. One survived the first run (accounts that never move); the test was made stricter and it is caught |
| Random play | seeds 1 to 3 for a year: 72 contests tied, a bank closed. The long play is in `play.txt` |

**Inherited tests that move, by the change and not by a fault** (all pass with the switch off, which I ran):
- `wealth-corrections` (3 cases): portable clients 21.4243 → 21.4257
- `agency` "independently reconciles every quote…": closing cash and cost, pinned in cents
- `trust` (2 cases): collective funds 898,590,090 → 898,590,082 cents, and `collective`

The other banks' earnings move their marketing, that moves how hard they compete with the desk, and so pinned cents of the desk move. They want new figures, with a dated comment. `save`, `economy-game`, `community-totals` and the ones of the loan market did not move. The standard game's two pins will.

**The five banks (row B9), FAILURES-4, `probes/five.mts`, fees of the group of $1B to $3B banks**

| Year 20 | Before (off) | After |
|---|---|---|
| The five's share of the group's fees | 82.319% | 34.356% |
| The group's fees | $97.8B | $28.5B |
| The group's return on assets | 3.463% | 1.814% |
| All banks' return | 1.593% | 1.505% |
| Banks earning over 3% | 92 | 99 |
| Bank 4152: assets; fees; costs | $191.9B; $65.9B; $20.3B | $15.6B; $0.17B; $0.69B |
| Bank 2931: assets; fees; costs | $16.6B; $12.3B; $8.0B | $13.1B; $7.2B; $5.1B |

(82.94% and 83.032% were read at earlier commits; the base of this stage gives 82.319%.) Why: 4152 earns on home lending alone and pays no dividend. Its fees were a share of assets fed by its own profits, and no longer are. It earned $695M on homes in year 1 and $131M in year 20: it spends less and less on marketing against what it filed, so it is chosen less. 2931's home lending triples in twenty years with homes' value and its own marketing; $3.3B of its $7.2B is "other", which still grows with its assets, as does nearly all of 1025's ($0.67B of $0.81B). The count of high returns is up by 7; counted, not tuned.
**The contest rule: two versions.** The owner decided on 25 December 2026 ("Handle as recommended", as the coordinator passed it on): the second stays, for trust, brokerage and insurance, and mortgage banking alike. Both at U3, FAILURES-4, year 20, no figure of the config different:

| | First: by what each holds now | Second: by standing |
|---|---|---|
| The five's share of the group's fees | 40.438% | 34.356% |
| The group's fees; its return | $34.8B; 1.932% | $28.5B; 1.814% |
| All banks' return; banks over 3% | 1.519%; 108 | 1.505%; 99 |
| Home lending of 2931, from $1,172M in year 1 | $7,541M | $3,958M |
| Home lending of 4152, from $695M in year 1 | $116M | $131M |

It was the twenty-year run of the first that drew attention to the rule. The second's weakness: a bank that grows a lot is still chosen partly by its standing of 2026.

For the coordinator's long games: `play.txt`. The four-economy comparison should show returns of all banks a little lower late in the game (trading stands still) and the $1B to $3B group's near the others'.


## Corrections after the early review (one round)
The corrections stand on U7, so what is measured here is both parts together. No figure of the config moved.

1. **A county's own agents.** Outside providers of brokerage and insurance in a county are now sized from what the county pays in commissions ($300 a year on each $2,000 of premium, the pool's own fee), less the banks' part: what the banks filed there, and no more than the pool's tenth. So banks and agents together hold at least all that a desk can compete for, and nothing won is dropped. What the banks lose is the pool's share, or their own where they hold less, and it comes back the same way. Shipped data: of 3,241 counties none has less than nine tenths of its commissions with its own agents, and 175 where no bank filed the business have it all there. By hand: a county with no filer, won for six months and run off for six, ends where it began; an agency through the engine, won and wound down, is reckoned to the dollar each month.
2. **Tests of the link** (`industry-lines-game`, 10 new): each month of a game is reckoned again from the state alone (counties' growth, pace and season of home lending, how hard other lenders press, the player's home loans, wealth clients, commissions) and set beside what the engine did, stocks, standings, people, fees and costs, for every bank. A bank closed, a start and a wind-down happen through the engine. Standing under growth, a buyer's offices, standing and share of costs are by hand. All the errors your message names, and more, are in `errors.json`: 31 new, all caught. Five got through my first tests, which I then made stricter. Of the 56 older ones all are caught again.
3. **Saves** are held to what they prove: income equal to its clients where the filing gave no volume; a business only where one was filed, bought (by the record of failures, with the deposits alone only the accounts) or can have been started in a January that has passed; no filed business missing before one could have closed; standing where there are clients and nowhere else; one share of costs for all a bank filed; people where they are due; growth, wind-down and years of losses in step with the calendar. 33 altered records are refused in `industry-lines`, 12 in `industry-lines-life`. What cannot be proved is said at `problem()`: how many clients each bank won, the outside providers' totals, the yield set at the opening's size, and the level of people and of the year's earnings. No good save refused: shipped banks, four years with starts fifty times as likely and losses put on one business in seven, 8 banks closed, hundreds of starts and closings, 15 saves loaded alike (`saves.mts`; longer in `play.txt`).
Also: read models say that home lending is shown at its ordinary pace. A business started in U7 gets its standing as it wins its clients.

| After the corrections, both parts | |
|---|---|
| Off = base at 24 months; `industry` | the same hash; byte for byte |
| `agents`, `deposits`, `stress` | the line of timings alone |
| `failures`, `operations` | PASS (49 failures) |
| Standard game, month 36 | $0.05M |
| Five banks, year 20 | 32.596% (32.594% before) |
| Inherited tests | the same six cases move, no other of the seventeen files I ran |


## What the records need
SAVE_VERSION and the rules version up (new saved state `industry.businesses`; every game's results change). A log entry, rows in OWNER_DECISIONS for the defaults above, README for the example and the read model, STATUS items 4, 9 to 15 of the inventory: closed by the config's `catalog` (42 lines, each with its family or its reason) and the table below.

## Open points
- Trading income of 95 banks ($75B a year) stays flat in dollars, because their trading books do. It is a fifth of all fees; over twenty years the largest banks' returns fall a little for it. For Phase 12, or a rule for trading books.
- `p.ai` in the player's counties drifts as said under 1. It decides only how hard a desk must compete. Reported, not touched.
- No alert tells the player that a rival's business changes; the read model shows it.
