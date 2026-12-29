# Plan: the independent review of Phase 9

**Draft, 29 December 2026. Nothing here is begun.** It answers the independent review of `d3b98153` (22 findings, 9 high) and waits for the owner's answers to [five questions](#questions-for-the-owner). Once they are answered, the plan goes into the log (`CLAUDE.md` §8.2) and STATUS points to it.

## In short

- **The review holds up.** Every cited code path was read at the reviewed commit, and each does what the review says. Five findings were also run (1.1, 2.3, 2.5, 3.1, 3.9), and all five failed as described. The other 17 are confirmed by reading alone: their first step is a failing test.
- **Three stages, before Phase 10**, each with one commit, one full review and one chain:
  1. *Orders and saves*: 1.1–1.3, 2.1, 2.2, 3.5, 3.6, 3.9 and the regression gate.
  2. *Recovery and reports*: 3.1–3.4, 3.7, 3.8 and 4.1–4.5.
  3. *Funding rules*: 2.3–2.5. Alone, because these can change the standard game.
- **One coordinating session and five building sessions**, never more than three building at once, run as in [Running a phase](RUNNING_A_PHASE.md).
- **Players of the live site can meet some of these now.** `main` last took `de-novo` on 14 December (Phase 7.5). By reading, that build holds 1.1, 2.1 to 2.5, 3.9, 4.1 to 4.5 and the open question in 3.8. It has none of the consents, companies and business lines behind the others. The game there is not launched and is linked from nowhere, so no separate repair is planned. The mends reach it when `de-novo` next goes to `main`, which should wait for stage 1.

## What checking the review added

| Finding | What was found | What it changes |
|---|---|---|
| 1.1 | 27 of 300 full transfers of a month-old pool left a residue. So about one in eleven, not a rare case | First in line |
| 1.1–1.3 | The web build runs no monthly checks, so it writes a save it cannot read and says “Saved” | A further guard: check the state before saying “Saved” (unit E) |
| 2.5 | `treasury-policies.test.ts` expects the wrong answer ($5M), and the code's comment argues for it: “borrowing to lend leaves them as they are”. It overlooks that total assets grow | The test changes with the rule, and the log says why |
| 3.1 | True sales are short too: the bank loses the residual on the 5% it retains | Both routes are mended and tested |
| 3.6 | Not the trust route alone. Every line's filing fee is quoted at base prices and posted at the month's price level | One function for quote, payment and history, on every line |
| 3.8 | The missing fourth test is a plain omission. Who may enter grace is a regulatory gate (`CLAUDE.md` §2.9) | Question 1 |
| 4.2 | The site is served by GitHub Pages, and nothing in the repository sets the policy that blocks the worker. Players there should not meet it | Medium, not high. Still mended: a save may never wait without limit |

Checked and sound: pools that run off to their last cents, and pools partly sold, leave no residue like that of 1.1 (72 cases).

## The work

Each unit has its own builder and files. No file is shared between units that run at the same time, except where stated.

### Unit A. Securities and trades (stage 1)
`bank/securities-book.ts`, `game/month/treasury.ts`, `TradeTicket.tsx`

| | Mend | Test that fails first |
|---|---|---|
| 1.1 | A full transfer moves the exact original amount and sets the source to zero. The strict check stays | The review's two orders on the shipped data; a part, then the rest; checks on and off; reopen, forecast, play a month |
| 3.9 | Amortize every frozen amount, maturing ones included, whatever the net | Offsetting marks of two terms, tied at every close |
| 2.1 | Sell the named held-to-maturity lots first, then taint what is left. Nothing filled, nothing tainted | $9M available for sale stays; part fills; pledged lots; a second order |
| 2.2 | The ticket prices the queue in order against what is left, and again when an order is removed. At execution a purchase is cut to the cash there, and the player is told. Advances are taken earlier in the month, so buying with borrowed money stays possible by ordering it | Four sales of one lot raise cash once; a sale deleted under a purchase |

### Unit B. Orders and authority (stage 1)
`businesses/lifecycle.ts`, `agreement.ts`, `settle.ts`, `governance/consent.ts`, `corporate/instruments.ts`, `game/month/organization.ts`, filing costs

