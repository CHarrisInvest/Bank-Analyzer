# Stage 28, whole-stage review rY2 (config, catalog, tests, tools, records, after correction round 3): PASS

No blocking finding. Six non-blocking. Candidate: `side/y`, tree 9c9b9620 over 5baa4604; its 2,701 files had the same hashes at my start and end (`rY2/y-before.sha`). Nothing in it or in the repository was edited.
Mutations, the browser test and my probe ran in `rY2/w`, a copy without `node_modules` and with its own offline install. No link under the main `denovo/node_modules` points into the scratch folder.
Against rX2's candidate only the eight files of `round3-records.diff` differ, so every engine, config and catalog file is the one rX2 and rX1 read.
Order: checklist, specs, diffs, my own study script, citations; then `rX2-report.md`, `fix3-records.md`, `g3-handoff.md`; then the runs.

## The two things this portion failed on
**The missing result: there, and right.** README, log and STATUS 32 give both lines on all three bases. `rY2/c4.py` (config read, months walked one by one, shares of a month as fractions; no engine or example code) gives every figure of the table:

| | Municipal, own / revenue / risk weight | Investment bank, own / would carry by revenue / by risk weight |
|---|---|---|
| Base case: needed; a year | 39 / 62 / 61, team closes 36; −$79,641 / −$927,414 / −$904,167 | 9 / 14 / 13, nine come; +$163,141 / −$1,145,791 / −$1,077,117 |
| Break even; inside + above the band | 246 / 189 / 192; 132+114, 51+138, 54+138 | 486 each; 288+198, 153+333, 153+333 |
| Clients enough too | 88 / 56 / 56 | 123 / 81 / 81 |
| Paid back; sooner + inside + later | 77 / 56 / 56; 60+16+1, 41+11+4, 43+9+4 | 108 / 72 / 72; 54+54+0, 15+48+9, 18+48+6 |
| Money for it; by size | 34 / 24 / 24; as printed | 36 / 24 / 24; all at $30B |
| Base case paid back; adverse paid back | never; 0 | never; 0 |

Causes too: $36,954, $284,793, $1,431,000, $2,796, $100,641, $97,374 and $17,733 for the exemption ("about $97,000", "about $18,000"), $4,550, 6 to 107 months with 57 of 63 under two years, 20 / 16 / 11, a fifth and 0.1585, 35 / 5 / 12 / 6 against 3 / 1.2 / 2.4 / 2.4, 43 wanting money, $4.50M / $7.00M / $6.50M.

**The decision cited for its opposite: corrected.** 9.17.9 says "Use actual dealer drivers on the bank distribution row for signed common expense allocations", and refuses to "ignore shared support". The records now say so, and 9.28.39 takes the other course as this stage's own default.
- "Would carry" is catalog 27's rule. From the raw closes of the example, by hand (`rY2/share.py`): $109,077.66 and $103,354.82; department $70,647.76 and $68,710.44. All equal the engine to the cent.
- The same hand rule on a group that has a real catalog 27 dealer (`bin/capital-markets-group.ts`) gives that dealer's own charge: $58,014.21, and $942.12 or $0.16 of overhead, which is what `allocate` puts on its bank row.
- Beside it the investment bank and the municipal company are charged 0 and 0. So are the adviser, agency and merchant companies in the inherited examples: "no other subsidiary … but catalog 27's" is true.
- README, log, STATUS 32, 9.28.39, the code comment and the example's own sentence all say both halves plainly.

## Findings, all NON-BLOCKING
1. **The records do not say that one sum of shared costs is used at every bank size.** README:7985; log 13610–13620, STATUS:745 and `OWNER_DECISIONS.md:2149` do not say either that it comes from the example.
   The example's bank has about $97M of deposits; its $70,648 and $109,078 a month are put on banks of $1B to $30B. True as written, but an owner reading "at a bank of $10B … $1,145,791 short" would take the share for a $10B bank's. Its size there is not known.
   Fix: "the same sum at every size" in README, "the example's shares" in the other three. Lands: with the coordinator's last text, or Stage 36 with item 32.
2. **The study leaves out issuers that fail, and no shipped record says so.** README:7977 says only "a market that stands still". By my reckoning it is worth about $1,100 a year in the municipal base case and $6,600 in the investment bank's, so no base case changes. Unit C's handoff called it under a tenth of a basis point of par; for company bonds it is about 0.7. Lands: one clause with finding 1.
3. **"Round 3 tests the rest" (log 13629) is not true of this candidate yet.** Taking `receipts: prior.receipts` out of `awaiting` (`settle.ts`) still passes `capital-markets-together.test.ts`. That test is the other builder's. For the coordinator: check that it comes in with the faults, or the sentence is wrong.
4. **Two guards that no test holds.** `config/src/capital-markets.ts:40`, `go<=revenue` in `failure`; `businesses/catalog.ts:495`, the report lines asked of the accounts at registration (the lines themselves are held by the config test and by statements). Both are right. Lands: Stage 34.
5. **README:7991, "there to be done" 36.** For the municipal desk that is what one team closes; 43 eligible clients ask. The text under the table says it. Wording only.
6. **The log entry is 90 lines** where CLAUDE §8.5 asks for about 80 (Stage 26: 81), with three rows still to be filled.

