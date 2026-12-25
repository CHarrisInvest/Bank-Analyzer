# t2: Stage 31 (Title), full review: authority, orders, lifecycle, saves, who decides, tests, the merge
Candidate `side/w31c`, tree 984e4259. Not edited. t1's report not read. Scripts and logs in `s31/t2/` (`run.sh LIMIT SCRIPT ARGS`).

**VERDICT: FAIL.** One BLOCKING finding, F1. It is one line and its mend is tried. Everything else I played is right.

## F1. BLOCKING. An office in one of five Pacific territories breaks the game of a bank with a title company
- **Where.** `packages/sim/src/businesses/title-company.ts:355`: `usual=Object.keys(c.config.states.foreclosure)` is taken for the list of all states. It is read at `:360` (places), `:371` (licenses) and `:385` (states worked in). That table has 54 names. The supplied county data have 59: MP (Northern Marianas), AS, FM, MH and PW are missing, 15 of 3,241 counties.
- **What happens.** `placesOf` (`:88`) writes the territory into the company's places as soon as the bank starts an office there, with a share of 0. `invalidTitleCompanies` then calls the book invalid.
  - With the monthly checks on, the month throws "[corporate.ownership] Invalid title company close".
  - The player's build runs without those checks (`apps/web/src/engine/host.ts:524`, `:535`). The game goes on, and **its save is refused when opened again** ("Invalid title company close"): the game is lost without a word.
- **How reached.** Either order: company at work, then the office; or office first, then the company's setup is paid for. One ordinary order, `offices:[{county,kind}]`.
- **How often.** Every time, in that same month, for such a bank. Rare over all games. It is the natural next step for a bank whose home is Guam, which may own this company. On the supplied data the order is accepted from California and from Guam, for a branch and for a loan office, in Saipan, American Samoa, Pohnpei and Koror.
- **Reproduce.** `run.sh 280 terr.mts`: the three-county fixture with its second state named NV (plays) and MP (stops in the month of the order; or in the month of the commitment). `terr0.mts`: the same bank and office with no title company plays on. `terr2.mts`: the player's build, save refused. `real.mts`: supplied data, order accepted, no month played. I did not play a title company on the supplied data.
- **Mend.** Do not use the foreclosure table as the list of states. In a copy I put "two capital letters" in its place: all four games of `terr.mts` then play, save and load. The save's own check against the bank's counties (`elsewhere`, `save.ts:316`) still proves the places. Needs a test with a territory, both ways round.

## Not blocking
**F2. Eleven rules of the stage that none of its nine test files holds.** I broke 17 lines not in `errors.json` (`mut.json`, `mut2.json`, `mut3.json`); six were caught and eleven passed all nine files. The code is right in each case marked "played". Since F1 needs a correction round, they belong in it, the first three above all, because the checklist names them.
| Rule | Where | Code |
|---|---|---|
| On a given economy no mistake is drawn (D6) | `month/business.ts:113` | right, played (`given.mts`) |
| On a given economy no license answer is drawn (D6) | `month/business.ts:56` | answered without a draw in the one case played |
| Six months before a refused state is asked again (A2) | `title-company.ts:148` | right, played (`refuse.mts`). The test named for it (`title-company-beside`, "takes a refusal") does not hold it: its bank has lost its standing by then, and the order is refused for that |
| A warned bank's longer wait for another state (A2) | `:251` | read only |
| Dividend ceiling leaves out a license fee signed for | `:206` | read only |
| Dividend ceiling leaves out a hire or layoff that falls due | `:204` | nothing wrong in `div.mts`, whose companies are small |
| Dividend ceiling leaves out tax owed | `:211` | right, played (`div.mts`) |
| No terms beside a signed restart or runoff | `:153` | without it nothing wrong follows that I can see: `undoes` catches the harmful ones |
| A save with both kinds of company at work is refused | `:349` | read only |
| A save whose "who decides" nobody chose is refused | `:413` | right, played |
| A change of style that undoes a signed order is refused | `loop.ts:848` | right, played |

