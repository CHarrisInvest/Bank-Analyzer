# Recheck of Unit D, the funding rules

**Verdict: FAIL, on two things in the unit, both small to mend, and one test that still has to be moved (section 5).** The walk itself is right in everything I tried. (1) A second reckoning still stands beside it, holds some banks tighter than the walk and then tells the player the wrong reason. (2) Half of the walk's steps could part from `fundBank` with no test noticing.

Read and run at `ed2fd84f` (the unit at `6574de1f`, over stages 1 and 2). Money in millions of dollars. Scripts and outputs: `reviews/d/`, new ones `lend2.ts`, `lend3.ts`, `states4.ts`, `orders.ts`, `branch.ts`, `muni.ts`, `cover.ts`, `mutate3.py`.

## Findings

### A. Should mend: `cover` cuts lending where no line is promised, and the player is told the bank had no money
`game/lending-room.ts` (`cover`) and `game/month/lending.ts` (`room`, `heldBy`). `cover` is still the old formula. It counts a dollar sold out of securities as a dollar off the floor. The walk rightly counts only the part that was liquid, a half for municipal bonds. So with such bonds `cover` is under `capacity`, and `min(capacity, cover - committed)` binds with nothing committed. `heldBy` is then `{}`, which prints "loans it had no money to fund".

At the shipped limits, with municipal bonds bought once at the start and no desk (`cover.ts`):

| Bonds | Month | The walk allows | `cover` allows | Turned away | Base says | Now says |
|---|---|---|---|---|---|---|
| 14 | 6 | 4.58 | 3.65 | 1.42 | the floor | **no money** |
| 14 | 7 | 2.67 | 1.78 | 2.66 | the floor | **no money** |
| 20 | 5 | 9.79 | 5.48 | 0.41 | the floor | **no money** |
| 20 | 6 | 6.35 | 3.25 | 1.85 | the floor | **no money** |

("Allows" is reckoned on the books as the month before closed.) Reproduced. The sentence is a step back from the base. `cover` should bind only where lines are promised, or be read from the same walk.

### B. Should mend: a test would not say that the walk no longer follows `fundBank`
Every test of the walk but one uses an ordinary standing, with the discount window last and little pledged to the Home Loan Bank. I broke the walk 14 ways against funding, lending-room, desk-room, treasury-policies and promised-lines. **These nine passed:**
- a run under way leaves every step standing
- the window lends at once what cannot be pledged in time; the window is open to a bank shut out of it
- brokers are open to a bank barred from them; what was already sold through them in the month is counted again
- a member short of capital may still borrow; advances go past the lender's limit
- money lent overnight does not come back; the lines do not shrink as debt is repaid

Caught: a step switched off, repurchase, the stock, the debt repaid, the sale in parts. The same property with the standing, the place of the window and larger mortgages drawn at random would hold the rest. The code is right today: my own runs cover a run, the facility, half-shut lines and stressed markets.

### C. Small
1. **The window placed early in the waterfall makes lending too tight.** Its draw is not split into what rests on loans and what rests on securities, as the Home Loan Bank's is, so the pledge is charged evenly from the first dollar. 48 of 1,870 random banks, up to 4.3 short of the most that fits (2 to 3 at the median); every one had the window before another step, and none otherwise. It errs on the safe side. The builder's property always puts the window last.
2. **The walk does not foresee the securities rule.** After the month's loans `fundBank` invests what is spare, and a mix that is not all liquid takes liquid assets with it. With a mix inside the house's investment policy (60% mortgage pools, 30% municipal, 10% notes) and a floor of 50%, a month in which 20-odd of securities matured lent 3.80, invested 6.59 and ended at 46.7%. It stayed under for six months, lending nothing. Six such banks over 24 months: under at 17 month ends of 144, by 3.4 points at most, against 112 at the base. With the shipped mix (notes) it cannot happen. For the owner's list, or a note among the defaults.

## 1. Findings 1 to 7
| | Now |
|---|---|
| 1. Failing tests | **Mended**, but `shocks-projection.test.ts` now fails (section 5). The files I ran pass: 293 tests in 13 files, all the 21 among them. The moved tests keep their assertions; where a figure changed (two borrowers, not three) the reason stands beside it |
| 2. Wholesale cap | **Mended.** 0 of 1,870 banks of my own seeds, with every step in any order or off |
| 3. Overnight debt | **Mended.** 1 of 1,870 under the floor, by $2,900. Month 36 allows nothing and ends at 13.2%, which it would with no lending at all |
| 4. Too tight | **Mended** but for A and C1. In every month end of the asset-based game that invests its cash, what is allowed is within 0.03 of my own search. Month 55 is now 22.28 of 22.30, the game having gone another way |
| 5. The nine lines | **Mended.** All nine broken again, all nine caught |
| 6. Undrawn lines | **Mended.** The comment is true now, the choice is written down for the owner, and the player is told where lines held new loans |
| 7. Words, draws charged whole, handoff | **Mended**, but for the sentence in A |

## 2. Where the walk and `fundBank` part
- **Limits:** they agree in 1,870 banks at both real and zero rates, member or not, short of the minimum or not, owing overnight or not, in a run, with the facility, with terms of 3 and 120 months.
- **Known gaps:** C1, C2, and whole lots or rounding (under $10,000).
- **A hold on growth** is applied after the walk as a lower ceiling. Read; its two lines are held by a test.