## Every citation opened
Each says what is claimed, unless noted above.
- **Decisions**: 9.17.1–4, 9.17.9, 9.17.17; 9.24.1–25 (no row says whether a note kept is a liquid asset, and 9.28.10 no longer implies one does: it points to `bank/liquidity.ts`, which counts neither); 9.26.1, 9, 18, 25, 29, 41; 9.27.33–35; 9.P1, 9.P1a, c, d; W6–W9, W13; 4.10.1, 5.9.14, 6.1.4–5; 9.28.1–39, one by one, with the code each names (every function named exists; I read those that carry a claim).
- **Owner's words**: 9.28.4, 9.28.38 and the three answers in STATUS match `owner-answers-s28-s29.md` and `owner-approval-overlap.md`. 9.28.4 marks apart what the owner was not asked. "Proceed with round three" is in `fix3-records.md` only; I have no other source for it.
- **Specs**: 12 §1, §3 legend and rows 27, 32, 33, §4.6, §5; 10 §4.3, §§6.3, 7, 14; 17 §2; 20 §2.1 (one line added); 26 §1 ("Player sets targets and guardrails once"); appendix B §5 (A +90, BBB +130, 1.5–3×) and §9.1; 9.P1 rows 28, 34, 36 and the common contract.
- **Config `source` texts**: $500K / $200K / $150K; 57% and 65% of fees; $5.8M and $4.5M; 10,000 issues at half of one percent; the 1% to 3%: each recomputed. Law is stated as from general knowledge, and was not checked.
- **STATUS**: items 31–34, the additions to 6, 8, 13, 26, 28, and the handoff (generators 18 to 22 in `month/parts.ts`, accounts before 2377 and 7187, `awaiting`, `clearingExpiry`, `standingSteps`, `isDealer`). README worked examples, loss, cycle and exit equal my run, amount by amount. 17 links and anchors work.
- **Counts of reviews, random play and mutations** agree with `rA`, `rA2`, `rB`, `rC`, `rW1`, `rW2`, `rX1`, `rX2` and the builders' handoffs. Not timed again: the 11.5 and 12.0 s of item 6.

## Config
Every value equals `cm-a1.json` and unit B's file but for the two `failure` blocks. The investment bank's file hashes to the 23:19 freeze (`22a9c542`) exactly once two later sentences of `source` are put back, so its `failure` figures are the ones frozen before any result. The municipal file is `af227d2f`, the freeze itself.

## Tests
- All five lines `capital-markets-edges.test.ts` guards were broken, one of them two ways: 6 of 6 caught. `wouldShare`, `studied` and the accounts' own charge: 6 of 6. The study and its bands: 5 of 5. Config and catalog: 3 of 5 (finding 4). Logs `rY2/mut-*.log`.
- Five inherited test files changed: each old hash is still asserted, now under `beforeUnderwriting`; 110 joins the refused versions; two version assertions move (9.28.37). Nothing weakened.
- `pins.ts` equals `supplied-1.log` at 24 and 120 months, and so do Stage 27's two hashes without the five accounts, net income, assets, CET1, month 36 and month 45.

## Checklist, for the files I carry
| Item | Verdict | Basis |
|---|---|---|
| A1–A5, B1–B5 | Pass | Config, catalog and authority read; the stage's tests pass; the engine itself is the other reviewer's |
| C1–C3 | Pass | Example's cycle, idle quarters, loss and floor equal the records |
| C4, both lines | **Pass** | Above |
| D1 | Pass | Strict, versioned, registered, CLI, focused tests, no screen |
| D2–D8 | Pass, as tested | |
| E1 | Pass | Lint 0; no forbidden math in the four new engine files; clients are numbers |
| E2 | Pass | Pins above |
| E3 | Pass, from rX2 | The 38 examples were not run again: no file they use has changed |
| E4 | Pass | Above |
| E5–E7 | Pass, as tested | |
| E8 | Pass | 9.28.39 is a default open to the owner; `profit.ts` `allocate` unchanged from the base |
| F | Pass | Items 6, 8, 26 carried with their measurements; 30, 35, 36 not mine |

## Runs
| Check | Result |
|---|---|
| Vitest, two shards side by side, in `side/y` | 1,932 + 1,800 = 3,732 passed in 277 files; none failed, skipped or pending. Longest 16.0 s (`economy-game`); of the stage's 200, 9.1 s |
| eslint; `pnpm typecheck`, every package | 0; 0 |
| `--capital-markets-example`, twice | 0 and 0, identical, 19 s |
| Playwright, `corporate.spec.ts` | 10 passed |

A first start of the suite was ended from outside (SIGTERM, exit 143 on both shards) after 14 minutes with nothing reported. It was started again whole; the figures are the second run's.

## Not done
W13, the chain, any game on the supplied data, law against a source. Other agents used the machine throughout.
