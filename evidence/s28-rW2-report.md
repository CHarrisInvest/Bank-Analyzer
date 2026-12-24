# Stage 28 — whole-stage review rW2 (config, catalog, tests, tools, records): FAIL

One blocking finding, in the records (F1). It needs text only: no code, config, test or pin is wrong in what I reviewed.
Candidate: uncommitted tree over 5baa4604. The 72 changed and new files had the same hashes when I began and after my last run (`rW2/tree-start.sha256`). Nothing in the repository was edited.
Everything ran in `rW2/tree`, a copy of the source with its own offline install. No link under the main `denovo/node_modules` points into the scratch folder.
Order: checklist, specs, diffs, config, tests and tools first. The builders' handoffs, earlier reports and `c1-example.json` were opened after that pass.

## Findings

**F1. BLOCKING. The README and the log leave out the fully allocated result of the study, which checklist C4 requires there.**
`denovo/README.md:7979` (table "Desk's own costs"); log entry of 24 December, row "Municipal study, desk's own costs"; STATUS item 32.
C4: "Break-even and sustained payback, **fully allocated** … Study in CLI and README". 9.P1: "independently bracket fully allocated contribution". The CLI has the figures; the records give own costs only, and nothing says a worse basis exists.
The README's one mention of shared costs is that the cases agree with $15,000 and $40,000 a month added.

| Municipal, 486 cases | Own costs (reported) | Shared by revenue, $70,647.76 a month | By risk weight, $68,710.44 |
|---|---:|---:|---:|
| Break even within the team's reach | 246 | 189 | 192 |
| Inside $200M–600M / above | 132 / 114 | 51 / 138 | 54 / 138 |
| Paid back in ten years | 77 | 56 | 56 |
| Below / inside / above 24–84 months | 60 / 16 / 1 | 41 / 11 / 4 | 43 / 9 / 4 |
| Of those, funded | 34 | 24 | 24 |
| Base case at 36 issues, a year (my sum) | −$79,642 | −$927,414 | −$904,167 |

At the base case 62 issues are then needed by revenue and 61 by risk weight, not 39. Stage 26's record called this basis "the result to read" and reported it.
Reproduce: `pnpm sim:run --capital-markets-example`, first entry, `study.sharedByRevenue` and `study.sharedByRiskWeight` (`rW2/ex1.json`).
Fix: add the two columns, or rows, to the README; a line in the log and in STATUS 32; and say that the investment bank's own costs are its whole cost, since a subsidiary is given no shared costs (9.17.9). Lands: before the commit.

**F2. NON-BLOCKING. "Break even within one team's reach" says more than was measured.** `denovo/README.md`, same table.
The count is over the case's own one, two or three bankers: 78, 84 and 84 of the 246. It is also what the team could close, not what the market brings. Enough clients come in 88 of 486 municipal cases and in 123 of 486 of the investment bank (`attainable` in the CLI; `rW2/rw2-scripts/study.mts`).
"486 of 486" reads as if every investment banking case works. Say "within the team's reach" and add the two counts. Lands: with F1.

**F3. NON-BLOCKING. A figure is wrong.** `denovo/README.md`, study section: at $1B the house limit "holds a desk of $30M issues to about 24 a year".
The study's own limit is 20, 16 or 11 a year as 5%, 15% or 35% stay unsold. 24 leaves out the bonds held. The paybacks beside it (13 at $1B, 32 at $5B) are right. Lands: with F1.

**F4. NON-BLOCKING. Row 9.28.4 marks as the owner's something the owner was not asked.** `docs/spec/OWNER_DECISIONS.md`, 9.28.4.
The recorded answer is registration alone, no FINRA membership, no minimum net capital. "It may borrow from the bank and pay out earnings like any subsidiary" is the builder's choice (`a2-handoff.md`, point 4).
Put "Taken by default:" before that sentence, as 9.27.34 does. 9.28.38 agrees with the owner's words. No other row is marked. Lands: with F1.

**F5. NON-BLOCKING. Three statements are true only once the gates have run.** `docs/spec/STATUS.md`: row 28 "Verified locally"; item 8 "Checked in Stage 28"; items 6 and 26 "the W13 medians and GitHub's slowest cases are in its measurements".
W13, the chain and GitHub are still blanks in the README, and GitHub's times cannot be there in the stage's own commit. Items 6 and 26 should say where the GitHub times will be recorded. Lands: coordinator, at the commit.

