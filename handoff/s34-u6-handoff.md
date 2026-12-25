# Stage 34, unit U6. Handoff

Branch `claude/phase-9-stage-34-costs`; measured from 3f4ddab.

## 1. Two points of capital (for the early review)

| | Commit |
|---|---|
| (a) tangible equity ratio | ca1bb77 |
| (b) the allowance of owned companies in Tier 2 | the next one, "1b" |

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

### Who reads the ratios
All read the stored position, so all follow: the critical category and its alerts, the failure clock, the examiners' and the findings' figure with every mark, depositors' view of a run, the performance and securities screens. Capital that grows by (b) reaches the total ratio, the buffer, payouts, lending limits, limits on affiliates, the 15% for community investments and growth room. No reader works out a tangible ratio of its own but `supportNeed`, mended.

### Defaults, with the other course
1. (a) uses the same sum as the leverage ratio: debts and the allowance on the companies' loans. *Other:* debts alone, as a consolidated balance sheet is after its allowance; the difference is the "set aside" column.
2. (b) in the group takes in the holding company's own companies too: at that level they are all the group's. *Other:* the bank's alone.
3. (b) in the group weighs the companies' loans before their allowance, as the owner's "same rule" has it at the bank. So the group's risk-weighted assets rise by that allowance; part 1 left them after it. *Other:* Tier 2 rises and the assets do not, which counts the allowance twice in the ratio's favor.
4. A reserve on promises not yet drawn (2345) stays out, as the bank's own does.
5. Left alone: the base the FDIC's premium is charged on, and the size tests of the community bank framework, read the bank's own assets. Not named by the owner.

### Checks
- New: `owned-company-tangible.test.ts` (8), `owned-company-tier2.test.ts` (11), each figure worked from both ledgers.
- 39 files of capital, the group, companies, saves and supervision: the only failures are those of the base, at the same figures: `save.test` (df0a…b559 expected, f0ce…f78f got), `economy-game.test` (443c…, c6ac…), `equipment.test` "Batch A through runoff" (25,177,894 expected, 25,050,839 got) and `community-readers.test` "credit quality" (nothing with a minus sign, on this machine). All four fail on 3f4ddab in the same way.
- Types and eslint: clean. Nine deliberate errors in `probes/errors.json`: all caught.

### An inherited test changed
| Test | Rule overturned |
|---|---|
| `owned-company-capital.test.ts`, "reaches every limit read off the ratio" | It held the tangible ratio the same with the debts in or out. It now holds tangible equity itself the same |

### Saves
`bank.companyDebts.allowance` and `capital.companyDebts.allowance`, absent where there is none; the group's review capital moves with it. A load works both out again from the ledgers. The save version needs raising (the coordinator's, once for the stage).
