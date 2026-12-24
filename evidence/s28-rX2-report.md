# Stage 28 — whole-stage review rX2 (config, catalog, tests, tools, records, after correction round 2): FAIL

One blocking finding, in the records of the investment bank's study (F1). It needs text and, better, two columns: no engine code, config, test or pin has to change.
Candidate: the uncommitted tree over 5baa4604. All 2,700 files had the same hashes at my start and end (`rX2/repo-start.sha`). Nothing in the repository was edited.
Everything ran in `rX2/tree`, a copy with its own offline install. No link under the main `denovo/node_modules` points into the scratch folder.
Order: checklist, specs, diffs, config, tests and tools, my own study, then `rW2-report.md`, `fix2.md`, `f2-handoff.md` (opened while the suite ran, after F1 was found and before the last checks), then `rW1` and `rC`.

## Findings

**F1. BLOCKING (C4, catalog 32). The records call the investment bank's own-cost result its fully allocated one on the strength of a decision that says the opposite.**
Where: `denovo/README.md:8000`; log `docs/spec/24_…notes.md:13612-13613`; `docs/spec/STATUS.md:743` (item 32); the comment at `denovo/packages/sim/bin/capital-markets.ts:138`.
What they say: "a subsidiary is given none of them (9.17.9, first decided for the broker-dealer of catalog 27)".
What 9.17.9 says (`OWNER_DECISIONS.md:1718`): "Use actual dealer drivers on the bank distribution row for **signed common expense allocations**". The alternative it did *not* take is "**ignore shared support**".
What the engine does for catalog 27 (`businesses/profit.ts:891-894`): the dealer subsidiary's people and activity weigh the bank's shared pools, and its line pays the share.
- Stage 17's record, `README.md:2494-2495`: "$77,884.81 allocated and $2,230.65 overhead". `README.md:2535-2536`: its study uses "$80,115.46 or $78,624.71 monthly shared cost". The Stage 17 log calls it "Fully loaded".
- `cli-base/dealer-example.json`, `profit[0]`, `brokerDealer`: allocated 7,788,481, overhead 223,065 cents. The candidate's output is the same byte for byte.
So the one line cited as the precedent is charged. The investment bank is not (its `health` row shows 0 and 0), nor are the agency and investment adviser subsidiaries in their examples. That treatment may be defended, but it is this stage's own choice, it departs from the group's other broker-dealer, and no row of 9.28.x records it (CLAUDE §8.8). The reader is told it was settled before.
It decides the result. Weighing catalog 32's own drivers in the same pools, as catalog 27's are, over the example's last twelve months (`rX2/ibshare.mts`, `rX2/ib27.py`):

| Investment bank, 486 cases | Own costs, as reported | Shared by revenue, $109,077.66 a month | By risk weight, $103,354.82 |
|---|---:|---:|---:|
| Base case: mandates needed, where the market brings nine | 9 | 14 | 13 |
| Base case, a year | $163,141 earned | $1,145,791 short | $1,077,117 short |
| Break even inside $3M–8M / above | 288 / 198 | 153 / 333 | 153 / 333 |
| Enough clients also come | 123 | 81 | 81 |
| Paid back; sooner / in / later than 24–84 months | 108; 54 / 54 / 0 | 72; 15 / 48 / 9 | 72; 18 / 48 / 6 |
| Funded | 36 | 24 | 24 |

These shares are a small invented bank's, as the municipal ones in the README are. They are my sensitivity, not a figure the CLI prints.
Why blocking: C4 asks for the fully allocated result of both lines, and this is the gap that failed the last review, closed for catalog 32 by a false citation. "Breaks even at nine, inside the band" is the stage's one favourable result. The error came from `rW2` F1 and `fix2.md` point 1, which named 9.17.9; the builder repeated it. Neither read the row.
Fix: in the four places say what is true: the management accounts charge a holding company's subsidiary nothing, but for catalog 27, whose people weigh the pools through the bank's row. Add a 9.28.x row, taken by default, with catalog 27's way as the alternative. Show its effect beside the own-cost column, or say plainly that the investment bank's figure leaves the bank's shared costs out.
Charging it in the engine is not needed for this and would change the engine. Lands: before the commit. Both correction rounds are used, so how it lands is the coordinator's to settle.

**F2. NON-BLOCKING. Half of the trust part of `awaiting` has no test.** `settle.ts`, `receipts: prior.receipts`; `capital-markets-together.test.ts`, "goes on while the bank keeps the servicing rights of a trust it sold".
The test signs in the month after the sale, when the rights stand in `placed`. With `receipts: prior.receipts` removed every test passes. The code is right: I let the same test play four months more, where it passes as written and stops with "Unmatched subsidiary investment or pickup" without that part.
Fix: play a few months between the sale and the order. Lands: with F1, or Stage 34 with STATUS item 35, which reuses `awaiting`.

