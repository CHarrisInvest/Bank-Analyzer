# Review of the three repairs (items 155, 156, 157), base 7782041e

**PASS.** No blocking finding. Seven not blocking. The tree is as I got it (sums-first.txt = sums-last.txt).

## What I checked and how
What must be true was written first (`expect.md`), before the hand-offs. In reading the decisions I saw rows 9.36.43 to 48, which are part of the diff, before that.

| Question | Answer | Shown by |
|---|---|---|
| Any cent unowned or twice | None | `life.test.ts`: my own model in whole numbers beside `issueMatchedLoans` and `serviceLedLoan`. 3,000 random lives, 1 to 12 banks, rates 0 to 12%, discounts to 0.5%, with misses, cures, partial write-offs with a note, failures and payoffs. For each bank, cash in less cash out equals what it earned, the discount ends at nothing, the borrower pays rate + 0.25% on what the banks hold, and the agent has exactly the 0.25% |
| One by hand | Right | $4M kept; $2M and $4M placed at 6.45%, $6,000 and $16,400 short. Fee $30,000, passed $22,400. Half month: $16,125 to the banks ($5,375, $10,750), $625 to the agent |
| One from a live game with a partner | Right | Placed $10,260,261.35 at 7.81%, a tenth of a point under the market. Fee $51,301.31, passed $19,553.70 = $9,002.34 + $10,029.19 + $522.17, partner 40% of the rest, $12,699.04 |
| Later sale of the kept piece | Right, by reading and the builder's tests | `led-at-market`, `retained-service`: the first banks have the whole rate, the later holder pays the 0.25%. My own model does not cover it |
| Can the bank pay beyond its fee | No | Each top-up is at most the fee on that part, rounded down, so the sum is under the fee. Two later checks repeat it (finding 2) |
| Is the money tested at full face | Yes | Testing it at worth instead fails `loan-subscriptions` |
| Kept piece's half | Same as an ordinary loan's. Counting what was lent ahead is right: `formLoans` counts it with its sign, and the old `max(0, …)` was the odd one out | By reading; finding 1 for the tests |
| Saves | An altered price, cost or discount is refused, also where I changed every copy I could find (2%, 10%, 50% under face) | My probe, `live.txt`; the builder's test of a save going on the same passes |
| Forecast | Leads nothing, says so, and services what there is by the same code | By reading; `led-at-market` has a forecast leave the game's hash as it was |
| A game with no desk | Same | Both pinned games pass unchanged. The new worth is asked for by `subscribeLoan` alone, `approve` only for a led file, `led-loans.ts` only for led titles. The panel and the backtests are GitHub's |
| Tests loosened | None. Each changed figure is the 0.25% on top, face less the fee, a new field or the version. Two tests were rewritten for a rule that changed, and hold as tightly | Every changed test read against its old form |
| 156 | Rows tie to the cent by both ways of sharing; every caller of `allocate` is a view, study, valuation, preview or forecast report | Test and callers read; letting transactions weigh fails 3 tests |
| 157 | The office's part is the bank's row, by month and year; stands in no total; setup, work, closing, an office then a bank desk in one year, and losses are covered. A bank desk first and then an office is not tested, only read | Tests run; pictures of its page, Performance (200%) and Health looked at |
| Rules | No figure, pin, budget, tolerance or timeout moved; no forbidden function | Diff read |

Run here: types of sim, config and web, and lint of every changed file: clean. 14 test files, 226 tests: pass, both pins among them. Replays read, not run: game 2 led 19 of 23 requests ($6,084 of $199,358 of fees passed on, 0 bad); 2,529 loans led in 111 seeds, 0 bad; game 5, 144 months, 0 bad. Not run here: the whole suite, the browser tests, the examples, the chain, the backtests.

