# Review of Unit D, the funding rules (2.3, 2.4, 2.5)

**Verdict: FAIL.** 2.3 and 2.4 are right. 2.5 is a large improvement in played games, but it does not hold a bank to both limits in every state, it is much too tight in a common one, and its newest lines are held by no test.

**Commits.** Reviewed first at `4f8a2bd5` (in `acbc734a`), then at `b3ae8e2b`, merged into my copy as `15deb1f7`. `bank/liquidity.ts`, `bank/funding.ts`, `funding-policy.ts` and `policy.ts` are the same at both, so findings 1, 2 and 3 are of both. Base: `3bb2e063`.
Scripts and outputs: `reviews/d/`. Money in millions of dollars unless said.

## Findings

### 1. Blocks: 21 tests fail at `b3ae8e2b`
Reproduced: 18 in `abl.test.ts` and `abl-corrections.test.ts`, 2 in `limits-held.test.tsx`, 1 in `risk-lines.test.tsx`. (26 at `4f8a2bd5`; the warehouse five pass again.) The four worked examples were not run by me. New.

**Moving them is right, if the assertions move unchanged.** That bank was truly outside its limit. Over 46 months, by my own reckoning, floor 15%:

| Bank (cash kept) | Under the floor: base | `4f8a2bd5` | `b3ae8e2b` | Lowest: base / now | Turned away: base / `4f8a` / now |
|---|---|---|---|---|---|
| Asset-based | **32 of 46** | 0 | 0 | 8.7% / 19.1% | 46.7 / 32.6 / 62.6 |
| Warehouse | 0 | 0 | 0 | 23.6% / 23.6% | 0 / **2.8** / 0 |
| Finance companies | 0 | 0 | 0 | 19.3% / 19.3% | 0 / **4.8** / 0 |

So the asset-based bank is held rightly. The other two were inside every limit and `4f8a2bd5` held them all the same; `b3ae8e2b` puts them back exactly as at the base. None of the three was over its wholesale cap in a way the change caused. Keep one test on the old asset-based bank, saying that it is now held.

### 2. Should mend: the wholesale cap is passed when the bank lends what the rule allows
`bank/liquidity.ts`, the last `hold('wholesale', …)`. It counts `own`, the cash **and the securities the bank could sell**, as money that is not borrowed. The house's waterfall borrows (federal funds, Home Loan Bank) before it sells. The stock the Home Loan Bank requires, 4.5% of an advance, is not counted either.

- One bank, house waterfall: assets 51.7, cash in hand 1.84 over the minimum, securities 18.3, nothing borrowed, floor 18%, cap 1.2%. May lend 17.07. After `fundBank`: wholesale **37.1%** (`lend1.ts`, seed 11, n 1094).
- 1,500 random banks: 147 end over the cap, by 1.5 at the median and 15.2 at most.
- At the shipped limits, month-end states of the asset-based game that invests its cash: month 16 may lend 7.13 and ends at 27.0% against 25%; my search finds 5.85 as the most. Month 15 ends at 26.4%.

Reproduced. The omission is older (the base does it more: 66 of 300 against 29). It is here because the cap is part of 2.5's requirement, and the comment and 26 §1 say limits are never broken. The builder lists it as "found by reading", for the owner. The property test "leaves liquid assets at or over the floor…" shows the cap met only on a model that spends its own money first; the tests that run `fundBank` set the cap to 100%.

### 3. Should mend: borrowed overnight, then repaid out of the liquid assets the rule has just counted
`lendingWithinLimits` and `lendingSources` take what is owed overnight as staying. `fundBank` sets it afresh: with cash to spare it repays it, and liquid assets fall by the whole of it.