| | Mend | Test that fails first |
|---|---|---|
| 1.2 | One predicate for “renewed this month, so no other order”, asked by screen, submission, lock and load | Renewal beside restart, runoff, convert and renew, both ways round |
| 1.3 | A consent is found by its exact proposal, not by its kind. Changing a filing withdraws only consents that belong to filings. The proposal is already saved, so no new field is expected | Both orders in both sequences; an unrelated charter filing; withdrawal; settlement |
| 3.5 | The duplicate-setup check applies to setup alone, as for the other lines. Expiry, authority, capital and cash are still checked | Capital at months 25, 26 and 27, and near expiry |
| 3.6 | One rounded total at the month's prices, divided over the rows without losing a cent | Quote, posting and history agree on every line, early and late |

### Unit F. The regression gate (stage 1, after A and B)
Phase 9's order-pair probes were each given one business line's orders, so securities, corporate orders and filings were not paired. The gate adds, in the repository:
- One table of every order the engine accepts, alone and in ordered pairs at each point of a life cycle.
- For each: the real checkpoint and the forecast packet both load at once; both copies play on alike; hashes, ledger, titles, consents and cash by owner agree. With checks on and off.
- A bounded part in the unit tests. The long part runs on GitHub as probes.

It must catch 1.1, 1.2 and 1.3 with their mends taken out. Faults it finds beyond the review go to the owner in one list.

### Unit E. The browser (built beside stage 1, committed in stage 2)
`state/game.ts`, `persist/db.ts`, `engine/client.ts`, `engine/host.ts`, `workers/`, `save/save.ts`, `MarketsMap.tsx`, `Title.tsx`, `Saves.tsx`. One builder, in this order, since most of it meets in `state/game.ts`.

| | Mend | Test that fails first |
|---|---|---|
| New | Check the state before “Saved”. If it fails, keep the last good slot and say so | A state broken on purpose rotates nothing away |
| 4.2 | Compress without a blob worker. Try the browser's own `CompressionStream` first; else a bundled worker, with compression in the engine worker as the fallback. Every wait has a limit | Founding, import and export under `worker-src 'self'`, and with IndexedDB blocked |
| 4.1 | One writer for each game. A second tab may take over or open a separate copy. The slot is looked up again on focus and before switching | Rotation and deletion from a second tab |
| 4.4 | A recovery point for each line of play. Another line's save is offered with its date, never opened unasked. A stopped worker is rebuilt without a reload | A stopped worker; an old slot played on while writes fail; file-only play |
| 4.3 | An error boundary round the map inside the shell, with the list at once and a refresh offered | A missing map file; navigation and export still work |
| 4.5 | Limits on file and decoded size before memory is taken; one compression at a time for each revision | A file too large is refused and the open game is untouched. Whole-browser memory is measured, with item 158 |

### Unit C. Reports and capital (stage 2)
`corporate/reporting.ts`, `history.ts`, `common.ts`, `game/reporting.ts`, `bank/capital.ts`, `capital-views.ts`, `Capital.tsx`. **3.1** touches only `trust-pool.ts` and `securitization.ts`, so an agent of this session takes it alongside.

| | Mend | Test that fails first |
|---|---|---|
| 3.1 | The right to the residual follows ownership, not the par left | Borrowers' interest = servicing + outside coupons + income kept, through runoff, both routes |
| 3.2 | Credit schedules and ratios count the same entities as the loans beneath them, by period | The leasing company's eight months, also after a reload; bank-only figures unchanged |
| 3.3 | Sales of matched loans are investing cash. A new test names every source that posts to cash and fails on one that is not classified | Premium and discount, against the journal |
| 3.4 | One double-leverage figure, read by all three | Companies owned directly and through the bank |
| 3.7 | Gross losses come from the credit flows, not from two journal names | A month with only a recovery, for matched loans and for equipment |
| 3.8 | The fourth test is shown. Grace as question 1 is answered | Each test failing alone |

### Unit D. Funding rules (built beside stage 2, committed in stage 3)
`bank/liquidity.ts`, `game/policy.ts`, `agents/funding-policy.ts`, `game/lending-room.ts`

| | Mend | Test that fails first |
|---|---|---|
| 2.3 | The largest shortfall at any day up to the target | A property: a longer target never asks for less |
| 2.4 | One wholesale allowance, spent by both sources, certificates for survival included | Either order of the waterfall; rounding to lots |
| 2.5 | Liquid assets after lending, over assets after borrowing | The ratio after the draw is at or over the floor, also where the wholesale cap binds |

