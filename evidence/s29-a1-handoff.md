# Unit A handoff — the insurer's company, license, capital and money (Stage 29, ID 31)

Tree: `/home/user/Bank-Analyzer`, nothing committed or staged, nothing re-pinned. Whole-stage design: `s29/design.md`. Config frozen before the first run: `s29/a1-config.sha256`.
(The one edit to the config after it was written, two salaries moved to appendix B §9.1's own figures, was made before anything had been run.)

## Scope done
- **Config**: `businesses/insurer.json`, `config/src/insurer.ts` (strict, versioned; mandate, policy, order), `BankConfig.insurer`, profile `insurer` with a power of its own, eleven accounts right before 1350.
- **A1** Subsidiary of a financial holding company only, refused at the order and at the settlement; agency lines and this one grant each other nothing. Home state only.
- **A2** Plan (2), notice (2), state license (6 months, $25,000), overlapping; 6 turns to open, 3 with a partner. Board consent at launch and each funding. Veto, stale consent, refused license, declined officers, cancel, expiry.
- **A3** Standing, license or minimum lost at a close: suspended. Each cured its own way; only the player's `restart` opens it again. The company's people and costs go on.
- **A4** Risk-based capital from its own ledger, one floor, two warnings with their plan, the player's margin on dividends, the group's deduction on a line of its own.
- **A5** Formed on the parent's cash in one payment; the bank is the same to the cent beside a twin without the company; advances under Regulation W to the cent; policyholders' money is neither pledged nor paid out.
- **E3** Partner, Build, Lift-out, Buy as a proposal. **E1, E2, E8 [A]** register, views, preview, `--insurer-example`, orders in pairs, altered saves, packets.
Save 112, rule 55.

## Interfaces
| For | Where | What to do |
|---|---|---|
| B, C, D | `insurer-capital.ts` `risksOf(c,balances)` | Now cash, dues and recoverables off the ledger. Give it the desk's close of the period for reserves and premiums by line (B), bonds (C) and the hundred-year loss (D); `statutoryAt` and `standingOf` are its only callers. Everything else (bars, dividends, group, accounts, validation, views) follows |
| B | `insurer.ts` `obliged(close)` | True while policies or claims are open. It decides `live`, severance, `completed`, and what a save may say. Now `stock>0`, and `stock` is 0 |
| B | `Close {…,stock,queue}` | `stock` and `queue` are read by `offer` (lifecycle, validation) and may not be renamed. `invalidInsurers` refuses anything but 0 today |
| B | `insurerPolicy`, `insurerOrder` | One instruction an order; add bounds and choices there. `d.policy` is held to the chain of orders, all but `mode` |
| B | `costInsurers` | Posts 8110 and 8390 only. `entity-validation` ties 8390 to `cost-payroll` and `invalidInsurers` ties 8110; use 8396, 8398 for claims and commissions and tie them where the roll is checked |
| B | `terms.insurer.company` | The name an agency's contract may give as its carrier |
| B, C | `INSURANCE` in `insurer-capital.ts` | The eleven codes. The bank and the parent may never hold a balance in one: `invalidInsurers` checks |
| C | `heldForPolicyholders(c,balances)` | Taken off free cash in `settle.ts` `apply`, the entity check of an advance and the distribution ceiling. It counts liabilities only: once reserves are invested or ceded, take off what backs them |
| C | `corporate/capital.ts` | The company's bonds need weights of their own (as `childInventory`), and its AOCI must leave group common where the bank's does |
| D | `homeward`, `discharged` | A discharged insurer sends home all it has; `required` is 0 from the close that completes it |
| D | `PLANS`, `reviewInsurers` | A level crossed downward is told once, after the close |
| B–D | `month/business.ts` | Steps stand after the capital markets desks'; draws: `disasters` 0, `events` 3–7 (none taken yet) |

## Decisions, with the other course
Rows 9.29.1 to 15 of `design.md`. To look at first: 9.29.1 (one floor: the greater of the authorized level and the minimum surplus), 9.29.6 (a lapsed license is refiled the way an agency's is, six months), 9.29.8 (the bank may lend to it), 9.29.13 (no capital goes in while the holding company's standing is lost, as for every subsidiary).

## Assumptions
- Rules are from general knowledge; nothing was fetched. The formula's shape and factors, the action levels and the six months are judgments with their reasons in the config.
- The state's review is the ordinary modeled license review: same odds as an agency's.
- License and plan filings are charged to the bank, as every business filing is; the comparison with a twin starts once the license is granted.
- Statutory surplus is book equity: tax assets are fully reserved, commissions are to be expensed at once.

## Hand calculations, outside the engine
- Risk-based capital (Python `Decimal`): assets $160,000, credit $700,000, reserves $10,600,000, premiums $11,000,000, catastrophe $9,000,000. Squares 314.8756, root 17.744734, half **$8,872,367.22** to the next cent; the engine gives 887,236,722 cents. Two equal risks of $40M ask $28,284,271.25.
- Floor: a hundred-year loss of $10,000,000.00 has an authorized level of exactly $5,000,000, the minimum surplus; a cent less and a cent more on the level are tested, and a company whose close falls on $5,000,000.00 goes on while one at $4,999,999.99 stops.
- A month: $660,000 of officers × 1.32 / 12 = $72,600, with systems and review $128,600; with one team $147,300. The end: 4 × $91,300 + $50,000.
- Dividend: surplus less the month's costs less 2 × $5,000,000 is paid, a cent more is not; $39,771 of tax (27% of the month's $147,300 loss) comes back at the close.

