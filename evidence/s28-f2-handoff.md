# Correction round 2 of 2 — Stage 28

On `/home/user/Bank-Analyzer`, nothing committed or staged. No config figure, inherited test, pin, `CLAUDE.md` or `.claude/` touched. Logs, probes and copies in `s28/f2/`.
Beyond the orders one real fault was found: the game could stop (point E3). It is mended, with tests.

## Records (`rW2-report.md`)
| Point | What changed | Proof |
|---|---|---|
| R1 (F1) | README study section rewritten: municipal table on own costs, shared by revenue and by risk weight (base case, break-evens, bands, paybacks, funded paybacks, by bank size, adverse); a table for the investment bank, and why its own costs are its allocated ones (9.17.9). Log paragraph and rows, STATUS 32 | Run of my own (`final-1.json`); every table row checked by script against it. Second route `f2/second.py`: figures typed, no engine code, all 486 × 3 and 486 cases: same counts, bands, paybacks, funded, base cases |
| CLI | It did not print the allocated base case, nor paybacks by bank size: added `base` and `bySize` to each basis (`inShort`, `tally`). Without those keys the output equals `c1-example.json` | two tests in `capital-markets-study.test.ts` |
| R2 (F2) | "Within what the team could close", said to be the case's own one to three bankers, whether or not clients come. 88 / 56 / 56 and 123 added | See the note below |
| R3 (F3) | 20, 16 or 11 a year | `second.py`; 24 is what comes out if the bonds held are left out |
| R4 (F4) | 9.28.4: borrowing and paying out are "Taken by default, and not put to the owner" | — |
| R6 (F6) | Two pinned games at 24 and 120 months; $1,122,000 and $1,584,000 a banker; what each kind pays in the adverse case | config figures × 1.32 |
| Re-read | STATUS 30 said the swaps office is the holding company's: it is the bank's subsidiary (`authority.json`), corrected. "Every line in one group" is five lines. README's worked examples, cycle, loss and exit tables, owner's rows and pins agree with my run, `supplied-1.log` and the owner's answers. Links checked | — |
| R5 | Not touched, as ordered | — |

**Note on 88.** Both reports call it the cases "the market brings enough clients for". It is clients **and** the bank's limits on capital (`available` is the least of team, demand and room). Clients alone suffice in 105 / 78 / 78. The records say both conditions. For the investment bank the two are the same, 123.

## Engine (`rW1-report.md`)
| Point | What changed | Proof |
|---|---|---|
| E1 renewed agreement | `clearingExpiry` (`capital-markets.ts`); the conversion files with it (`lifecycle.ts`). A renewal signed in the month of the conversion counts too: otherwise that pair would be accepted and lost. `validation.ts`: a converted case's agreement must be the desk's but for the date, never earlier than the desk's, and exact while the order waits | `capital-markets-authority` (department and company, renewed before and in the same month, saves, twins, altered saves, the partner's desk opens with the date), `investment-bank-authority`. Mutations 1–5 killed |
| E1 inherited | Syndications and swaps reproduced on the base (`base-convert.mts`): desk to 120, application refused in month 31. STATUS 30 has the sequence | — |
| E2 four breaks | Tests: House pace (`-guards`), risk weight counted once (`-books`), advance in a month that pays a quarter's tax (`-books`), packet of 36 closes (`-guards`) | Mutations 6–9 killed |
| E3 group test | Finding confirmed: a desk that settles later had no close of the month, so its shares weighed 100%. **Same cause, worse:** the trial threw, and the game stopped, when the later desk or the swaps office owed part of its month's bill, or the bank kept a trust's servicing rights. Mended in the one place that makes the trial: `awaiting` in `settle.ts` gives waiting desks what they held and owe. `childInventory` needs no change | `capital-markets-together`: 300% to half a cent of risk weight; arrears of a company and the swaps office; a trust's rights. All three fail on the old code. Mutations 10–15 killed. Random seed F2-4 stops at month 60 on the old code and plays through on the new |
| E3, looked further | I made the trial run every month in every test that has a holding company (scratch copy): 3,104 of 3,104 sim tests passed, so no other line stops it | `instr.log` |
| E4 | STATUS 13: guidance text repeats config figures | — |

Inherited faults found and left, each reproduced on the base commit and recorded:
- STATUS 35: any entity order stops the game in a group whose swaps office owes, or whose bank keeps a trust's rights (`settleEntities`' own trial). `awaiting` would mend it.
- STATUS 36: a swaps office left owing for years makes saves refuse to load (base: month 100).
Both are safe only because no screen gives these orders before Stage 35.

## Checks on the final code
| Check | Exit |
|---|---|
| eslint `packages`, `apps/web/src`, `tools` (`lint.log`) | 0 |
| `pnpm typecheck`, every package (`types.log`) | 0 |
| Full Vitest, `--shard=1/2` and `2/2` side by side (`full-1.log`, `full-2.log`) | 0 and 0: 3,725 passed of 3,725, none skipped; ten new, the longest 7.0 s with the machine shared |
| Four golden hashes | c62f3c57eb6ef05e, a6519f3edd973694, babd537e526ea01c, 53a984cba11f6664, unchanged; both test files as they were |
| 38 examples against `cli-base` (`cli/`, `cmp.py`) | 38 exit 0; 33 byte for byte; abl, brokerage, correspondent, ndfi, warehouse add only zero rows |
| `--capital-markets-example` twice | 0 and 0, identical |
| Random play (`play/random.mts`, `final-play-*.log`): department, company, investment bank, swaps office; save, reload, packet, twin each month, worker's forecast every third | 240 bank-months, four seeds, no fault. Earlier seeds, before the script stepped round them, met the two inherited faults (35, 36) and nothing else |
| Mutations (`mut.log`, `mut2.log`) | 15 of 15 killed; the unbroken code passes |

My random play gives no entity order while the swaps office owes, because of STATUS 35. Lint and typecheck ran before one line of `capital-markets.ts` was put back to what it was; both were run again after it.
Not run: W13, `pnpm verify`, browser tests, any game on the supplied data.

## Files changed in this round
- Engine: `packages/sim/src/businesses/` `capital-markets.ts`, `lifecycle.ts`, `settle.ts`, `validation.ts`
- Tools: `packages/sim/bin/` `capital-markets.ts`, `capital-markets-study.ts`, `investment-bank.ts`
- Tests (this stage's own): `capital-markets-authority`, `-books`, `-guards`, `-study`, `-together`, `investment-bank-authority`
- Records: `denovo/README.md`, `docs/spec/24_design_decisions_and_realism_notes.md`, `OWNER_DECISIONS.md` (9.28.4, 9.28.30), `STATUS.md` (13, 30, 32, 35, 36, handoff)

For the coordinator: README and log rows still marked for you (result of the next review, W13, chain, CI); rW2's F5; the log entry is 86 lines.