The Balanced style runs funding by rule, so the opening game may change. The three mends are measured one at a time: pins, profit in the quarter to month 36, ten-year figures, calibrations.

## Who does what, and when

| | Building at once | Stage closed meanwhile |
|---|---|---|
| **Step 0** | The coordinator freezes the answers, turns the findings into failing tests, and measures the base | |
| **Step 1** | Session 1: A · Session 2: B, then F · Session 3: E | Stage 1, once A, B and F are joined |
| **Step 2** | Session 4: C, with one agent for 3.1 · Session 5: D | Stage 2 (E, C), then stage 3 (D) |

- **Coordinator** (a new session on `de-novo`): joins the work, asks for reviews, runs the timed checks, and alone sets pins, raises the rule and save versions and writes the records.
- **Builders**: a machine and a temporary branch each. They run only the tests of what they touch.
- **Reviewers**: fresh agents of the coordinator who built none of it. Two for each of stages 1 and 2, one for stage 3. Findings go back in one batch to the builder; two correction rounds at most, then the owner.
- **Not split further.** 4.1, 4.2 and 4.4 change the same functions, and so do 1.1, 2.1 and 3.9. More agents there would cost more in joining than they save.
- **GitHub** runs the full suites, long play and deliberate errors: 20 jobs at once, so one large run at a time. Speed is measured only by the coordinator, with nothing else running.

**Time.** About 5 to 12 hours of running time, not counting the owner's answers. This is reckoned from Phase 9: reviews took 20 to 105 minutes, corrections 9 to 24, a chain on GitHub about 20. Reviews and stage closes run in line and decide it; more builders would not shorten it.

## What decides whether a stage passes

1. Every finding has a test shown to fail without its mend. The review's own figures are used where it gives them.
2. `pnpm verify` and the six checks on GitHub pass, with exact counts. Node 24, as pinned; this cloud image has 22.
3. **In stages 1 and 2 the pinned standard games do not change.** One that moves is a fault until it is explained to the cent.
4. In stage 3 pins are set again once, after the three measurements. A calibration or the month-36 profit that then misses goes to the owner. No figure is tuned to bring it back.
5. Speed against the commit before (three runs each, in turn). The forecast has little room: it was 163 ms at the final strict chain, where 150 are allowed at acceptance and 225 at a stage.

## Taken by default

These follow `CLAUDE.md` §8.8 and can be overturned.
- **Saves already damaged are not repaired.** No save is kept before the beta (§8.6), and the new rule version refuses older ones anyway.
- A purchase larger than the cash there is cut, not refused.
- A response to a support request and a voluntary contribution may stand in the same month, if the parent can pay for both.
- Findings keep the review's order, but for 3.5, 3.6 and 3.9, which move up because they sit in files stage 1 already changes.

## Questions for the owner

1. **Who may enter the leverage framework's grace period (3.8)?** *Recommended:* a bank must meet all four tests to elect it, and grace is for one that met them and slipped. That is how `10` §4.3 reads. Today a bank that never qualified can elect and be called well capitalized at once. The other course keeps that and only shows the fourth test. It is a hard gate, so it is yours (§2.9), and an existing test changes with it.
2. **May stage 3 change the standard game?** *Recommended:* yes, under rule 4 above. The other course leaves 2.3 to 2.5 for Phase 12's calibration, with the rules known to overstate what the bank can lend.
3. **Does Phase 10 wait for all three stages?** *Recommended:* yes. Mergers will build on consents, transfers, saves and consolidated reports.
4. **May the coordinator start the sessions above, use temporary branches, and open one pull request into `de-novo` for each stage?** The rules of `RUNNING_A_PHASE.md` were approved for Phase 9 alone, and no pull request is opened without your word. *Recommended:* yes, for these three stages only.
5. **Can you supply the review's evidence kit?** It was described but not attached. It holds the shipped-data replay and the five finance tests that fail. Without it the work goes on, and the tests are rebuilt from the text.

## To start

In a new session on `de-novo`, once the questions are answered:

> Read `docs/spec/PHASE_9_REVIEW_PLAN.md` and `docs/spec/RUNNING_A_PHASE.md`. You are the coordinator. My answers: 1 …, 2 …, 3 …, 4 …, 5 …. Do step 0, then start sessions 1 to 3. Close stage 1 and report before closing stage 2.
