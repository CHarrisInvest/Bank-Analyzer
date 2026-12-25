# Stage 34, unit U6. Handoff

Branch `claude/phase-9-stage-34-costs`; measured from 3f4ddab. Six parts, each its own section: capital (1), common costs (2), early repayment (3), the treasury (4), promises on the lines (4b), the loan market (5); then what they share (6 to 10).

| Part | Commits |
|---|---|
| 1 (a), (b), (c) | ca1bb77, d99c36d, 8fd18af |
| 2, 3 | 4a2c325, ec8b9d8, and older tests in cd45a3f |
| 4 | c1e6bae |
| 4b | 0c7139d |
| 5 | cd45a3f, bef597c |

## 1. Two points of capital (passed its early review; (c) is new since)

| | Commit |
|---|---|
| (a) tangible equity ratio | ca1bb77 |
| (b) the allowance of owned companies in Tier 2 | d99c36d |

### Built
- **(a)** `measuredAssets` in `bank/capital.ts`: the bank's assets at the close plus what its own companies owe others and have set aside on their loans (`companyDebts.owed`, the figure the leverage ratio takes since part 1). The tangible equity ratio, and the same with every mark counted, divide by it. The amount of capital the parent is asked for (`supportNeed`) solves for the same ratio.
- **(b)** `companyAllowance` in `businesses/books.ts`, read from the companies' ledgers. For the bank: the companies it owns, a financial subsidiary left out (it is deducted whole). For the group: every company of the group. It joins the bank's own allowance before the limit of 1.25% is applied, once. In the group, loans are weighed before the companies' allowance, as the bank's are. A trial of a payout, which leaves the companies' books closed, takes the last close's.

### Each apart
Invented banks, `probes/capital-steps.mts`, a year after each line opened. Ledger balances are the same in all three columns, but in the wide-limit row, where a larger lending limit follows the larger capital.

| Line | Owed, $ | Set aside, $ | Tangible ratio: base | +a | Tier 2, $: base and +a | +b | Total ratio: base and +a | +b |
|---|---|---|---|---|---|---|---|---|
| Merchant services | 93,881.55 | 0 | 30.0372% | 30.0039% | 488,660.05 | same | 66.2358% | same |
| Leasing | 30,934.82 | 1,695.00 | 46.9426% | 46.9153% | 233,515.02 | same, limit binds | 134.6237% | same |
| Securitization office | 0 | 0 | 39.7230% | same | 270,065.88 | same | 111.9647% | same |
| Swap office | 0 | 0 | 36.3818% | same | 553,970.22 | same | 55.0223% | same |
| Community development | 1,619.55 | 1,619.55 | 38.4445% | 38.4435% | 276,768.77 | same, limit binds | 108.7533% | same |
| The same, a limit that does not bind | 1,619.55 | 1,619.55 | 38.4410% | 38.4400% | 466,688.40 | 468,310.75 | 109.5399% | 109.5459% |
| A bank with no company | 0 | 0 | 73.2551% | same | 57,839.40 | same | 575.2405% | same |

The invented banks lend to weak borrowers, so their own allowance is over the limit already and (b) shows only with the limit put out of the way. The tests also give each line's bank a small allowance of its own and stand it a cent under, at and over the limit. Only leasing and community development hold loans with an allowance.

### (c), asked for by the early review
The allowance on the companies' loans is out of the assets that both the tangible equity ratio and the leverage ratio divide by, since total assets are after an allowance and the owner's words are what the companies owe. It stays in the risk-weighted assets and in Tier 2. `companyDebts.owed` is now debts alone. A year in, by `capital-steps.mts`:

| Line | Set aside, $ | Tangible: before | After | Leverage: before | After |
|---|---|---|---|---|---|
| Leasing | 1,695.00 | 46.9153% | 46.9168% | 46.8377% | 46.8392% |
| Community development | 1,619.55 | 38.4435% | 38.4445% | 38.4538% | 38.4548% |

The other three lines and a bank with no company: the same. That corporation owes nobody, so its bank's two ratios are what they were before (a).

### Who reads the ratios
All read the stored position, so all follow: the critical category and its alerts, the failure clock, the examiners' and the findings' figure with every mark, depositors' view of a run, the performance and securities screens. Capital that grows by (b) reaches the total ratio, the buffer, payouts, lending limits, limits on affiliates, the 15% for community investments and growth room. No reader works out a tangible ratio of its own but `supportNeed`, mended.

