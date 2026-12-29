# A3: six games on the supplied data, planned before any result

Written 28 December 2026, before a month of any of them was played. Seeds, sizes, months, lines, terms and
what is recorded do not change after this. A run of the script to see that it works uses a seed of its own
(`TRY`) and at most 40 months, and its figures are not read against a study.

W8: at most six games. These are the six.

| Game | Capital at opening | Home county | Lines, each built by the bank or its holding company | Who decides |
|---|---|---|---|---|
| 1 | $150M | California, deposits nearest $20B | syndications at the house's hold (half the legal limit); municipal department; community desk at the bank | department heads |
| 2 | $100M | the same | syndications alone, at the least hold a policy may take (a tenth of the legal limit) | policy |
| 3 | $300M | the same | investment bank; municipal company | department heads |
| 4 | $200M | the same | insurer; mortgage banking; title company | department heads |
| 5 | $200M | the same | processor; community company of the holding company; mortgage banking; settlement company (closings alone) | department heads |
| 6 | $300M | Texas, deposits nearest $40B | syndications at the least hold; municipal department; community desk; mortgage banking; title company; insurer; processor | policy |

Seeds: `ACCEPT-1` to `ACCEPT-6`. Months: 144 for games 1, 2 and 5; 180 for games 3, 4 and 6, whose lines wait for
financial standing. So each line has at least eight years at work if nothing stops it, near the ten of the studies.

Why these. Syndications, the municipal desk, the insurer, the title company, the processor and the community desk are each
at work in two games: once with little beside it and once in a group of seven. The investment bank needs financial standing
and most capital, and has one. The capital is what a line can be opened on, not the advised size ($3B to $10B), which locks
nothing; no game can start at the advised size and none is said to be of it. Syndications is played at two holds because
item 10 says a large bank leads next to nothing at the house's hold.

## What the player does

- Everything goes through `submitDecisions`, as a player signs it. No figure of config is moved and nothing is set in the state.
- The board's ceiling on loans to deposits is 1.5, as in the long games of Stage 34, since a bank opened with this much
  capital lends more than its deposits.
- A holding company is filed for from month 3, where a line needs one; financial standing where a line needs that. Shares are
  placed once a year while the holding company has less cash than its companies' first capital still to be paid, at least $30M.
- Terms and first capital are what the game itself proposes (`launchProposal`, build).
- Bounds, once a desk is set up: municipal and investment bank, one issue up to $50M and $100M in all, no least spread, revenue
  issues, shares and advice included; community, $20M in all, $2.5M each, no least spread, and every tax credit fund offered is taken
  while the order is accepted; insurer, the usual price, up to $100M of premium, bonds and storm cover as in its study; processor,
  every contract asked for is signed, up to 20 people and 6 steps; title, as opened; syndications, 50 bp.
- A suspended line is restarted every month it is allowed; an agreement is renewed in its last three months; a lapsed license
  is filed for again; a company with less cash than a quarter of its first capital, or stopped, gets up to half of it again
  once a quarter. Nobody closes a line that loses money: the loss is the finding.

## What is checked every month

Every invariant of the engine; every ledger's sum is nothing; no cash under nothing; every figure of the summary is a number.
Each June: the management accounts add up to the income statement; a save opens as the same game and goes on alike.
Any of these is a line that begins with BAD, and the game then ends with a code other than 0.

## What is recorded, for each line and each twelve months to June

Months at work, suspended (with the reason) and closed; its volume in the study's own unit; income; its own costs; its share of
common costs by revenue and by risk weight; its result before tax under both and on its own costs; and beside it the study's
break-even (the config's base case, in `open-items.md` and `record-A.md`). For syndications also: credits led, asked for, kept and placed, and
the same loans of the bank's products it leads in, so that the share led is known.

At the end: the line's totals over the game, the month its running total was last under nothing (own costs), assets, and the bank's rating and standing.

## How they are read

A line whose yearly volume is over the study's break-even and which still loses money, or the reverse, is a contradiction and is
looked into. A volume under the break-even with a loss agrees with the study. No figure is tuned on what is seen.

## Changed after the runs with the seed TRY, before any game of the plan was played

The first TRY runs (games 1, 2, 4 and 6, 36 to 48 months) showed that the script did not yet play as a player would. What changed, and why:

- **Cash.** Under the Balanced style the bank invests or lends all its cash. A municipal desk of the bank was asked for 73 issues in 22 months
  and signed none, 33 times for want of free cash. In games 1, 2 and 6 the bank keeps a quarter of its assets in cash
  (securities by hand, spare cash in reserves), as the worked examples of these lines do.
- **Home loans.** The Balanced rule sold none of the desk's loans. In games 4, 5 and 6 every fixed 30-year loan is sold (mortgage sales by hand).
- **Game 2** was $60M with a holding company, mortgage banking and a settlement company. Such a bank lost money each year and its board let it
  open nothing. It is now $100M with the syndications desk alone; the settlement company moved to game 5.
- **Months.** Financial standing came in month 30, since it needs a first community reinvestment rating; an insurer opened in month 45. Games 3, 4 and 6 are 180 months.
- An order that was signed and did not settle for the month's news is signed again the month after.
- After these changes games 1, 3 and 5 were tried again for 40 to 50 months and changed nothing more. The script and this plan stand as handed over.