**F3. NON-BLOCKING. The catalog's clause that only the capital markets family may name a security class has no test.** `businesses/catalog.ts:64`. Letting any family do so passes the business, capital markets and investment bank tests. Each engine's own product list still refuses it. Lands: Stage 34.

## Checklist, for the files I carry
| Item | Verdict | Basis |
|---|---|---|
| A1–A5, B1–B5 | Pass | Tests read: both entities, last blocked and first effective month, each eligibility side at order and lock, journals to the cent, report lines, veto, cures, net capital at the cent, twins with and without client deals |
| C1–C3 | Pass | Dry and busy markets, idle quarters, losses priced by hand, floor and queue |
| C4, catalog 33 | Pass | Every count and base case rebuilt, below |
| C4, catalog 32 | **Fail** | F1. The own-cost figures themselves are right |
| D1 | Pass | Strict versioned schemas, registered engines, CLI, focused, property and integration tests, no screen |
| D2–D8 | Pass, as tested | The engine is the other reviewer's |
| E1 | Pass | Lint 0; no bank's name; clients are numbers |
| E2 | Pass | Old pins asserted before the new; `pins.ts` equals `supplied-1.log` at 24 and 120 months; both Stage 27 hashes, net income, assets, CET1, month 36 and month 45 are in that log |
| E3 | Pass | 38 exit 0; 33 byte for byte; `abl`, `brokerage`, `correspondent`, `ndfi`, `warehouse` add only zero rows (own comparison, `rX2/cmp.py`) |
| E4 | Pass | Five inherited test files compared line by line: old hashes kept under one more `beforeUnderwriting`, 110 joins the refused versions, nothing weakened. No spec requirement changed; 20 §2.1 gains one line |
| E5–E7 | Pass | No order buys for the desk; the 5% test at the cent, and removing 1350 is caught; no loan traded |
| F | Pass | Items 30, 35 and 36 reproduced by me on the base: refused in month 31 on both desks; "Unmatched subsidiary claim or charge"; "…investment or pickup"; month 100 with $1,305,000 owed. Item 32 fails with F1. Older items are kept |

## C4 rebuilt
Three routes agree on every count and base case in the README, the log and STATUS 32: my run of `--capital-markets-example`; `rX2/study.py`, closed annuity prices from the config files with no engine or worksheet code, all 486 × 3 municipal and 486 investment banking cases; and the records.
- Municipal: 246 / 189 / 192 break even, bands 132+114, 51+138, 54+138; 88 / 56 / 56; paid 77 / 56 / 56 (60+16+1, 41+11+4, 43+9+4); funded 34 / 24 / 24; by size as printed; adverse 0. Base 39 / 62 / 61 needed, −$79,641 / −$927,414 / −$904,167.
- Investment bank on its own costs: 486, 288+198, 123, 108 (54+54), 36 all at $30B, base nine and +$163,141.
- Causes: $1,431,000, $2,796, $100,641, about $97,000 and $18,000, $4,550, 6 to 107 months, 27/37/48, 20/16/11, a fifth and a sixth (0.16), $240M against $200M, 35/5/12/6: each comes out.

## Records and config
- Worked examples, loss, cycle and exit tables equal my run. Reviews' and builders' counts equal their reports.
- Owner's rows: 9.28.4 (registration only; borrowing and paying out now marked as a default) and 9.28.38 agree with the owner's words. Nothing else is marked as the owner's.
- 17 links and anchors work. The log entry is 86 lines, Stage 26's 81.
- Config: every value equals `cm-a1.json` and unit B's file (hash `d7c74c3a` found again) but for the two `failure` blocks and `source`. Each judgment figure has its reason. Since unit C both files are unchanged (`af227d2f`, `215327ff`).

## Runs
| Check | Result |
|---|---|
| Vitest, two shards | 1,925 + 1,800 = 3,725 passed, none failed, skipped or pending |
| New tests | 193. Longest 8.6 s in a run of three files with little else on the machine; 10.1 s in the full run beside other work |
| eslint, `pnpm typecheck` (every package) | 0, 0 |
| `--capital-markets-example`, twice | 0 and 0, identical, 22 s |
| Playwright, `corporate` and `game` | 24 passed |
| Breaking lines on purpose (`rX2/mut.py`), mostly round 2's | 13 of 15 caught; the two others are F2 and F3 |

## Limits
Other reviewers used the machine. Law was not checked against a source. No game on the supplied data, W13 or chain. In F1 the shares are the example's small bank's, and only the size, not the direction, depends on that.