- One bank: assets 55.3, liquid 25.0%, 3.61 owed on federal funds lines, 11.78 over its minimum, floor 13%. May lend 6.62. After the month's funding: **6.9%** (`WIND=1`, seed 5, n 171).
- 600 random banks that owe overnight and have had money come back: 51 end under the floor, by up to 3.8.
- In a game at shipped settings (`abltrace.ts`, asset-based, cash invested): month 36 opens owing 19.66 as 21 of notes mature. Capacity is 8.49 and 2.94 is lent. The month ends at **7.4%** against 15%. With nothing lent it would have ended at about 9.5%, so the right answer was nothing.

Reproduced. An older omission that 2.5's test ("lend all, fund, measure") should have met; the tests only use banks that owe nothing overnight. Banks that owe nothing, or whose cash is short, end at or over the floor in every case I tried (0 of 600 with the order unchanged; 5 of 1,500 where the player had changed the order of the waterfall, by up to 1.5).

### 4. Should mend: far too tight where a bank holds securities and little cash. New
Same file, the first `hold('liquidity', …)`. It spends the securities before any borrowing, a dollar of room for each dollar lent. The waterfall borrows first, at the floor's share of a dollar. The second hold already walks the waterfall in its true order; the first then overrides it.

- At the shipped limits (15%, 25%) and the shipped waterfall, every one of the last 14 month ends (44 to 57) of the asset-based game that invests its cash. Month 55: stands at 19.8%, nothing borrowed; may lend **10.28**; lending **34.45** would leave it inside both limits (`states.ts`, `states2.txt`). Month 51: 8.96 against 27.49.
- Random banks at `4f8a2bd5`: 292 of 1,500 could lend more inside every limit, 2.0 at the median, 23.4 at most.
- With the walk alone (cash in hand first, then the draws), the same game turns away 72.0 over 46 months in place of 100.9, with the same single month under the floor. 0 of 300 random banks then pass the floor, and 32 stay tight in place of 66.

It is listed as a default that "would lend somewhat more". It is two to three times as much, and borrowers are told a limit stopped them. The reason in the comment (cash paid out first) holds for cash, not for securities, which are sold later. Findings 2 and 4 are one mistake seen from both sides: walking the same draws for both limits would answer both.

### 5. Should mend: the key lines of 2.5 in the game are held by no test
Each line was broken alone, at `b3ae8e2b`, against ten test files (desk-room, treasury-policies, funding, promised-lines, syndication-funding, enforcement, automation, policies, warehouse, ndfi). **All of these passed:**

| Broken | Where |
|---|---|
| `sources` not passed on, so pledged securities are never charged in a game | `lending-room.ts` |
| `asked` not charged | `month/lending.ts` |
| `cover - committed` left out: undrawn lines covered by nothing | `month/lending.ts` |
| `cover` ignores the wholesale cap; counts cash the floor holds; ignores the month's hold on growth | `lending-room.ts`, three lines |
| The share of pledged securities that counts as liquid | `funding.ts` |
| Securities sold left out of the hold's room; the facility's collateral at cost | `lending-room.ts` (older lines) |

`desk-room.test.ts` does fail when the whole mend is undone (checked). At `4f8a2bd5`, 17 other mutations of 2.3, 2.4 and 2.5 were all caught.

### 6. Should mend: undrawn lines, all taken at once, put the bank under its floor, and this is told nowhere
New in `b3ae8e2b`. The comment in `month/lending.ts` says undrawn lines are "covered by what the bank has over the floor and by its credit lines: it leaves no liquid assets this month". They are not covered by the credit lines: `fundBank` borrows nothing while cash is over the operating minimum, so draws come out of liquid assets first.

Each month end, lend all the room, then draw every line (`draws.ts`, 36 months, floor 15%):

| Desk | Under the floor | Lowest | Over the wholesale cap |
|---|---|---|---|
| Asset-based | 36 of 36 | 11.4% | never |
| Warehouse | 36 of 36 | 5.1% | never |
| Finance companies | 34 of 36 | 5.0% | never |

At `4f8a2bd5` such draws were kept back whole. The bank always has the money, so this is not a failure of cash.

