# Stage 34 design, DRAFT

Before any code or result. `src` is `denovo/packages/sim/src`; lines are of 06e7a26c. (I) marks inference: nobody has run it. Stage 33's correction still changes `bank/material.ts`, `credit/delinquency.ts` and `game/month/credit.ts`; part 1 starts from its final tree.

## Two parts
**Part 1**, the four repairs: early review, landed by itself if Q1 is yes. **Part 2**, the rest, against that commit.

| Unit | What | Needs | Beside |
|---|---|---|---|
| U1 | Reserve, then interest, then construction: three saved steps, one builder | 33's final tree | U2 |
| U2 | Bank's capital and the load check | 32's and 33's trees | U1 |
| — | Early review of U1 and U2 together; landing | both | nothing |
| U3 | The other banks' families, their costs, off switch, save | part 1 | U4, U5, U6 |
| U4 | Orders and faults: signature = settlement, trust mandate, six desks, treasury, tax, restart, cures, exits | part 1 | U3, U5, U6 |
| U5 | Totals, examiners, insurance, rate gap, Pacific places, untested guards | part 1 | U3, U4, U6 |
| U6 | Common costs and the early-repayment charge; five studies printed again | U2 (same file) | U3, U4, U5 |
| U7 | Entry, exit, capacity, people, failure of the other banks | U3 | U4–U6 |
| U8 | Together: fee concentration, loan market, combined shocks, long run, records | all | nothing |

U3 with U7 touch `industry/` and little else, so they suit a second session. U4 and U6 suit one copy each. **Not side by side:** U1's three steps (same functions), U2 and U6 (`profit.ts`), U3 and U7, anything during W13 and the chain. U3 has an early review: it sets how money and saves work.

## Part 1

### Step 1. Reserve
`addLifetimeLosses`: leave `LATE.missed` out of `behind` (`credit/allowance.ts` 173–191), so it goes through the lifetime pass with the paying balance; its odds of 0 are then never read. Both callers follow: the bank (`bank/loan-book.ts` 812) and titles the player holds (`industry/matched-credit.ts` 635).

### Step 2. Interest
Two ways:
- *Recommended, exact:* what is owed is kept. Per cell and late stage, whole cents, for the pool; one field on a named loan. A month adds what the late balance would have earned, half a month at each end, as accrual on average balances does (`loan-kernels.ts` 519). Moving a stage moves its owed interest in proportion; a cure pays it; a charge-off, forgiveness, new terms or foreclosure drops it.
- *Other, no saved field:* pay the average months of each stage (1 ÷ cure rate). Right in total for a pool, wrong for a named loan and when rates move.

Traps:
1. The kept figure must follow every move of `late`: a quarter's roll and maturing balloons (`loan-kernels.ts` 316–350, 431–475), sales, led and SBA parts, workouts, `takeOut`, `trim`. Some 30 files name the stage slots.
2. Stage 27's holders check that a cure is 1, 2 or 3 months by stage (`businesses/led-settlement.ts` 112–114, `industry/retained-parts.ts` 185, `industry/followed-parts.ts` 84, `industry/led-loans.ts` 264). They must take the loan's own sum, or a led cure stops the game.
3. Titles an outside seller services count `caught` by the same 3, 2, 1 (`matched-credit.ts` 217). `follow` needs the same rule, which moves prices offered, and so the loan market a little.
4. Loans kept apart are left out of the pool's sums (`kept` in `delinquency.ts`): the owed interest too, or it is paid twice.
5. A forecast carries the field, or parts from the game.
6. Cards cure whole after one month (`delinquency.ts` 267): nothing should move there.

### Step 3. Construction
`formLoans` sets `lent` and `balance` to the closing amount (`bank/material.ts` 352–440); `originateLoans` lends `useAtClosing` of it (`bank/loan-book.ts` 438–447). Set `balance` to that part and keep the commitment on the record.
**The trap.** A cohort holds loans of three months and one blended drawn share. `drawCommitments` raises the cell and `moveWithCohorts` scales each loan alike. Two equal loans, two months apart: shares 3/12 and 1/12, the cell at 4/24 needs ×6, so they would end at 150% and 50% of their size. A small bank keeps nearly every such loan apart (median $450,000, threshold 0.5% of capital), so there is no pool to hide it in. So named loans draw first, each a twelfth of its own commitment while it pays; the pool draws what is left of the cell's commitment; the cell's share is worked again from both sums.
Also: `SLACK` of 100 cents, the last cent of a commitment, a loan sold or taken out with draws still owed (its undrawn part leaves the cell with it), foreclosure half built, `spare` cash measured on what is lent this month (I).

### Unit 2. Capital
`other` is the bank's assets less what is listed (`bank/capital.ts` 369). An owned company stands in it at worth E, while its cash C and holdings H are listed apart. The right remainder is E + L + A − C − H: L what it owes outsiders, A its allowance. An advance from the bank is already among the bank's assets, so it is not in L. The sum is made where `operatingCash` is (`businesses/books.ts` 251), from the companies' ledgers.
**The trap.** The group starts from the bank's items and adds the difference of the balance sheets (`corporate/capital.ts` 86–101), which already holds L. It must take off what the bank now adds, or `HC-R does not reconcile` stops every group with an owned company.
A financial subsidiary is deducted at its worth, so nothing of it is weighed; worth under nothing is played (9.28.40). With Q5, L and A also join the leverage ratio's average assets, in each month averaged. `leastOther` goes and the plain check returns. The test of item 37 for Treasury's row falls away with it.

