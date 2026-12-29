# Recheck of piece 1 after correction round 1, copy rv3: FAIL. Two blocking findings, both made by the round
Scripts and outputs: `s36/rv3/t` (`run.sh TREE SCRIPT OUT args`), browser `s36/rv3/r2` (port 5200). The copy is as it was (`git diff` empty, tree 804a1141).

| Finding | | How known |
|---|---|---|
| rv1 B1 dealer's page reads the old end | GONE | `deliv.mts`: months 36 to 39 the page says services, trades, null, trades, and the month moves in 38 alone |
| rv1 B2a service set up after a handover | GONE | `conv2.mts`, treasury and trust: host, desk page and add-on tree name the new desk; the service works there |
| rv1 B2b restart of one left behind | GONE | Refused by the engine and never offered; 11 random games |
| rv1 B2c remedy told for trust | GONE | "once nothing is left of it, and only while the bank has that line at work" |
| rv2 B1 never again, then started | GONE | Saves `conv_trustAt`, `conv_leftBefore`; own play. The handover form now speaks of services, but see new 2 |
| rv2 B2 proposal whose host closed | GONE | Saves `left1`, `left4`; withdrawn as told, the line then opens again (`a2.mts`) |
| rv2 B3 last month told as run out | GONE | 21 lines played in the last month and the month after, stopped and closing (`e1`, `e4`); dealer by save |
| rv2 B4 closing agreement renewable | GONE | The same games; save `ownClosing` |
| rv2 B5 second life named "First" | **STILL THERE** in another state | Save `cardsThree` is right; new 1 is the same fault |
| rv2 B6 item 147, no test | GONE | Both halves have a test; read, not broken again by me |
| Non-blocking said to be mended | GONE | Except rv2 NB1, half done (below) |

Default 1 (a proposal left holds its line): the page is true, and withdrawing it works. Default 2 (merchant renewed in its last month): the page says after signing that it stops; it does, the restart is taken the next month, and it works.

## BLOCKING
**1. Performance gives two businesses one name, or calls them "Number 0".** `packages/sim/src/businesses/performance.ts`, `ranked`: it counts only businesses that are set up, but the bank books a trust proposal's filing cost before that.
- Trust department handed to an outside company (or closed and proposed again): until the new one is set up, Product shows "First: Trust department" twice, with different figures. Seen in the browser in the default month view, right after the handover.
- Trust proposed, withdrawn and proposed again: "Number 0: Trust department" twice, over the last 12 months. Seen in the browser.
- It appeared in 9 of my 11 random games. The piece before the round said First and Second (same script on copy rv2).
- *Show*: `filing.mts trust`; saves `x_after`, `x_zero` in `r2/saves`. Of seven lines tried, only trust did it.
- The changed test in `performance.test.tsx` supplies the ranks by hand, and `two-lives` asks only for one that is set up. Counting all proposals in place of those set up passes both.
- Blocking: the same fault as rv2 B5, in a state every trust handover passes through.

**2. The handover form promises what the game refuses.** `business-orders.json` `handsOver`: "One that is not set up yet can go on with the outside company's desk, once that is at work."
- Untrue of a service of a service. Trust with custody at work and institutional custody on its way: the form says this, the player signs, and next month institutional custody "cannot open" and "is to be withdrawn". Its renewal is refused for good.
- Seen in the browser (save `x_before`); also `a1.mts`. The builder's own test ("left with it, set up or not") holds the opposite of the form.
- Blocking: an untrue sentence on an order that cannot be undone once the month is played.

## NON-BLOCKING
1. The news of a service left behind is mended on Home alone. The recap of months played (`Shell.tsx` line 345) still says "It needs the trust department at work first" (`one.mts`). True, but not the same words.
2. A service withdrawn as told then reads "It may be made again at any time", where its page had said "only while the bank has that line at work". The sentence is older than the round; the catalog says what is needed.
3. Approved and unpaid, then left behind: "Funded: Not yet". It never will be.
4. In a last month with the closing already signed, Home still lists "Its agreement ends this month" among what waits. It listed "ran out" there before.
5. A merchant's last month says "It ends this month, unless it is renewed. The business then takes nothing new". Renewed, it stops all the same; that is told once the renewal is signed.
6. **Errors of my own**: 19; 8 caught, 11 not, in the files I chose to run (`mut.py`, `mut.txt`).
   - Two of the 11 (`hosted` in `lockBars`; `closedAbove` for a renewal) are, by reading, covered by a second check.
   - Gaps: the host of a closed service; `due` of an agreement and of a license in the engine; a held merchant statement; two for storm cover; the rank (new 1); a closed service never set up; the form's new sentence (its browser test was not run against the error).

## Also checked
- **Games of today**: 38 business games and 22 line examples after 24 months. All lines and 30 games equal 2434a8d9. The other 8 open on other proposed terms and equal the hashes rv1 recorded, which it proved with the old term put back. Two random games of 66 months: every month's hash equal. `save` and `economy-game` pass, pins untouched; SAVE_VERSION unchanged by the round.
- 11 random games (70 to 85 months; treasury, trust, services, cards; handovers, closings, withdrawals): every order the page offers is taken and every other refused; none told as left ever worked; hosts match desks; saves reload. Only new 1 was found.
- Home loans with servicing: each handed over in turn, pages right. Private banking beside networking: its handover is refused, with the reason.
- Changed tests: as strict as before, except `performance.test.tsx` (new 1). The 13 files that hold the round pass (1,096 tests). Types of sim and web pass. 200% text, light theme: the top of a left service's page, nothing cut.
## Not run
The whole suite, the repository's browser files, lint, the supplied data, W13, 20-year games, CSV exports, an insurer's last month and one taken over by its state, `advisory`, `localAgency`, a merchant whose statement is held. An outside company's desk cannot be handed over again, so "handed over twice" was played only as a second desk of the bank's own, in the builder's test and the random games.