**In play the new part does well.** 36 games with floors set near where the banks stood (1,080 months): under the floor 10 months at both commits, against 224 at the base, and 162 turned away for warehouse and finance desks against 552 at `4f8a2bd5`. All 10 are one finance desk drawing 4.4 a month while nothing was being lent.

I would keep the rule. What is wrong is that the comment is untrue, no default or decision records it, and the player is told only afterwards, by the alert that the limit was passed. Whether promised draws may take a bank under its board's floor belongs on the owner's list.

### 7. Small
- **The words are not always true.** "Lending more would have taken its liquid assets under the least the board allows" (`labels.ts`, `loansTurnedAway`) is also said where bills, draws already asked for or finding 4 held the bank. In the asset-based game it is said in 27 of 46 months, and every one ended 4 points or more over the floor.
- **Draws asked for are charged whole, though the same lines are repaid the same month** (asset-based desk: about 5.16 drawn each month from month 48 to 55 with the balance steady at 3.8). Cautious, but it is why 62.6 is turned away. Worth a row among the defaults.
- **`handoff/unit-d.md` is behind the code:** nothing on `b3ae8e2b`, and its list of neighbours run leaves out the desks, which is how 26 failures were missed.

## Older faults, for the owner's list
1. The Home Loan Bank's stock is not netted from what may be lent where no limit holds. A bank that lends it all sells up to 0.8 of brokered certificates or goes to the window (7 of 300 now, 25 at the base).
2. Funding screen, "What the bank could lend this month and still pay its way" (`funding-views.ts`): ignores the board's limits even where they bind. Read, not run.
3. The player's own queued advances and certificates are not taken from the rule's allowance (the builder's; I agree, by reading).

## Checked and sound
- **2.3.** My own day-by-day sum against `survivalShortfall`: 520,000 cases, no difference over a cent. They include part days, targets past the scenario, no outflow, sources under nothing. Never less for a longer target. The verdict matches `survivalDays` (the unit's property test).
- **2.4.** 200,000 cases: both orders, steps off, three lot sizes, allowances infinite, nothing and under nothing. Never over the allowance or a source's own limit; never short while a whole lot of room was left. No other reader of `advanceRoom` or `certificateRoom` relied on the old meaning.
- **Games that meet a limit** (64 banks, 36 months each, Policy and Delegated). Policy banks at a cap of 25%: under the floor 14 to 35 months of 36 at the base, never now. At a cap of 4%: over it 2 to 23 months at the base, never now. Lending no longer swings from all to nothing. These banks hold cash, so the first hold is exact for them. They earn a little less in most of these games.
- **Save, load, packet, a further month, checks on and off:** 4 banks over 48 months, and at `b3ae8e2b` the three desks over 24 (checks on) as well: no difference at either commit.
- **Forecast against game, six months on, same 4 banks:** loans within 2% where the limit held; assets within 0.2%.
- **No limit met:** the same loans, assets and net income to the cent over 48 months. Both pins pass on GitHub at `4f8a2bd5`, by your word.
- **Work done.** `moneyToLend` reckons collateral once, where the base did it twice under a hold on growth. It walks the waterfall twice, not once, which is light. `cover` adds one piece of arithmetic. A forecast takes the same path.
- **Other callers.** `ownLoanFunds` borrows nothing and is unchanged; `covers` and the community desk read what they did.
- **Inherited tests changed by the unit:** the $5M, month 30, "by hand" and municipal bond changes are each justified.

## Not checked
Timing (as asked); the whole suite, calibrations and browser tests; the four worked examples; the pins at `b3ae8e2b`; client banks' and SBA desks at their limits; a leasing desk beside undrawn lines; the emergency facility in a played game.

My worktrees `r5-before`, `r5-var` and `r5-log` are left in the scratchpad. `r5-var` holds my experiment. Nothing was committed to a branch or pushed.
