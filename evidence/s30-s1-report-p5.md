# Stage 30, recheck, second part: point 5 and the whole stage, reviewer r1 (tree 0518cc72, same hash after the runs)

**Point 5: PASS. The whole stage, on my part: PASS.** No blocking finding.

## The bound, reckoned by myself
The capital figure (`bank/capital.ts`, `otherAssets`) is what is left of the bank's assets once all that is weighed apart is taken out. A company in the bank's risk weights stands among them at its worth and any advance; its cash and its community loans and deposits are taken out whole. What it leaves there is therefore its other assets, less what it owes to anyone but the bank and less the allowance it holds. A financial subsidiary is taken out at its worth, never under nothing, so it leaves only what it lacks. The sum over the bank's companies, where it is under nothing, is the least Treasury's row can stand at while the bank's own other assets are not under nothing.
My script adds this from the companies' asset and liability accounts one by one, in another form than the engine's (`leastOther`, `businesses/profit.ts:989-998`). The two agree to the cent wherever the check was asked.

## What was run (`s30/s1p5/`)
| Script | Scenes | Result |
|---|---|---|
| `bound.mts` | 21 games of 43 to 213 months, 1 to 20 teams: cdc alone (5), swapOffice, leasing, securitizationOffice and merchantSub alone (1 each), advisory alone (2), and up to six companies together (10), four of these with a holding company above, two with the holding company's own cdc beside the bank's. Random capital, advances, dividends, restarts, runoffs, late and written-off loans, bills waiting for years, year's ends, two banks that failed. Every month saved, loaded and compared; packets about every seventh month | 9,156 checks, 0 bad. The row stood below nothing in 618 months; no good save was refused |
| of these, with nothing of its own | 5 games (one with all six companies asked for) of a bank whose other assets are nothing at all: no fit-out, no loans, no hedges | In 230 months the row stood **exactly on the bound**, and every save loaded. This is where a bound a cent too high would show |
| at the bound | 683 months of all these games: the row written to the bound, and a cent below it | Taken; refused, each time |
| `works.mts` | Companies at their business on their own benches, 48 months: leases, a pool issued, a merchant company holding up to $10.6 million of merchants' money, a swap desk | 0 bad |

- **Never above the row.** In the games with the bank's own assets there, the row stood at least $933,000 over any bound under nothing; what the bank itself held in other assets was never under $830,000. A cent of rounding cannot reach that.
- **Never needlessly below.** With nothing of the bank's own the two are equal to the cent.
- **Against the bound it replaces.** For a company in the risk weights the new one is lower by its cash and holdings, so it takes all the old one took but for the cents of slack. For advisory it is the same figure without the slack. For a bank that owns no company, or whose companies leave something, it is nothing, as before.
- **Ways of sharing capital.** The check reads the rows as kept, before anything is shared out: the way chosen does not enter it.
- **What did not come up.** Leases and swaps in one bank with nothing of its own; a community loan at a corporation and a pool in the same game. A six-company game opened advisory once, not in the bare bank, where it was not launched.

## Findings
None blocking.
**N1. NON-BLOCKING, for Stage 34's note.** The bound rests on the bank's own other assets never being under nothing. That held in every month I played, but nothing states it. When Stage 34 mends the ratio the line goes back to its plain form, as its comment says, and the question goes with it.

## The whole stage
- F1 of my last review was mended in round 3 and checked against the ledger (`s1-report.md`).
- Books, tax, capital, valuations, the study, the owner's money and a bank with no fund were reckoned on the trees before and have not moved. Between the tree of my last part and this one only the load check, its test, the pins and the papers differ. I read that by comparing the two trees.
- GitHub's run of that tree passed: 4,384 tests, examples, play and deliberate errors (`suite-e.log`). **Its run of this tree had not reported when I ended**; my word leaves that result to the coordinator, as well as the pins, which I did not play.
- The capital ratio that point 5 leaves for Stage 34 is the owner's choice and no finding. The non-blocking notes of `r1-report.md` and `s1-report.md` stand as written.

**PASS on point 5. PASS on the whole stage.**