### Defaults, with the other course
1. Both ratios are measured against debts alone, with (c). *Other:* debts and the allowance, as parts 1 of the stage and (a) first had it: against the way total assets count the bank's own loans, and the group's.
2. (b) in the group takes in the holding company's own companies too: at that level they are all the group's. *Other:* the bank's alone.
3. (b) in the group weighs the companies' loans before their allowance, as the owner's "same rule" has it at the bank. So the group's risk-weighted assets rise by that allowance; part 1 left them after it. *Other:* Tier 2 rises and the assets do not, which counts the allowance twice in the ratio's favor.
4. A reserve on promises not yet drawn (2345) stays out, as the bank's own does.
5. Left alone: the base the FDIC's premium is charged on, and the size tests of the community bank framework, read the bank's own assets. Not named by the owner.

### Checks
- New: `owned-company-tangible.test.ts` (10), `owned-company-tier2.test.ts` (11), each figure worked from both ledgers.
- 39 files of capital, the group, companies, saves and supervision: the only failures are those of the base, at the same figures: `save.test` (df0a…b559 expected, f0ce…f78f got), `economy-game.test` (443c…, c6ac…), `equipment.test` "Batch A through runoff" (25,177,894 expected, 25,050,839 got) and `community-readers.test` "credit quality" (nothing with a minus sign, on this machine). All four fail on 3f4ddab in the same way.
- Types and eslint: clean. Nine deliberate errors in `probes/errors.json`: all caught.

### An inherited test changed
| Test | Rule overturned |
|---|---|
| `owned-company-capital.test.ts`, "reaches every limit read off the ratio" | It held the tangible ratio the same with the debts in or out. It now holds tangible equity itself the same |
| The same file, "is weighed whole, month by month" and "the group weighs and counts what it did" | (c): the leverage ratio's assets held the allowance, and `owed` counted it. The hand sums take it out; the months counted are those with a debt or an allowance |

### Saves
`bank.companyDebts.allowance` and `capital.companyDebts.allowance`, absent where there is none; the group's review capital moves with it. A load works both out again from the ledgers. The save version needs raising (the coordinator's, once for the stage).

**To log, from the early review:** the allowance over the 1.25% limit does not come off the risk-weighted assets, for the bank or the group. 10 §2 does not mention it. Inherited, on the strict side. An open item for the owner's source check, Phase 12.

## 2. One rule for common costs (items 32, 39, 52, 61, 75, 89, 95)

### Built
- `allocate` (`businesses/profit.ts`). Every company of the group at work, whoever owns it, weighs each of the bank's pools by its own people and work. The row of its line at the bank carries the share, beside that row's own weight. Where the line has no row at the bank, one is made for the split alone: nothing new is saved. A company at work has people, files, accounts or running costs that month, on its own row or its line's row. One that is closed, handed over or not yet set up carries nothing, though it holds money.
- **A company's own row takes nothing.** Its books, cash, tax and capital do not move. The bank's rows of a pool sum to the pool, by both methods.
- **A processor is not charged twice.** People the bank lends are on the bank's row and weigh once. The company's own people are on its row and weigh once. The charge it pays is income of the bank's row: it stands against the share, and is no part of what is split.
- **Offices for swaps and securitizations.** Their people are now on the company's row, where there was nobody; their deals stay on the bank's row.
- **Readers.** The economics of merchant, leasing and servicing companies read the share, as those of the broker-dealer already did. A servicer's year is counted by its months, not by its rows, which are now two a month. The guidance of the title company says so.
- **Catalog 27 alone in its group: the same to the cent.** Beside other companies at work it bears a little less.

### The studies, printed again: one split
`wouldShare` is gone: the accounts now charge what it said they would, and `commonShare` reads it there. Every figure of the capital markets, investment bank, insurer, community and title studies is the base's own, set side by side field by field: only the name of the basis and its sentence change. Processing had two kinds of basis and has one: the old "would" is what is charged. No band, input or tolerance moved.

| Study | By revenue | By risk weight | Misses |
|---|---|---|---|
| Processing, base case | 251,837 accounts, 1,837 over the band | 238,396 | 12 and 12 of 18 never recover; 12 and 6 above the band |
| The other four | as the base prints them | as the base prints them | all kept |

### Defaults, with the other course
1. A company is **one** user of the platform the bank's desks share, whatever its own systems cost, as the broker-dealer is. *Other:* weighed at its cost in cents, by which one title company would take nearly the whole pool; or not at all, since it runs its own.
2. An indication of what a company might fetch now counts its share, as it does for the bank's own desks and the broker-dealer. The title and insurer examples show large losses where they showed small ones. *Other:* leave the share out, since a buyer would not take it over.
3. The studies a player sees for a new insurer or title company stay on its own costs, and say so.

### Found and left alone
A desk of the bank itself with systems of its own (underwriting, community, trusts, swaps, SBA) weighs the shared platform at its cost in cents beside others at one each, and so takes nearly all of it. Inherited. For Phase 12, or a word from the owner.

