# Recheck of the follow-up (items 165, 166, 167, 169)

Rechecked: `git diff 01ebafc2 HEAD -- denovo` at `c3a0d4d2`. Node 24, Chrome. Scripts are in `/tmp/claude-0/s/764432006832/scratchpad/reviews/probes/`, output in `reviews/logs/`. "Before" is `01ebafc2`, the version I reviewed first.

**Verdict: PASS.** Findings 1 to 7 are mended. I found nothing that blocks or should be mended in the mends, the tab lock or the withdrawal test. Four small points are listed below.

## 1. The seven findings

| Finding | Now | How shown |
|---|---|---|
| 1 Lending on money the funding step does not raise | Mended | Played, and by unit |
| 2 "Maximum" untrue beside other signed orders | Mended | Played |
| 3 "Not pledged" under what one class fetches | Mended: the words say it is an even sale, and that one security alone may fetch more | Read, and its test |
| 4 A limit refused below itself | Mended: after the rating it shows $989,382.01, and exactly that is taken; the page says the signed answer stands | Played |
| 5 Lines no test held | Mended: sweeps, a listing's costs, `commit && set` and the two swap papers have tests | Three of the four taken out by me, each caught; sweeps read |
| 6 Comments over the wrong function | Mended | Read |
| 7 No reason given | Mended | Played |

### Finding 1, lending with the limits not binding

- My bank and its variants (`zz-165d.mts`, seven): all live. The first is told $4.55M where it was told $7.65M, ends month 7 with $0.78M and turns loans away. Two of these variants failed even at `5b34dd32`, and live now.
- 7,710 random banks, seeds of my own (`zz-r2a.mts`): any order of the steps and any off, a run, stress, the emergency facility, weak capital, sweeps, loans and securities pledged, money owed from the month before on other steps. **None ended shorter than the builder says**: the Home Loan Bank's stock (4.5% of advances), a month's interest and one lot.
- In my earlier sets the worst share short was 24% to 47% of what was told. With the house's order it is now 4.4%, and that is the stock. It can take a bank a little under its operating minimum, as before.
- **Too tight?** I compared what is told with what `fundBank` then raises, for banks owing nothing at the window. In 287 of the 7,710 more could have been lent, $1.1M at most. The cases I looked at fit the stock the Home Loan Bank gives back as old overnight advances are repaid, which is not counted. I found no other tightness.

### Finding 1, lending with the limits binding

- `fundingAhead` gives the same as before on 4,287 random banks, to a cent. `lendingWithinLimits` is unchanged.
- My own search for the most that stays inside both limits (`zz-r2c.mts`), with what is allowed played through `fundBank`:

| Held by | Banks | Outside a limit after lending | Searched | More could have been lent |
|---|---|---|---|---|
| Wholesale cap | 3,848 | none | about 2,120 | none beyond rounding |
| Liquidity floor | 332 | none | about 180 | by $146,000 at most |

  What stage 3 settled still stands.

### Finding 2, what is signed first

`zz-r2d.mts`: each kind signed first, then the most a contribution may be, in that month and the four after it. A cent over was refused and the most was paid in all 55 cases, saved and loaded alike.
- Capital for two companies at once, a listing, a private placement, shares bought back, dividends with and without a lag, a dividend policy, a rating, and two launches.
- My first case: $2M to a company, then $55,839,152.77 shown, signed and paid.
- A listing on a national market and a first public sale were refused for my bank, so they are read, not played.
- An answer beside signed capital was not played: a request bars that order for every company but an insurer in need.

## 2. What the mends may have broken

I read every changed line of the engine and the screens and found no fault.
- `fundingRoom` never shows a step below nothing. Its other readers (days of survival, the correspondent desk, loan purchases) take the new figures safely.
- `ownerBills` now counts a listing's one-off costs wherever it is read, and settlement uses the same figure.
- **Same games:** 60 months ALPHA `a85e21f1990583fc` and 36 months BETA hands-on `d379d36c28b12878`, as before and as at `5b34dd32`.
- **Tests:** eight files, 132 tests, pass, `save.test.ts` among them. Of nine lines of the mends broken one at a time, eight are caught.

## 3. New since the review

### The tab lock: two tabs cannot both hold a game

The browser's own lock decides, and the change only queues for it; it never takes it by force. Tried in Chrome with the real `writer.ts` (`probes/browser/`):

| Case | Result |
|---|---|
| Holder answers | Refused in 4 ms |
| Holder still opening, or silent | Refused after 0.7 s |
| Holder's thread busy for 2.5 s, so it answers late | Refused after 0.7 s |
| Holder frozen by the browser | Refused; on taking over, the first is told once it wakes |
| Holder closed while waited for | Given the game in 0.3 s |
| Two tabs waiting for one that closes | One gets it, the other is refused |
| A tab that lost the game asks again | Refused |
| No `BroadcastChannel` | Refused at once |
| No locks at all | "Unwatched", as before, and Settings says so |

- Random play of four tabs for a minute (claims, takeovers, releases, closings; 62 rounds): never two holders.
- `tabs.spec.ts`: 14 of 14.
- One old way to two writers remains, no wider than before: a tab whose thread is held for over 15 seconds from the moment it asks gives up on the lock and plays unwatched. Old and new code gave the same result in all seven timings I tried.

### The withdrawal test: it can still fail for a real fault

- With the withdrawal's own question taken out, the old and the new fixture gave the same result on each of three seeds: both miss it on two, and both catch the same order on the third. `withdraw-lines` and its neighbours catch it every time.
- The random file alone catches four other faults I put in: a board minute left behind, terms not put back, orders left over, and a refusal for nothing.
- Asking once more does not hide a wrong state: the two games must still match to the bit, at once and after the month.

## Small points

1. **A loan paid back is taken off an answer's limit though the payment will not go through** (`signedFirst`, new, by reading). An open request means the bank is short of capital; the board's consent to the repayment then lapses at settlement. The limit is lower than it need be; nothing is lost.
2. **No test holds the excise tax on shares bought back** in `signedFirst`: with it taken out, `support-consents` passes. The line reads right.
3. **Stock given back by the Home Loan Bank is not counted in what may be lent** (above). The builder's note names only the other direction.
4. **The withdrawal tests do not hold the rule for refusals** (older). A refusal passes whenever the rest would not be taken *as they were signed*, though another order of signing would do. With `reach` made to try only the first order, the random file, `withdraw`, `withdraw-hosts` and `withdraw-lines` all pass.

Still open as the builder says, and older: company capital signed after a contribution for all the cash; a listing that lapses beside a contribution for the most.

## Not checked

The whole suite, the 120-month pin and the other browser tests; the three changed screens as drawn; speed (my timings ran beside other work); lending at the limits in a game with county markets.