## Findings, none blocking
1. **The desk's own half check has no test that it refuses.** `game/month/lending.ts`, `approve`, `made < lent / 2`. With the check made never to refuse, 12 files (156 tests) pass; with `Math.max(0, pending)` put back, 10 files pass. The half rule itself is tested, through `formLoans`, which is the stricter one whenever the bank's present lenders closed everything. This line binds only where new lenders or partners closed part of the month. *Mend:* a test with lenders just hired, or with a partner's closings, and with a negative `pending`: refused under half, made over it.
2. **The two later checks that no more than the fee is passed on are not tested**, nor is the price at settlement. `businesses/led-settlement.ts` (`expected.sold - expected.cash <= …fee`), `bank/matched-book.ts` (`retainedPrimaries`), `bank/matched-sales.ts` (`f.price === s.price`). Each removed alone: nothing fails. They repeat a rule that is tested where the money is set aside. *Mend:* a delivery priced a cent beyond the fee, refused.
3. **The conversion's fees less what was passed on are not tested.** `businesses/syndication-routes.ts`, `syndicationValuation`: with the gross fee back in `kept`, four files pass. *Mend:* one line in `led-at-market` on `valuation.conversion`.
4. **Business health reckons a working desk's break-even with the whole fee**, whatever it passed on. `businesses/break-even.ts`, `agent`. The launch says so, that page does not. Small in game 2 (3% of fees). *Mend:* the same sentence on the desk's page, or leave it to Phase 12 with item 9.
5. **"The borrower pays both"** (`ui/families/syndications.json`, "What it earns") is not so of a part sold later, as the page's own line on the servicing fee says. *Mend:* "On a part sold later its holder pays the yearly fee."
6. `purse` in `loan-subscriptions.ts` can never bind, since each part is already held to its own fee rounded down. Harmless.
7. An office whose hedge lost would read "brought in −$500 of gains and interest" (`ui/performance.json`, `offices.brought`). Right figure, clumsy words.

## Sentences in the present diff that are untrue or unfinished (for the coordinator)
- STATUS item 155 still holds the word REPLAY-RESULT.
- STATUS "Waiting on the owner": "none of it answered yet" stands over a line that says item 155 was answered, and items 156 and 157 are still asked there. Items 156 and 157 above read as unmended.
- OWNER_DECISIONS has no row for 156 or 157, and 9.34.49 still says every company weighs by its people and work, hosted accounts included.
- `phase_9_acceptance.md` findings 1 to 3 still say "None is mended".

# Second look: the mends and the documents

**PASS.** Nothing blocking. One sentence to make exact, below.

## The mends
Both `round2.patch` files applied cleanly; my copy then holds the same code as the main tree (only README differs, which I read there). It is as the patches left it.

| Finding | Mend | Held by |
|---|---|---|
| 1 half check | A partner's closings beside the bank's own, and loans made ahead | The check made never to refuse, `max(0, pending)` put back, and the old whole-piece rule: each now fails `led-at-market` |
| 2 later fee and price checks | A delivery one cent over the fee refused at each | Each of the three checks removed alone now fails |
| 3 conversion | Fees less what was passed on, on a built desk | The gross fee put back in `kept` fails |
| 4, 5 words | The break-even counts the whole fee; the later holder pays the yearly fee | Read; true. The desk's page does show a break-even |
| 6 `purse` | Taken out | It could never bind: 3 million random splits, none. So no result moves. A part paid beyond its own fee still fails `loan-subscriptions` |
| 7 a losing office | "its work lost …" | New test, to the cent on both sides of nothing |
| Bank desk first, then the office | Now tested | `office-work.test.ts`: the two are over a year apart |

Run here: 34 tests in the four related files and 52 in six web and config files pass; types of sim, config and web, and lint of the changed files: clean. I did not put breaks into the new office tests.

## The documents
Checked against the logs: game 2 (19 of 23, $76.8M, $39.9M placed, $199,358, $6,084, $20.0M alone, $2.84M lost, $0.57M of income, none led before); seeds (134 seeds, 3,020 led, 1,204 short); game 5 ($13.0M to $8.8M, no break-even to 528,047, own costs the same); 11,366 tests in 526 files, 11,391 in 529, 413 browser tests; the two worked examples that moved; the six strategies and three seeds, the same but for the seconds; the processing study's figures. All agree. Decisions 9.36.43 to 54 and the notes on older rows say what the code does and whose choice each was.

**Not blocking**
- `denovo/README.md`, "The three joined": strategies and seeds "the same as at 7782041e". The logs they were set beside are of tree `06977a19`, before the acceptance's last round. Between the two only the correspondent desk's files changed in the engine, so it very likely holds, but it was not measured there. Write "the same as in the acceptance's run 52379085449". The same holds for "as at 7782041e" of the panel's seeds in the next row, if they were set beside the same log.

Not checked: the rows filled in while I read (W13 and the run after the small points), as asked.