## 3. The player's purchases, after the join with stage 1
- **At the shipped limits a purchase never took the bank over its wholesale cap.** I replayed each of 46 months with and without an order for all the free cash, four ways. It never put a bank under its floor with notes.
- **Municipal bonds do put it under the floor:** up to 22 of 46 months, 9.6% at the lowest, because half of what is bought stops being liquid. That is the player's own order, filled after the loans; the limit's alert tells of it. The walk does not look at waiting orders.
- **At a cap of 12%** one month in 46 went from 9.4% to 15.4%: cash the walk took for repaying overnight debt was spent on the purchase, so the debt stayed. Again the player's order and not the lending (0.4).
- **Against the base this is far better:** a bank that orders 30 every month was under its floor in 9 to 16 of 46 months there, and in none now. It stays over its wholesale cap in 45 months in both, lending almost nothing.
- **A forecast agrees with the game** as well with an order waiting as without: assets within 2 to 3% a month ahead at worst, against up to 5% without. A packet gives the same forecast in every month tried.

## 4. What the mends touch
- **`pledging.ts`:** the split into `holdingsOf` and `pledge` gives the same record. Both callers of the old sum of liquid securities now share one function.
- **Work.** Securities are valued once in `moneyToLend`, as before. The walk adds arithmetic alone, at most about 16 pledges, and only where the limits bind. A forecast takes the same path.
- **`asked`** is counted once: it lowers cash in hand through the operating minimum, and the floor through `liquid`. Checked by algebra and by the builder's test.
- **The sentences.** The floor's and the undrawn lines' are true where I met them. The "no money" one is not, in A.
- **Save, load, packet, a further month, checks on and off:** 4 banks over 48 months, no difference. The bank that meets no limit is the same to the cent as at the base.

## 5. The failing test and the five examples (the coordinator's facts)
I logged the month's room and where the bank ended, on this tree and on `join-stage-2b`, and at the moment of lending searched for the most that `fundBank` leaves inside both limits.

**All six are held by the wholesale cap of 25%, and rightly.** None lends more than before because of the walk; later months differ because the books do. The unit's earlier form missed them for the reason in finding 2 of the first review: it counted securities the bank would not sell as its own money.

| | First held | Allowed: before / now | Most by my search | Highest share at a month end: before / now | Turned away now |
|---|---|---|---|---|---|
| `shocks-projection`, "the loans to rebuild" | forecast month 12 | 14.52 / 3.35 | 3.35 | **over in 33 of 87 months logged, 32.8% at most** / over in 1, 28.6% | 1.23 in the first month, 0.45 to 1.17 in the next three |
| `--shocks-example` | month 12 | (also under its plan) | same but for the plan | **over in 6 of 168 months, 28.3% at most** / never over, 22.9% | 24.9 over 18 months, partly for its plan |
| `--cards-example` | month 18 | 15.81 / 2.01 | 2.01 | 21.3% / 20.8% | 0.57, once |
| `--issuing-example` | month 18 | 15.78 / 1.99 | 1.99 | 21.4% / 20.8% | 0.65, once |
| `--brokerage-example` | month 17 | 14.85 / 2.61 | 2.61 | 20.7% / 20.3% | 0.40, once |
| `--wealth-example` | month 17 | 14.89 / 2.75 | 2.75 | 21.1% / 21.1% | 0.56, twice |

- **The one month over** is the first in which the mix of funding is judged at all, deposits having just passed equity: the bank already stood at 29% and lent nothing.
- **What is allowed is exact:** lending it all ends the month at 25.0%, to the hundredth of a point, in each.
- **The last four never passed the cap before either.** They were turned away 0.2 to 0.65 once or twice and ended near 20 to 21%, because mortgages made for sale are sold, and loans repaid, later in the same month. That is the builder's "order of the month", older. The rule is right by what is known when it lends; it is cautious in hindsight.
- **The test should move to a bank with room**, with its assertion unchanged. Both projections in it now stand at the cap, so neither can lend for the rebuilding; the ratio near nothing is what a bank with no room should show. A higher wholesale limit set in `scene` would do. Loosening the band would hide it.

**Can the bank now plan on last resorts? No.** What may be lent never exceeds `cash + borrowed`, which counts only the steps that fund lending, as at the base. The walk goes on through certificates and the window only because `fundBank` would. In 900 random banks (`lend4.ts`), lending all that is allowed led to certificates or the window with the house's waterfall in 3, by 0.8 at most, against 16 at the base, by 3.0 at most. What is left is the Home Loan Bank's stock, the older fault 1. In the examples it happened in no month. Where the player puts brokers or the window ahead of a lending step, the month turns there first by the player's own order. Sales of securities count as before.

**One more older fault, small.** Where the business plan's hold on growth is what binds, the alert still names the board's limit. `--shocks-example`, month 20: the plan leaves 2.63, the cap would leave 8.82, and 4.09 is turned away "over the most the board allows". The base names the limit in the same way where its hold binds (month 12). `heldBy` could mend it with finding A.

## Not checked
Timing; the whole suite, calibrations, pins and browser tests; the other worked examples, and `brokerage-corrections`; a leasing desk beside undrawn lines; the correspondent desk at a limit.

Nothing was committed or pushed. My worktrees `r5-before`, `r5-var` and `r5-log` are still in the scratchpad, `r5-log` now at `ed2fd84f`.