## 3. Early repayment (item 65)
- 0.15 is charged on the community desk's **loans** alone; 0.35 for time stays on all it holds. Loans of the bank's own book were already charged only where they repay early, and leases do repay early, so both stay.
- The study follows. Its base case breaks even at $20.85M paid into funds, where it was $21.9M, and is earned back in month 89, not 94. It stays inside its bands; new markets funds stay a tenth of a point under theirs.
- A word for the record of item 52: with common costs its figures move a little by this too; the example prints them.

## 4. The treasury keeps back what is promised (item 62)
- `fallingDue` (`businesses/community.ts`): the draws and installments of the bank's own desk that fall due within a quarter, the time from one draw to the next, and any that waits. The month's rule holds that much in cash beside its target before it buys securities or bills or lends overnight. It borrows nothing for it.
- **Played on the default style.** Seed U6-A, months 27 on, spare cash put away down to the least the bank holds: on the base a draw of $125,000 found no cash in month 52; with the rule none waits. A forecast keeps back the same sum, and a saved packet the same as the game.
- **Default:** one quarter ahead. *Other:* the whole promise, which leaves more idle; or this month's alone, too late, since a month's lending comes before its draws.
- What this left open, a draw that waited though the bank's lines would have paid it, is section 4b.

## 4b. What is promised counts on the bank's credit lines (for an early review; 0c7139d, one test after it)
The owner, 25 December 2026, about 23:22 UTC, in the main chat: "Yes to both as recommended", to "may it borrow on its credit lines to pay it?".

### Built
- **One rule with lending.** What the bank may lend was reckoned inside the lending step. It is now `moneyToLend` (`game/lending-room.ts`), moved and not changed: cash over its least, what it could sell, its lines, the board's limits on liquid assets and wholesale funding, and what a hold on its growth leaves. The lending step and the desk's settlement both ask it.
- **At the settlement**, where cash after bills will not cover the draws and installments due or waiting, what the bank could lend beyond its cash is added, less the same unpaid bills. Each payment is made whole or waits. The month's funding step then borrows for it as for a loan.
- **One room, the promise first.** New loans, new leases and a desk's own purchases have what is left once the month's promises are taken off. Money lent has left the cash by then, so nothing is counted twice.
- **New holdings are paid for in cash alone**, as before.
- **Still short: it waits**, and the event says which it is: the lines have too little room, or the board's limit on liquid assets or on wholesale funding holds.
- A corporation, of the bank or of the holding company, is untouched.

### The case of month 23
Cash after bills was $48,695 under nothing when $250,000 fell due. Before: it waited, and the desk was suspended the month after. Now it is paid in its month. Borrowing at the end is $1,070,983 where it was $820,594: the draw and its interest. No draw waits in the 21 months.

### Saves
`means.lines` on the desk's month, only where cash would not do. A load refuses it on a corporation, at nothing, in part cents, or where no payment needed it, and works the payments out again with it. What a load cannot tell: a figure raised beyond what it was, since no close keeps the bank's lines; it changes nothing that was paid.

### Mended after its review (passed, 25 December 2026)
- Lines were put on record in a month with nothing due whose cash after bills was below nothing. No money moved. They are now asked for, and let into a save, only where something is due.
- The place kept before the bank's own loan purchases (`ownLoanFunds`) had no test. It has one.

### Defaults, with the other course
1. What is promised comes before new loans. *Other:* loans first, by which a promise waits because of a loan made the same month.
2. Bills unpaid are taken off the lines' room too. *Other:* as for loans, which set aside a share of last month's costs before the bills come.
3. Swaps and securitizations settle after the desk. A draw on the lines can leave less cash for them that month, as a month's loans always could. *Other:* settle them first, a change to the order of the month. *Its size, from the review:* with the usual least cash nothing changes (6 seeds of 18 months, the same swap calls missed before and after). With the least cash set to nothing a call can be missed that was met before ($24.86 and $167.40, in two seeds): the desk is suspended and the game goes on.

### Checks
- New: `promised-lines.test.ts` (13): month 23; the room to the cent and a cent under it, in play and on paper; two draws and one room; lines closed, then a waiting draw and the next one paid in one month beside new loans; the board's limit; growth held; the promise before new loans, to the dollar; nothing new on the lines; a forecast and its packet; altered saves.
- Related files: 121, 1,711 tests. 51 fail, each on the coordinator's list for the base and with the same message; no other. The run began a few minutes before the last edits to the new test file alone.
- Ten deliberate errors added, all caught; one got through at first and has the test "is held to what the bank could lend".
- Five plain games end on the base's hashes, and the pinned games of `save.test` and `economy-game.test` give what the base gives. Types and eslint clean.
- Speed was not timed again turn about: with nothing promised the month does the same reckoning as before. The full suite and long play are yours.