## Tests and exits
| Check | Result |
|---|---|
| New tests | config `insurer` 7; sim `insurer-capital` 17, `insurer-authority` 21, `insurer-guards` 23: all pass on the final code |
| Neighbours named in the orders, with every config test (`a1-near.log`) | 749 passed in 65 files, exit 0 |
| Full Vitest once in two parts (`a1-all-1.log`, `a1-all-2.log`) | 3,842 passed, 2 failed: the golden hashes of `save.test.ts` and `economy-game.test.ts`. One assertion was added to `insurer-authority` afterwards and that file run again |
| Golden hashes of Stage 28 without the eleven accounts (`a1-hash.mts`, `a1-hash.log`) | all four return: c62f3c57eb6ef05e, a6519f3edd973694, babd537e526ea01c, 53a984cba11f6664 |
| eslint on changed files; typecheck of every package | 0; 0 (`a1-types.log`) |
| 39 examples against `cli-base29` (`cli-a/`, `a1-cli-diff.py`) | 39 exit 0; 34 byte for byte; abl, brokerage, correspondent, ndfi and warehouse gain only empty rows of the new accounts and of RI 5.d.(4) |
| Mutations (`a1-mutate.py`, `a1-mut-0..2.log`) | 48 broken lines, all killed in the end. Seven lived at first: five got a test, two were redundant checks and were removed. One earlier kill was a time limit, not a check: that test was split and the line killed again by a test of its own |
| Random play (`a1-play.mts`, logs 1 to 6) | 480 bank-months in six runs, $5M and $100,000 minimums, with and without examiners' and CRA shocks; every invariant, a save and reload each month, a copy with two random instructions played three months on, packets every third or fourth month. No fault. Log 6 is on the final code |

## Expected edits to old tests
Two version lines, `treasury-policies.test.ts` and `syndication-reconciliation.test.ts` (111 → 112). `previous-books.ts` gains `beforeInsurance`. For the re-pin: put `beforeInsurance` innermost in every chain of the two golden tests; `bin/run.ts` already prints "Without insurance accounts".

## Limits
- It writes no policy: `stock`, `queue`, intake and the policy's reach are B's. Until then an insurer only costs money, about $1.8M a year.
- `constraints.capacity` and `intake` are fixed at nothing in the view, with a comment naming B.
- Group capital: the thresholds for servicing rights and timing tax assets are taken before this deduction (9.29.4).
- No timing was measured (W13 is the coordinator's). A game without an insurer does one list check more a tick.
- Pairs of orders in random play are few in each run (17 kinds seen); the frozen pairs are in `insurer-guards`.

## Undone, and for the owner
- Undone in section A and the [A] items of E: nothing. README, STATUS, log and OWNER_DECISIONS text are the coordinator's, from `design.md`.
- **Source check that stays with the owner (O1).** Recalled, not read: the agencies' own explanation of the deduction may measure an insurer's minimum at 200% of the authorized control level, twice what is deducted here. The figure would change in one place (`requiredOf`).
- **Not built, a hard act the spec's row does not name (CLAUDE §2.9):** the state taking over an insurer under a mandatory level (70% of the authorized level). Checklist D2 asks that "run-off or failure of the insurer follows": unit D needs the owner's word, or a reading that insolvency alone ends it.
- **To confirm:** while the holding company's standing is lost, the parent cannot add capital to its insurer, as for every subsidiary (9.29.13). For policyholders' sake it could be allowed.
