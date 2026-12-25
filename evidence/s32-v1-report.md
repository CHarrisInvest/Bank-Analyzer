# Stage 32 (Processing), v1: fresh full review and final word
Candidate `side/w32b`, tree 26a39761. It was not edited: `git status` lists the same 53 entries at the end. My scripts and logs are in `s32/v1/`. I read the checklist, the specs' passages on this line and the code first. I read `design.md`, p1, p2 and the round's papers part way through my runs, and `r1` and `m-handoff` in full only at the end; `b1` and `f1` I searched for what they left open. In looking at the state of the tree I ran `git write-tree` there once: it writes the index as it already stood into git's store, and stages and changes nothing.

## Verdict: PASS. No blocking finding.

## What I worked out or played myself
| What | Result | Where |
|---|---|---|
| **Supplied data, ten years** (119 closes). A California bank with branches in two counties, a title company beside it, staffing by policy, moving economy, real quotes and odds. 44 contracts signed, 40 clients went live, 29 at work in month 144 with 340,642 accounts | Every client's bill and credit again from its contract: 1,885 lines. The margin again from the ledger: 119 months, one with a lost bill. Group capital and risk weights by hand: 40 months. Saved, loaded, packed and continued twice a year. **No difference** | `real.mts`, `hand.mts`, `ghand.mts`, `look3.mts`; `real1.log` to `real3.log` |
| The same data on Guam: insurer, title company and processor under one parent, a department head deciding, to month 67 | Sound. Group capital not by hand here | `real.mts … GU … ins` |
| Forecast beside 12 months played on the same economy, 3 games | 744 of 756 figures the same to the cent; the other 12 differ by a millionth at most, or 0.002% on an unpaid bill | `along.mts` |
| County markets, one life: launch, capital, commitment, work, wind-down, money home, a second processor, each while its order was pending | The bounded packet forecasts the same in all 12 states | `pend.mts` |
| A change of ownership at the parent while the processor carries losses, then 52 months, most of them in profit and paying tax | Every month saved and loaded; none refused | `chg.mts change` |
| The parent's own default, by overspending on the processor with $25M of its own notes unpaid | Sound: processor stopped, closed, nothing lost | `chg.mts default` |
| Notice, terms, outage and downturn odds, leaving fee, each a step to either side of its edge | Right in all | `edge.mts` |
| The study's five bases, my own arithmetic from the frozen figures | 129,321 / 144,895 / 139,693 / 251,877 / 238,417, equal to the account | in this session, from `f2/ex.json` |
| Draws of ten years | 0.602 requests a month (0.6 frozen); odds even | `look2.mts` |
| 15 rules of my own choosing broken one at a time | 10 caught, 5 not: finding 1 | `mk.py`, `mut2.json`, `mut2.log` |

My group sum was off once, by $1,056.17 in month 106. The fault was mine: that was the bank's claim on its processor, which the engine rightly leaves out of the group.

GitHub for this exact tree (`suite-d.log`, `.report`): 4,723 tests, lint, types, examples and long play passed, all 118 deliberate errors caught.

## Findings, none blocking
**1. Five rules that no test I ran would miss.** I broke 24 lines of my own choosing in a copy, against the test files that should hold them. Fifteen were decided in the time: ten caught, five lived. The code is right in all five; I worked each one out or played it.

| Rule | Where (`packages/sim/src/businesses/`) | Tests that passed without it | Proof that the code is right |
|---|---|---|---|
| A client may not renew at its term's end (15%) | `data-services-book.ts`, the notices in `work` (`u<q.leave.term`) | `data-services`, `-group`. The other files only play it by chance or set its odds to nothing | `edge.mts`: notice in the term's last month alone, at draws .149 and .151 |
| A second outage counts double only within twelve months | same, `opening.outages.filter(m=>m>month-YEAR)` | `data-services` | `edge.mts`: 10% with one eleven months before, 5% at twelve |
| Lost bills come off the outside margin | `data-services-economics.ts`, `marginOf` | `data-services`, `-game`, `-group`: none of them has a lost bill where it is checked | 119 margins from the ledger, one with $11,998.55 lost |
| Only the core and digital platforms' fees may be recovered | `data-services.ts`, `sharedCosts` | `data-services`, `-game` | $13,208.76 by hand, the engine's figure |
| A second processor, launched after the first has closed, loads | `validation.ts`, `c.terms.dataServices` in the list of lines | `-game`, `-group`, `-orders`. `-play` launches at random and may hold it; my run of it met the clock | Launched, played three months and loaded in `pend.mts`; p2 played one for 30 months |

- **How often it matters:** never in this version. A later change could break them unseen; the last would refuse a good save.
- **Why not blocking:** the checklist's own cases (repeat outage, downturn, failure, the margin itself) have tests. p2 classed five gaps of the same kind the same way.
- **Mend:** five short tests, with the next batch or in Stage 34. `edge.mts` has the figures.
- To repeat: `python3 tools/kit/mutate.py COPY s32/v1/mut2.json`.

