# Last recheck of piece 3 B, copy rv12: FAIL. One blocking finding: one reason of the change list, rare, one line to mend
Scripts, outputs, pictures in `s36/rv12` (`run.sh SCRIPT OUT`, `t/`; browser specs in `specs-mine`, run by `e2e.sh`; `mut.py`). The copy is as it was (tree a1fbb9e8).
## rv10's three findings
| | | How known |
|---|---|---|
| 1 life in the change list | GONE | Browser: all five lives and two betas changed by hand, a month, Changes: "6.67 years" to "1 year", 7 to 2.345, 25.0% to 33.33%; fields the same a month on |
| 2 reasons against their figures | ONE LEFT, below | By reading the engine's condition for every code beside its sentence; about 30 games played; the unit tests |
| 3 marketing taken back | GONE | Browser, 30 cases: policy or head × county, lines, both, none × Overview, Planner, Delegation, a month later (both: also in the same month). Drafted = after Set = a month on; Discard returns. Advanced pressed before Set, with the player's own already Advanced: in force, four cases; eight presses in a row, right each time |
## BLOCKING
1. **"Liquid assets are 46.3% of assets, under the 46% the board asks for."** `labels.ts`, `outsideLiquidityLimit`. The funding rule also raises money when liquid assets would fall under the limit once next month's brokered certificates are paid (`agents/funding-policy.ts:77`, `liquidShortOnceDue`), and sends today's ratio, which is over the limit. *Show*: `liq6.denovo`, Changes (`liquid.png`): default style, 15% floor raised once to 46%, two points over where the bank stood, in month 45; the line comes in month 57. Also "53%, under the 52.75%" (`read3.out`, game 2).
   *How often*: 2 lines of about 250 of this reason. None in 14 games where the floor stayed under what the bank held. No money is wrong, only the sentence. *Why blocking*: the fault rv10 named, in the function this round mended, and the handoff says "No contradiction left"; its own play never met this reason. Older than the piece (before: "46%, under the 46%"). If the owner counts it as an older fault, nothing else here stands against a pass.
   *Way out*: where the ratio is not under the limit, say "Liquid assets would fall under the 46% the board asks for once the brokered certificates that come due are paid."
## NON-BLOCKING
1. Taken back in the month it was handed over, before a month is played, the ways differ: the Overview sets Simple and, from a head, drops the county; Delegation's switch gives back Advanced and the county; the Planner sets Simple and keeps the county. Each page shows what it sets. The builder told the first as a choice.
2. Taken back later, the Overview starts from the coming month's budget (0.189%), the Planner and Delegation from last month's (0.1785%). The Planner does not show the figure. Older, in the engine's `takeBack`.
3. "Competitive to Market. Loans are 58% of deposits and capital, below the band of 60% to 80.39%. About 26% fewer new loans": prices raised, for a reason that asks for lower ones. The rule is easing back before the band is reached. Older (`decisions/index.ts:210`). *Show*: `read3.out`.
4. rv10's nb 1 still open: "Savings rate 0.23% to 0.23%".
5. Not held by any test, right when tried or read: Advanced pressed before Set where the player's own is already Advanced (rv10's own case); the Overview's lines and emphasis sent; a line's county out of reach in the Planner; a limit of 54.5 told as such; days without a tail.
## Play, errors, tests
- Change lists of three games of 96 months read through (3,387 lines, every kind once; one on the costly bank): nothing raw but the findings above. "Owed overnight" is right: the engine gives cents and the view does not convert a reason. Preset names have a capital wherever they stand alone. "Never pay back" did not come up in play: unit test alone. Payback over and under the ceiling came up in the county-market game, and read right.
- 18 deliberate errors, one at a time: 12 caught, 6 missed (nb 5; the errors in the Overview and the Planner are caught each alone).
- Changed tests as strict as before: `treasury.spec` holds the new word; `insurer.test` and `word-lists` only gained. `taken-back` and `treasury` pass.
## Not run
Whole suite, types, lint, pins, hashes, `looks`, `every-screen`, `visual`, `journeys`, light theme, supplied data; Hedges' "would do" on its page (by reading); reasons for offices, vendors and partners in play.