## 5. The loan market beside the filings (item 27)
- `bin/loan-market-filings.ts`: by kind of loan and by coupon, what the other banks sold one another and to investors, the price over face, gains and losses apart, by year, beside what they filed as mortgage banking income. Nothing in the game changes. `observeLoanJournal`, a hook for tools, now also hands over the sales as settled, since an investor's purchase leaves no title to count.
- **The long run is yours on GitHub**, from `denovo/packages/sim`: `pnpm exec tsx bin/loan-market-filings.ts --years 10 --seed FAILURES-1` (one year takes 13 seconds here, start included; `--json` for the figures).
- Two years, played here as a trial: $913M sold a year at 1.55% over face, $17.7M gained and $3.5M lost, against $14,731M filed. Business loans under 4% went 9.1% under face. Almost no home loans changed hands. Two years are too few to conclude from.

## 6. Inherited tests changed
| Test | Rule overturned |
|---|---|
| `capital-markets-study`, "what the investment bank would carry" | The accounts charge a company none |
| `title-company-study`, "takes the common costs…" | The same. Its pinned sums are untouched and fail as they do on the base |
| `insurer-study`, "carries none…"; `insurer-guards`, "charges the line…"; `insurer-catastrophe`, "tie by the month…" | The same |
| `data-services-study`, two tests; `data-services-game`, "carries its part…" | The company's own people weighed nothing; five bases are three. One figure set: 251,877 to 251,837, which the base already gives |
| `merchant`, "competes with parent route" (two) | Nothing of the company's line stood at the bank |
| `title-company`, "opens and shuts by whole cents"; `title-company-with-community`, `ties` | The line's result was the company's alone |
| `community-study`, four places | 0.15 on funds and deposits; three figures of the base case set |
| `bin/agency-corrections.ts`, one line | The line's result was the agency's alone |

## 7. Examples that move
Agency, capital markets, community, dealer (its batch, beside other companies), insurer, merchant, processing, title and wealth: each by the common costs of a company, or the 0.15. The other 19 print the same bytes. `--abl-example` stops on the base in the same way.

## 8. Saves and shared files
- Saves: `companyDebts.allowance` (new) and `owed` (debts alone); an office's people on its row of the accounts. Nothing else. The save version is yours to raise once for the stage.
- Shared files, small edits: `bank/bank.ts`, `bank/capital.ts`, `businesses/books.ts`, `corporate/{books,capital,payout,supervision,validation}.ts`, `businesses/{profit,economics,community,selectors}.ts`, `game/month/{treasury,loans,lending,business}.ts`, `businesses/community-{book,validation}.ts`, `game/loop.ts`.

## 9. Checks
- **Tests near the change:** 143 files, 2,206 tests: 18 failed. Fifteen fail on the base in the same way (its list, run 51853320946). The other three were mine, or hid one of the base's, and are mended:
  - `insurer-beside`: an import of mine closed a loop of files, which hid the test's stand-in. No figure was wrong. `companyAllowance` now has a file of its own, `businesses/company-allowance.ts`.
  - `common-costs`, its random mix: my hand sum had no answer where nobody weighs a pool. It has a test of its own now.
  - `agency`: its check in `bin/` counted the agency's own costs alone. It then fails on the base's own pinned figures, as there.
  - After these mends the seven files they touch were run again, not all 143.
- `community-readers`, "credit quality", fails on the base too (nothing with a minus sign).
- **Nothing of this in play:** four games of 24 and 120 months and one of 48 months in the invented counties end on the base's hashes. The pinned games of `save.test` and `economy-game.test` give what the base gives. No hash set again.
- **Deliberate errors:** 38 in `probes/errors.json`, all caught.
- **Random play** (`probes/play.txt`, 22 lines): eight tried here, 8 to 36 months each, none bad. The rest is yours.
- Types and eslint: clean on `packages/sim/src` and the files changed.
- **Speed,** three runs each, turn about, base against now: a month 15.1, 16.2, 14.7 against 15.0, 15.8, 13.6 ms; a forecast's median 149, 127, 136 against 137, 129, 136 ms. No slower.
- Not run here: the whole suite, games on the supplied data but the loan market's trial, calibrations, browser tests.

## 10. What the records need
- STATUS: items 27 (after the long run), 32, 39, 61, 62, 65 and the charge in 52, 75, 89 closed by Stage 34; 95 stays, its price is not touched. New open items: the 1.25% excess, the shared platform's weight.
- OWNER_DECISIONS: 9.28.39, 9.29.47, 9.30.42, 9.31.16 and 9.32.27 replaced by one rule (C5); the defaults of sections 1, 2, 4 and 4b; the owner's word on the lines; the owner's two points of capital.
- README: the studies' paragraphs "What the accounts charge" and the names of the bases; the processing counts; the community base case; the new command.
