# Item 155, way A: checkpoint

Copy: `/tmp/claude-0/s/953809121399/scratchpad/side/synd`. Patch against 7782041e: `/tmp/claude-0/s/953809121399/scratchpad/work/synd/unit.patch` (applied to a fresh tree: the same files).
Design: `/tmp/claude-0/s/953809121399/scratchpad/work/synd/design.md`. Tests changed, old and new: `/tmp/claude-0/s/953809121399/scratchpad/work/synd/changed-tests.md`.

## What is built

1. **Worth** (`loan-bids.ts`, `loanQuote`): a part taken as the loan is made has no discount for resale and no 0.25% off. Only `subscribeLoan` asks for that reading.
2. **Clearing** (`loan-subscriptions.ts`): a bank takes a part worth at least 1 less the fee's rate. It must have the money for the whole part at face. What it is short is paid to it out of the fee, to the nearest cent and never beyond the fee on its part.
3. **Kept piece** (`game/month/lending.ts`): half of it must have closed, as `formLoans` asks of any loan. What was lent ahead of closings now counts against it too (signed `pending`).
4. **Books**: the borrower pays 0.25% on top on parts taken as the loan is made (`led-loans.ts`, and `syndication-book.ts` for the invented panel). A part sold later still pays it out of its interest. A bank's discount comes to it as interest as the loan is repaid. The agent posts `syndications.passed` (Dr 7187, Cr cash); a partner shares what is left.
5. **What the player sees**: a line for what was paid on, the desk's result less it, a sentence in the log, the page's "How it works", the fee's guidance, and the size line at the launch, which now says that its figures take each part to be worth its face.
6. **Versions**: save 120 (a close keeps what was paid on, there only where some was; a led part may stand under face), rule 62 (when a loan is led and what it pays changed outside the config). No migration, no re-pin, no config figure moved.
7. **Records**: OWNER_DECISIONS 9.36.43 to 9.36.48 and notes on 9.26.4, 9.26.5, 9.26.13, 9.27.2; STATUS items 9, 155 and the list for the owner; README under Syndications. **STATUS item 155 holds the word REPLAY-RESULT, to be replaced once the replay is in.** If another unit takes the same decision numbers, renumber. `phase_9_acceptance.md` and the design log are not touched.

## Checked here

| Check | Result |
|---|---|
| `led-at-market.test.ts` (new) and `loan-subscriptions` | 20 of 20 |
| Simulation tests of led, retained, matched, traded and parted loans, both pins, shocks, exits, all syndication files, and all config tests | every one passed on its last run. Some of them ran before the version numbers, the page's new field, the words and a few comments were written, and not again since: the full suite is GitHub's |
| Seven web test files (page, words, accounts, launch) | 1,499 of 1,499 |
| All web tests | **not finished**: stopped at 1,700 s by its limit, with one failure seen (a missing example sentence, since added) |
| Types (sim, config, web), lint of the files touched | clean |
| `--syndications-example` | 50 figures differ, all interest or remittance higher by the 0.25%: month 16 interest 7,474,386 to 7,758,216 and remitted 37,763,085 to 38,046,915; payoff interest 3,288,181 to 3,413,045 and remitted 1,201,862,275 to 1,201,987,139. Study and bands byte for byte |
| `--loan-market-example`, `--capital-markets-example` | byte for byte. The other examples were not run |
| Default game, supplied data, 24 months, `--industry` | the same output and hash as the base (a6683bd91722f854), but for the time |
| `synd-seeds.mts`, seeds 1 to 3 (60 months) and 4 to 23 (120) on invented banks | 491 loans led, 195 with a bank short of face; books reckoned apart each month; **0 bad** |

The two backtests, the calibrations, the browser tests and the rest of the suite were not run here.

## To run on GitHub

`/tmp/claude-0/s/953809121399/scratchpad/work/synd/long.txt`: `synd-game-2` is the one replay (seed ACCEPT-2, 144 months); three lines of more seeds. Scripts to copy to `.github/suite/probes/`: `/tmp/claude-0/s/953809121399/scratchpad/work/synd/probes/synd-game.mts` and `synd-seeds.mts`.
`synd-game.mts` signs the same orders as `lines-game.mts` and also tells each loan led, each made alone though over the hold, and checks the books apart. Tried once for 26 months with the seed TRY: 0 bad, the desk opened in month 22, nothing asked for over the hold yet.

## Defaults taken

9.36.44 to 9.36.48, each with its other course. Worth the owner's eye: **9.36.46**, the net fee is income at once. Strictly, where the others were paid some of the fee, a share of the rest belongs to the piece the bank keeps and would be spread over its life: at most the fee's rate on that piece.

## To know

- A loan at exactly the market's rate can still leave a bank short: for its own posture, and for losses expected over the ordinary. The fee covers half a point. On loans of 2 years that is 0.25 points of rate, on property of about 7.6 years 0.07.
- The study keeps the whole fee, so it is the most a desk earns at the day's rate. Its bands and misses stand.
- I ran the old examples from a second tree that shared my copy's `node_modules`; pnpm reinstalled there from the lockfile. I restored my copy with `pnpm install --offline --frozen-lockfile`. No other copy was touched.

## Left

The replay read and written into STATUS (and beside the study), then READY.

# Round 2: the review's six small findings

Delta alone: `round2.patch`, on top of `unit.patch`. Three files, none under `docs/`. Applied to a fresh tree it gives my copy's files.

| Finding | Mended by |
|---|---|
| 1 Half check | `led-at-market`: a partner sends enough for the whole loan. With 45% of the kept piece closed by the bank's own lenders it is not led and the bank makes it alone; with 55% it is led. With 60% closed and 20% lent ahead (negative `pending`) not led, with 5% led. Lenders just hired are not played: they come to the same line by the other factor |
| 2 Later checks | `led-at-market`: a part a cent beyond the fee is refused by the desk's close and by the title; a delivery whose price says so by the settlement. A fee passed on whole goes through the first two |
| 3 Conversion | `led-at-market`: `fees` and `kept` are the year's fees less what was passed on |
| 4 Break-even | The desk's page, "When a loan is worth less to them": its break-even, there and in Business health, counts the whole fee |
| 5 "The borrower pays both" | Added: on a part the bank sells later, its holder pays the yearly fee |
| 6 `purse` | Taken out. Each part's top-up is its own fee rounded down, so the sum stays within the fee. Seeds 1 to 3 over 60 months give the same totals line as before |

Each check removed alone (`mut2.py`, `mut2.txt`): seven of seven caught, each by its new test, and the source put back (same checksum).
Tests: 11 files, 394 pass (led loans, formation, subscriptions, the desk, its page, words and accounts). Types of sim, config and web, and lint of the changed files: clean. No version, config figure or pin moved. The two new sentences are on the desk's page, so a picture of it changes. The browser tests were not run.