**F3. One batch of capital can be signed and come to nothing.** Capital for the title company and the insurer, each within what the holding company has free and together over it ($4.46 million each, $7.43 million free), is accepted and then refused whole at settlement: "Cash reserved or insufficient" (`batch.mts`). `titleOrderBar` (`title-company.ts:227`) looks at one order at a time. It is told, and no money moves. It is the shared rule for batches. Mend, if wanted: add up the capital of the batch at signing.

**F4. Terms signed by hand, then staffing handed to a department head in the same month: the company stays by hand** while the setting says "delegated", until the next change (`life.mts d`). The other way round it is delegated. A test of the stage says this is meant ("Terms signed this month say who decides"), and the lines I read lock their terms the same way. The guidance does not say it.

## The checklist, my part
| Row | Verdict | What I played |
|---|---|---|
| A1 | PASS | With the standing lost: no capital, advance, dividend, restart, new filing, conversion or launch of a title company; terms and runoff only. After it closed, still without the standing: money home to nothing left, a title company refused, a closings company launched, funded, at work, borrowing |
| A2 | **FAIL (F1)** | Otherwise right: filed, granted, refused, wait of six months, renewed; home license ending 1, 2, 3 or 5 months after opening: last working month, stop, new filing, restart |
| A3 | PASS | Stale consent renewed, refused partner filing, wait, third company at work |
| A4 | PASS | Standing lost between signature and settlement for capital, advance, restart and conversion: nothing settles, each is told. Cured, it waits for a restart |
| A5 | PASS | Money refused while the standing is lost, winding down included |
| D3 | PASS | Build, lift-out, partner played; conversions two months before the license ends |
| D4 | PASS | Runoff, conversion, a new company after the old. A bank that fails with a company at work or winding down, in and out of county markets: last month saves and loads (8 games) |
| D5 | PASS | Nine changes of who decides; staff, price and share within the signed bounds. F4 noted |
| D6 | PASS | Forecast and packet agree throughout; nothing drawn on a given economy (F2: untested) |
| D7 | **FAIL (F1)** | A good save is refused. Late, early, doubled, foreign and oversized orders refused, and a refused patch leaves the game's hash as it was |
| E1 | **FAIL (F1)** | The monthly check stops a lawful game |
| E3 | PASS | Only the two save-version lines changed in inherited tests |

**Dividend ceiling (default 21).** 57 months with a ceiling in three games (a partner's office and two companies of one closer, $90,000 to $200,000 paid in). At the ceiling to the cent, alone and beside a random third of eleven other orders, before and after: 515 tries, each settled or its second order refused. A cent more was refused in all 57. Mistakes were switched off, so that nothing unknown came in.

## Play, every month saved, loaded and reckoned
| What | Result |
|---|---|
| Three counties, two states, offices opened, closed, sold, moved, remodelled; save read back after every order too (`mkt.mts`, 6 games of 32 to 40 months or to the time limit) | 0 bad |
| Beside a mortgage desk: channels, limits, purchase orders, runoff, conversion (`mort.mts`, 4 games). No purchase of closed loans went through in them | 0 bad |
| One group with an insurer, a title company, two community development corporations and an agency; standing lost and cured, new title companies (`grp.mts`, 4 games, 170 months) | 0 bad |
| Standing, license, lifecycle by expectations written first (`life.mts`, 81 checks) | 0 bad |

## The merge
Against Stage 30's `side/w30f` only the stage's own files and its places in shared files differ. I read every line it takes out: each stands again with the title company beside it. No line of Stage 30's rules is lost. The main tree has since gained a longer `owned-company-bills.test.ts`, a test only, which the candidate does not carry: keep the main tree's.
GitHub on this exact tree: 4,549 tests passed, examples, 201 play runs and 93 deliberate errors, all passed (`suite-k.log`). None of them has an office in a territory.

## Not covered
Money, tax, capital, reports and the study (t1). A title company on the supplied data. The full table of altered fields again (GitHub's `altered.mts` runs it). Whether other lines misread the five territories. The other-state license fee beside a dividend, and the longer wait of a warned bank, were read and not played.

**FAIL**