### What part 1 should move (I)
| | Standard game | Fixed checks |
|---|---|---|
| 1 Reserve | Allowance about 1% higher, more for two months after a storm: some $30,000–40,000 less income over ten years, a few hundred dollars in the quarter to month 36 | None at risk |
| 2 Interest | Up: some $4,000–8,000 in the quarter to month 36, $0.3–0.7M in ten years, from arrears of 0.5–1.2% a month and cures of 50–60% on $52M growing to $209M of loans. The review's "few hundred dollars" was a small invented bank | Profit by month 36 gains room over $53,288; `operations` slightly better |
| 3 Construction | Nothing: the standard bank offers none | None |
| 4 Capital | Nothing: it owns no company | None |
Other banks: their own books do not change; the loan market's prices do a little, so failures and the industry's hash may move in the last digits. Both replays: nothing.

## Part 2

### The other banks (U3, U7)
```
industry.businesses?: { volume: Float32Array(banks × 5), team: Float32Array(banks × 5), since: Int16Array(banks × 5) }   // absent when off
fees = Σ family (filed income × volume × price level) + residual rate × assets
```
`volume` is 1 at the opening. New `industry/businesses.ts` (seeds, monthly volume, quarterly people, yearly choice) and `config/data/industry/businesses.json`. It takes the place of one line, `industry/month.ts` 778–780, and only in a game (`decide` with `slowing`, as costs do): a replay keeps the filed yield. Costs: the family's part comes out of `costs.yearly` at the opening and is reckoned beside it, so the opening total is the filed one.
Trust: the national list of `nationalAdvisers` and its `replaceYield` become the family itself, so a player's wealth desk takes from the same stock and nothing is replaced twice.
A failed bank: its rows go to the buyer with its costs (`mergeCosts`), or to nothing.
Time and size: five sums a bank a month; under 1% of a month and about 200 KB raw (I).

**What the seeds already say of the five banks.** At the opening they hold 26% of their group's fees. Bank 4152 is nearly all mortgage banking ($604.8M of $609.5M) and pays no dividend. With volume tied to home lending its income stops compounding on its own profits, so the concentration should fall far (I). Banks 1025 and 2851, and a third of 2931, earn "other": that part goes on as today, and says so.

### The group (U4–U6)
- One function judges a batch: every order of the month in settlement order on copies, at the signature. `settle.ts` already trials a batch (539, 613); the signature calls the same trial with the month's bills taken off. It replaces rules line by line only where they agree with it.
- Common costs: `allocate` has one exception, for a dealer (`profit.ts` 949). It becomes the rule: each company's row weighs the pool, its line's row at the bank carries it. Read both from the one split: Stage 32's review found a study adding two splits.
- `homeward` drops its list of lines, keeps its conditions.

## Risks
1. **U3 changes 4,249 banks' earnings in every game.** `failures` and the industry's returns are held to bands, and W8 forbids tuning. Figures are frozen first. If a check fails, stop; the switch lets the group's part land without it.
2. Step 2 reaches Stage 27's settlement, the most checked code there is. The other way is ready if it takes more than a day.
3. Construction draws loan by loan touch a kernel every game uses. Products not drawn in steps must take the old path, bit for bit.
4. Two builders on one tree of long lines: join by hand as Stage 32 was, and ask each line the questions of the other's review.
5. The size. 44 rows in one stage would strain two correction rounds; hence two parts, and five rows moved out.

## Tests by name
Part 1: `reserve-missed` (A1) · `interest-owed` (A2), `interest-holders` (A3), `interest-desks` (A4) · `construction-draws` (A5–A6) · `owned-company-capital` (A7–A8), `owned-company-saves` (A9).
Part 2: `industry-lines` (B1–B3), `-capacity` (B4), `-entry` (B5), `-failure` (B6), `-catalog` (B7), `-off` (B8) · `orders-one-purse` (C1), `trust-renewal`, `desk-policy-by-hand`, `treasury-promised` (C2), `subsidiary-tax-cash`, `office-cured`, `pacific-places` (C3), `group-totals` (C4), `common-costs` (C5), `exits-all-lines` (C6), `owned-company-rates` (C7) · `group-shocks` (D1).
Probes of the kit (`pairs`, `random`, `altered`, `mutate`), with these deliberate errors at least: the old 3, 2, 1; interest paid for a loan kept apart; the blended draw; an advance counted twice; the group not taking off; a family added and not replaced; a residual counted in two families.

## The work, estimated from Stages 29–32 (100 to 240 minutes a build, 60 to 180 a correction)
| | Build | Review and corrections | Landing |
|---|---|---|---|
| Part 1 | U1 4–5 h, U2 1.5–2 h beside it | 3–4 h | 2–3 h |
| Part 2 | U3 4 h then U7 2.5 h; beside them U4 4 h, U5 2.5 h, U6 2.5 h; U8 3 h | 5–7 h | 3 h |
About 10–12 hours for part 1 and 17–21 for part 2, with two sessions; a third or so more with one. The four-economy comparison takes some 45 minutes each time (I, from 330 s for 30 game-years on GitHub) and can run there.
