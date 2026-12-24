# Stage 28, last small repair: READY

On `/home/user/Bank-Analyzer`, nothing committed or staged. Against tree 151e5e55 seven files differ and no other (`f4/ref` is that tree): two engine files, one test, README, log, OWNER_DECISIONS, STATUS. `service-validation.ts` is new to the stage's list of changed files (now 79).
No config figure, inherited test, pin, `CLAUDE.md` or `.claude/` touched. Scripts and logs: `s28/f4/`.

## 1. A saved renewal beside a runoff
`service-validation.ts:137`: `d.merchant.action==='renew'&&b.pending==='runoff'||badOrder(...)`, as approved. Two tests in `desk-orders.test.ts`, beside a runoff and beside a conversion's runoff; both fail without the line. The test of a restart after a renewal and a runoff after a reconciliation passes unchanged.

## 2. The first date
`validation.ts`: the allowance and its comment are gone. The four lines have one rule: the filed date is never before the desk's, and is the desk's exactly while the order waits.
- No save of this build needs the allowance. A partner's date equals the first date under a renewed desk only if the desk renews after its conversion. All three submissions refuse that (`d.exit`; `swaps.ts:55`, `syndications.ts:149`, `securitization.ts:51`), and the case's pending runoff refuses it in the month itself.
- The test that held the allowance now asks for a refusal, at the signing and, where the desk had renewed earlier, again a month on.
- Still open, and now said in STATUS 30 and the comment: a renewal signed in the conversion's own month goes with the desk's order, so once that month is played a save altered to another date loads (`f4/date.mts`). It holds for all four lines and was so before.

F2 of rY1: a desk running off takes no renewal, by a runoff or a conversion, swaps and syndications: one test each.

## 3. Records
| Order | Where |
|---|---|
| "unchanged" | 9.28.39: the rule of who is charged did not change; 9.28.40 changes only what a weight under zero is given |
| Owner's sentence; trusts and merchant by the coordinator's order | STATUS "Phase 9 run" (quoted), log, README round 3 row |
| 9.28.41's citation | STATUS 30 cites it for the refused pair only; log: "the choices made are 9.28.40–41" |
| `desk-orders` in the test command | README; its count is now 36 cases |
| Round 3's counts | Log: 831 bank-months; 12 of 12 and 41 of 41 |
| rY2 1, 2, 5 | README, log, STATUS 32, 9.28.39; label is now "the fewer of those one team can close and those that come" |
| Rest of F2 | STATUS 37 |

**Two figures differ from the order, by my own runs:**
- The shares come of two banks, not one. The municipal one ends its twelve months with $61.3M of deposits, the investment bank's with $96.6M (`f4/size.mts`, which gives the four shares to the cent). The records say $61M and $97M.
- Issuer failures: $1,089 a year (municipal) and $6,504 (investment bank), on what is held at each month's start (`f4/fail.py`, with rY2's `c4.py`). $6,600 seems to be reckoned on par. The records say about $1,100 and $6,500. No base-case count changes.

**One thing added that was not asked:** STATUS 37 also has rY1's F3 (a trust's saved renewal is not checked), because the date check now reads that renewal.

## Checks
| Check | Result |
|---|---|
| New lines and guards broken in a scratch copy (`mutate.py`, `mut.log`) | 6 of 6 caught; unbroken 36 of 36 |
| eslint on the three code files; `pnpm typecheck`, every package | 0; 0 |
| Vitest: desk-orders, merchant, business-service, customer-derivatives, swap-corrections, securitization, trust, entity-books, both pin files | 209 of 209, 10 files |
| Vitest: syndication*, capital-markets*, investment-bank* (config's too) | 393 of 393, 25 files |
| Random play (`random.mts`: u0's, instructions more often), three seeds | 114 bank-months, no fault; save, reload, packet and twin each month |

Random play signed 1 swap, 12 syndication, 14 trust and 10 merchant renewals, and 11 conversions. A swap renewal followed by a conversion is held by `desk-orders`, not by this play.
Not run: the whole suite, the 38 examples, W13, chain, browser tests, any game on the supplied data.

## For the coordinator
- No shipped record names this last repair or the owner's "I approve both". The log's "The result", W13, chain and CI are as they were.
- rY1's, rY2's and rY3's own counts (rY1: 610 bank-months, 8 of 20 breaks caught) are not in the log; they belong with that result.
- Not recorded in the repository: rY2's finding 4, two guards without a test (`config/src/capital-markets.ts:40`, `catalog.ts:495`), for Stage 34.
- The log entry is a few lines longer than before; CLAUDE §8.5 asks for about 80.