**2. A policy's own severance can stop the company.** `data-services-book.ts`, `decide`.
- The rule asks for three months of costs in cash before it rents a step, and nothing before it lets people go. When several conversions end together it lets their teams go at once, three months' pay each.
- Supplied game, month 89: 7 of 14 people let go, $351,528 of severance, $389,240 left unpaid, no new clients until it was cured in month 92. It happened again in month 107: 2 people, $107,454, $267,654 unpaid.
- Twice in ten years, in a company its owner kept short of cash. It is told, and capital cures it.
- Mend, for Stage 34 or a default to log: let go only what the cash covers, or keep a team for the next conversion.

**3. A desk order signed before staffing is taken by hand wins.** `data-services.ts`, `lockDataServices`.
- Order the desk to run by policy, then set staffing to manual in the same month: the desk goes on by policy while the area says manual.
- It needs both in one month, in that order. Nobody is let go, and one more order mends it. The desk's order names its own mode, as the other lines' do. A word on the screen in Stage 35 is enough.

**4. Known already, and seen again.** While the parent is in default its board refuses to bring home what a closed processor holds: $1,133,838 for eleven months in my game, shown all that time as the most that can go home (p2's note 2; every line's rule).


## Checklist
| Row | Met | Evidence opened |
|---|---|---|
| A1 | Yes | `data-services-game.test.ts` "asks for a holding company…"; launch and catalog code; my launches |
| A2 | Yes | Same test, `-orders` (states by orders, restart with the opening paid); expiry and renewal met in my games; `consent.ts`: only this line passes `paid` |
| A3 | Yes | `coverOf`, `servicesCredit`, `settle.ts`; `servicesMarket`, `offMarket`, `shareOf`; `-late` tests; launches at the least price in my games loaded for ten years |
| A4 | Yes | `acceptable`, `servicesConflict`; altered papers test; 44 signed |
| A5 | Yes | Accounts by client each month by hand; test "changes nothing at the bank but its charge" |
| A6 | Yes | 1,885 bills by hand; every posting is tied on load |
| B1 | Yes | `fits` and its test, first account over included; steps ordered in play |
| B2 | Yes | `work`, overload and idle tests; example |
| B3 | Yes | Conversion tests; 34 slips in my ten years |
| B4 | Yes | Test with and without the line and with and without clients; own random streams 8 to 12 |
| C1 | Yes | Credit by hand in the outage of month 82 (44 hours, 35%); odds of a repeat at 11 and 12 months by hand (finding 1) |
| C2 | Yes | Test with both outages in one month |
| C3 | Yes | Both books, settlement, claim, elimination; group by hand with and without a claim standing |
| C4 | Yes | Margin from the ledger, 119 months (finding 1) |
| C5 | Yes | `edge.mts`; tests of downturn, failure, fee |
| C6 | Yes | `servicesView.largest` and its test |
| D1 | Yes | Config, strict schema, register, orders, selectors, example; no screen |
| D2 | Yes | `month/business.ts` order of steps; `safe`, `servicesConflict`; preview |
| D3 | Yes | Build and lift-out tests; buy and partner refused or explained |
| D4 | Yes | Wind-down played to the last dollar, then a second processor |
| D5 | Yes | Four spans, four scopes, two methods on my ten-year save: profit by line equals the statements |
| D6 | Yes | Risk weights in my group sum; `profit.ts` read, capital by line not worked again (p1 did) |
| D7 | Yes | Five bases by hand; the one miss at the usual price (251,877 against 250,000) is kept and explained |
| D8 | Yes | `handedTo`, `decide`; my switches by area, by style, there and back (finding 3) |
| D9 | Yes | `along.mts`, `pend.mts`; nothing drawn. The browser's own worker not run |
| D10 | Yes | Loads monthly or half-yearly over ten years; altered saves on GitHub |
| E1 | Yes | Search of the new files; every invariant on in every game |
| E2 | Yes | No account added; pinned games hold on GitHub; line without an agreement tested |
| E3 | Yes | Two version lines and nothing else in existing tests |
| E4 | Yes | STATUS open items 84 to 95 and the handoff. Text still being finished |
| E5 | Yes | No new hard gate; restart rule lifted for this line only and told to the owner |
| E6 | After this verdict | The coordinator's: W13, chain, commit |

The faults in `lessons.md`: I looked for each here, and found those of notes 22 to 25 mended, but for the untested rules of finding 1.

## Not covered
My supplied-data games were started through the tests' own bench, which keeps examiners' findings away: no supervisory hold came in them (its test was read). Nine of my 24 broken rules: the runs met the clock. My first run of them was cut off with one change left in the copy (a forecast packet that keeps all its history); the later runs carried it. It changes no verdict: the files that passed passed with it too. The copy, `v1/copy`, is still altered and may go. Offices in more than two counties. The browser and its worker. W13 and the budgets. A new launch beyond year 10 (p1's; I read its test). The bank's own failure (p2 played it). Regulation W's limits by hand (p1 did).

**PASS**