**F6. NON-BLOCKING. Small wording, `denovo/README.md`.** "Four pinned games" are two games pinned at two dates.
"They cost $1.1M each" is the municipal banker; the investment bank's costs $1.584M.
"At a quarter more a deal" does not hold for the investment bank's shares (a tenth) or advice (nothing). Lands: with F1.

## Checklist, for the files I carry
| Item | Verdict | Basis |
|---|---|---|
| A1–A5 | Pass | Tests read: both entities, last blocked and first effective month, each eligibility side at order and lock, cross-line powers, journal to the cent, RI/HI lines, tax. Hand sums use typed figures, not the engine's functions |
| B1–B5 | Pass | FHC, board veto, standing lost and cured, agreement lapsed, net capital at the cent, twins with and without client deals, five lines in one group |
| C1–C3 | Pass | Dry and busy markets, idle quarters, losses priced coupon by coupon, floor, queue |
| C4 | **Fail** | F1. The study is right: my own sum gives $36,954.40 an issue and −$79,642 a year; coupons and carry as reported |
| D1 | Pass | Strict versioned schemas, registered family and engines, CLI, focused, property and integration tests. No screen |
| D2–D8 | Pass, as tested | Order pairs, saves, packets, forecasts, views and exits have direct tests. The engine itself is the other reviewer's |
| E1 | Pass | Lint 0; no bank name in config; clients are numbers |
| E2 | Pass | Old pins asserted before the new ones, `beforeUnderwriting` innermost in every chain. `pins.ts` equals `supplied-1.log` at both dates, with the old hashes, net income, assets, CET1, month 36 and month 45 |
| E3 | Pass | 38 exit 0, 33 byte for byte; `abl`, `brokerage`, `correspondent`, `ndfi`, `warehouse` add only zero rows (own comparison) |
| E4 | Pass | Five inherited test files changed, compared line by line; nothing weakened, 110 joins the refused versions. The second version assertion was ruled on by the coordinator and is logged (9.28.37) |
| E5–E7 | Pass | No order buys for the desk; 5% test at the cent; no loan is traded |
| F | Pass, F5 | Open items below |

## Config
- Every number equals the frozen ones (`cm-a1.json`, unit B's file at 21:51) except the two `failure` blocks. The other differences are in `source`; its corrected $5.8M, $4.5M, 57% and 65% come out by my sums.
- Each judgment figure has its reason in `source`. Pay, spreads, 1–3% for advice and stress agree with appendix B §§5, 6, 9.1 and 12 §4.6. The advised sizes are read as advice only.

## Records
- Checked against the example: every figure of the worked examples, cycle, loss and exit tables. Against the reports and logs: comparisons, bank-months, mutations, 2,072 clients, $9,202.68, test times. All agree but F1–F3.
- Open items: 30 reproduced in 22 cases (16 on both swaps entities, 6 on syndications); a saved month loads again in the 18 I played on; no other desk re-submits its saved order that way, and no screen gives these orders. 31–34 agree with the code and reports. Each has a reason, a place and a closure.
- Older items and history are kept, no spec requirement changed (20 §2.1 gains one line), 15 links and anchors work, the log entry is 85 lines (Stage 26's was 81). The coordinator's blanks are plainly marked.

## Runs
| Check | Result |
|---|---|
| Vitest, two parts | 3,715 passed of 3,715, none skipped, exit 0 and 0 |
| New tests | 183 cases. Longest 9.3 s with the machine at a load of 8; 12.9 s and 10.0 s in the full run beside other work |
| `pnpm lint`, `pnpm typecheck` (every package) | 0 and 0. A first lint run failed on my own probe scripts, since moved out |
| `--capital-markets-example`, twice | Identical, and equal to `c1-example.json` |
| Playwright, corporate and game | 24 passed |

## Limits
- "Alone" times were taken while other reviewers used the machine. I made no mutations; the earlier reports' were read, not repeated.
- Rules of law were not checked against a source, as the records say. No game on the supplied data, W13 or chain.
