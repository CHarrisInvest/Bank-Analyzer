# Correction round 3, part 1 (records of the study) — READY

On `/home/user/Bank-Analyzer`; nothing committed or staged. No engine line, config figure, inherited test, pin, `CLAUDE.md` or `.claude/` changed (the eight engine files and `capital-markets-together.test.ts` have rX2's hashes; config `af227d2f`, `215327ff`). Scripts and logs: `s28/g3/`.

## What changed
| Order | Change |
|---|---|
| 1 | README study section, log, STATUS 32 and the comment in `sim/bin/capital-markets.ts` no longer give 9.17.9 as the reason. No other place cited it |
| 2 | Row 9.28.39, "Taken by default". `profit.ts` untouched |
| 3 | `wouldShare` in `bin/capital-markets.ts`, used by `bin/investment-bank.ts`. It hands `allocate` the last twelve closes with the line standing where catalog 27's dealer would. The example prints `wouldCarryByRevenue`, `wouldCarryByRiskWeight` and a sentence that the accounts charge nothing. Nothing else in the example moved. The study's municipal desk is the bank's department; the company has no study (said in README) |
| 4 | One table in README, two rows in the log, STATUS 32: both lines, three bases. "With shared costs neither base case breaks even" |
| 5 | Log and README: second whole-stage review, round 3. STATUS "Phase 9 run": the owner's word of 24 December |
| 7 | `test/capital-markets-edges.test.ts` (new, 6 tests): the four lines of rX1 finding 2, and rX2 F3 (`catalog.ts:64`), which had no home. New columns: `capital-markets-study.test.ts` |

## The new figures
| Investment bank | Own | By revenue | By risk weight |
|---|---:|---:|---:|
| A month | none | $109,077.66 | $103,354.82 |
| Base case, needed / come | 9 / 9 | 14 / 9 | 13 / 9 |
| A year | +$163,141 | −$1,145,791 | −$1,077,117 |
| Break even, inside / above | 288 / 198 | 153 / 333 | 153 / 333 |
| Enough clients; paid back; funded | 123; 108; 36 | 81; 72; 24 | 81; 72; 24 |

Three routes agree on every count and base case of both lines: the example; `g3/own.py` (figures typed, one mandate at a time, shares as exact fractions from the raw closes, no engine code); rX2's `ibshare.mts` and `ib27.py`, as reported in `rX2-report.md`. No difference to explain.

## Claims against sources
Every row was opened in this pass.
| Claim | Source | Checked |
|---|---|---|
| 9.17.9 charges catalog 27's line | `OWNER_DECISIONS.md:1718`; `cli-base/dealer-example.json` allocated 7,788,481, overhead 223,065 cents; README 2494 | yes |
| Only the bank's own rows are weighed; one exception | `profit.ts` `allocate`: `units` is entity 1; `drivers` swaps in the dealer for its `referrals.` row | yes. Written "on its own books", because a mortgage office's loans for sale stand on the bank's books and do bear a share |
| Investment bank, company, agency, adviser and merchant company are charged 0 | `ex1.json` `health`; `cli-base` agency, wealth, merchant | yes |
| Every number of the README table, both log rows, STATUS 32 | `g3/check.py` against `own.py` and `ex1.json` | 0 differences |
| 1,431,000; 2,796; 100,641; about 97,000 and 18,000; 4,550; 6 to 107 months; 57 of 63 under two years; 27/37/48; 20/16/11; a fifth; a sixth; 35/5/12/6; $4.50M, $6.50M, $7.00M | `g3/extra.py` and a line of my own for the exemption (97,374; 17,733) | yes |
| 43 more municipal cases want money; $240M against $200M | 77 − 34; four times $60M; 2% of $10B | yes |
| Worked examples, loss, cycle, exit | `ex1.json`, amount by amount (`check.py`; $20,000 and $530,000 are par signed less par sold) | yes |
| Bands and "frozen before any result" | `source` of both config files | yes |
| 9.28.1–38: each citation and location | 12 §§1, 3, 4.6; 10 §14; 17 §2; 20 §2.1; 26 §§1–2; 9.P1; W8; 9.17.2–4; 9.26.41; the owner's two answer files; the code named in each row | three corrected, below |
| Reviews', builders' counts and mutations | `rA`, `rA2`, `rB`, `rC`, `rW1`, `rW2`, `rX1`, `rX2`, `f1`, `f2`, `b1`, `c1`, `i1`, `i2` files | "unit C's 21" was its builder's: corrected |
| Pins, default game | `supplied-1.log`, test files' diff | yes, to the cent |
| Generators 18 to 22; severance; accounts; report lines | `month/parts.ts:219–225`; `staffing.json`, `swaps.ts`; `coa.json` | yes |
| 17 links and anchors, 39 decision rows | `check.py` | yes |

Corrected on the way: 9.28.9 cited 26 §§1–2 for something they do not say; 9.28.10 cited 9.24 for a rule no row of it states (it is in `bank/liquidity.ts`); 9.28.27 read as if revenue bonds paid 40 cents; STATUS 31's list was not complete and now says "among them".

## Checks
| Check | Result |
|---|---|
| eslint, every changed and new file | 0 |
| `pnpm typecheck`, every package | 0 |
| This stage's 16 test files | 200 of 200. One loop of the study test was then lengthened; that file again, 13 of 13, eslint 0 |
| Example, twice | identical, and equal to the first run |
| Lines broken on purpose in a scratch copy, since removed | 12 of 12 caught (`mut1.log`, `mut2.log`) |
| Log entry | 89 lines |

The simulation package's typecheck was run again after that: 0. Not run: the whole suite, the 38 examples (no engine line changed), W13, chain.

## For the coordinator
1. The line "Faults: to be joined by the coordinator" is in the log and in README's round 3 row. The log already says round 3 repairs STATUS 30, 35 and 36 and no longer lists them as left. STATUS 30, 35, 36, the first "Preserve" lines on `awaiting` and the "Open items 30–36" sentence are as they were: close them when the code is joined, or put the log's sentence back.
2. The log says round 3 tests the rest of the surviving mutations. That counts the trust test of the other builder (`receipts: prior.receipts`).
3. rX1 finding 4 (`awaiting` must run before the trusts settle) is recorded nowhere: it belongs with STATUS 35.
4. "To be filled" rows are as before: result of the next review, W13, chain, CI.
