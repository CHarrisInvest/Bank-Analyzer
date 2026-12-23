# Unit A, correction round 1 — READY

All of `fix1.md` is done, plus one more fault of the same kind found in this line (P1). Nothing committed or re-pinned.
Code: `businesses/capital-markets.ts`, `capital-markets-book.ts`, `game/reporting.ts`, `businesses/selectors.ts` (guidance text). Config text: `capital-markets.json`, `authority.json`. Spec: 20 §2.1, one dated line.
New test file: `packages/sim/test/capital-markets-guards.test.ts` (27 tests). "guards" below means that file, "books" and "authority" the other two.

## Findings
| ID | What changed | Test that proves it |
|---|---|---|
| F1 | `acceptable` holds every rule of an order; only `submitUnderwriting` also asks that no instruction is pending. The validator uses `acceptable` | guards, "an order and what is signed after it in the same month": takes, policy, renew, clear × runoff and conversion; policy, renew, clear × restart; both entities. Each: save, load, packet, same forecast, same continuation |
| F1, still refused | A saved order with an altered size, spread, issuer, security, month, desk, renewal or clearance; a take on a suspended desk, with or without a restart | guards, "refuses an order once…" |
| F1, other orders | Capitalize, distribute and advance with each kind of order, signed in either sequence; capitalize while suspended in arrears; an offer to sell. None had the fault | guards, "goes with…", "renews while…" |
| P1 (new) | Once a wound-down department's closes were older than the 36 months a forecast packet carries, `loadForecast` threw for the rest of the game ("does not hold a complete game"). Reproduced at month 50 after a conversion. The ledger tie now skips months the packet does not have, and only in a packet | guards, "goes on forecasting years after…" |
| F2 | 4227 joins the gross-up and 1350 the earning assets; 4228 adds nothing | books, "grosses up its exempt coupons…": coupons from 3.4078% and 3.826%, times 21/79, margin, efficiency and peers' margin by hand. Group and bank apart in "stays off the bank…" |
| N1 | Tests only | table below |
| N2 | See below | guards, "ties each saved field…", "numbers clients…", "takes every client the flow draws…" |
| N4 | `freeCash` applies the liquidity floor only where `mixJudged` | guards, "holds a bank to that floor only once its deposits exceed its equity…" |
| N5 | Guidance and both authority notes say a lift-out brings a team and no clients | authority, "opens a lift-out like a team the bank hires…" (same clients and same hiring month as a build) |
| N6 | Reasons for the $5,000 denomination, the 5, 10 and 15-year maturities and every study point. No figure changed | config test unchanged and passing |

N4 matters in the fixtures: the invented bank has more equity than deposits, so its desk is no longer held to the floor there. It changed no expected figure.

## N1: the 11 survivors, all killed now
| Mutation | Killed by |
|---|---|
| age limit off by one; age limit removed | guards, "sells a third a month for eleven months…" |
| no repayment at par at maturity | guards, "is repaid at par…" |
| one-denomination floor | guards, "sells the last bonds one denomination at a time…" |
| second desk ignores the first's cash | guards, "leaves the second of two desks…" |
| run on the bank; supervisory hold | guards, "signs nothing while depositors run…" |
| subsidiary's inventory limit at settlement (at the cent) | guards, "keeps a subsidiary's unsold bonds within half…" |
| liquidity floor at settlement | guards, "clears what is left rather than fall under…" |
| overnight funding charge | books, "charges the line overnight money…" |
| arrears in the entity view | authority, "suspends a subsidiary that cannot pay its team…" |

31 further mutations of this round's own code (F1, F2, N2, N4, P1) are killed too. Five survived at first and got their tests. Logs: `f1-mut-n1.log`, `f1-mut-2.log`, `f1-mut-3.log`. The last one, on `review`, printed to the console only.

## N2: what is tied now
- **Offers**: size and spread within what the flow can draw at that month's rates, quote step, term, security, tax treatment; only from a desk with a team and not winding down; numbered in turn with none missing.
- **Exactly**: `busy` and every old month's rates against the economy's history; `slots`; `physical` in the last month; `queue`; `review`; the terms in force from order to order; `hire` against the month it was set; a subsidiary's `evidence.cash`.
- **Partly**: older `physical` between the least and most technology allows; the bank's `evidence.cash` to the cash it had at lock; `reason` and `finding` where the close or the one before decides them; `forced` and `failed` only where something was signed.

Not tied, and why:
- Which clients asked and how investors' orders fell (`noise`): seeded draws. They are bounded, not drawn again, as in the other desks.
- The bank's exact `evidence.cash`: the liquidity limit and minimum cash of past months are not kept in a close.
- Why a run, a hold or a failed pro forma stopped a month, whether `forced` was needed, and findings from compliance or incidents: they rest on books and standings of mid-month that no close keeps.
- Rates and `busy` older than the economy's history, or with no economy (some fixtures): `busy` is then checked against the close's own rates, or its range.
- In a packet: months the packet drops, and the bank's capital at past closes.

## Tests of this unit that I edited
The new bounds refuse clients the flow could never send, and the unit's own hand examples used some ($1M issues, spreads of 40 bp and 2%). They now use $1.5M, 52 bp, or a bench whose market pays 2%, with the hand figures worked again.
Two amounts of equity in the authority test and one of cash in the closing test moved with them. Only files this stage created changed, no inherited test. `--capital-markets-example` signs $1.5M at the subsidiary.

## For others
- **N3, for the decision table**: "A dealer subsidiary's advance fee is deducted in full although it carries exempt bonds: 17 §2 disallows a share of book interest expense, and the fee is posted to 8390, not to interest (other course: disallow the exempt share of the fee)."
- **N7, reproduced, `swaps.ts` not changed** (`f1-n7.mts`, `f1-n7.log`), on `customerSwaps` and `swapOffice`: open the desk, submit `swaps` {policy | renew | tickets}, then in the same month `business` runoff or convert. Both are accepted; `load(save(s))` and `loadForecast(forecastPacket(s))` then throw "Invalid customer swap close". Policy or renew, then restart of a suspended desk, does the same. Playing the month clears it (checked for runoff and convert). By reading only, `syndications.ts:155` with `:673` has the same pattern.
- **Left to C**: N8, and cash left in a subsidiary after a runoff. **Integration**: N9.
- **Unit B**: `drawable` accepts `underwriting` only and `REASONS` lists the lock's reasons: both need ID 32's kinds, issues and reasons. `ask` in the bench must offer what the flow can send.

## Runs
| Check | Result |
|---|---|
| eslint `packages`, `apps/web/src`; changed files again at the end | 0 |
| Typecheck, every package; sim again after the last test edit | 0 |
| Reporting, tax, capital, rate-risk, entity, syndication, dealer, treasury-policies, config | 616 passed, exit 0 (`f1-near.log`) |
| Full Vitest on the final code | 3,610 passed, 2 failed: the golden hashes of `save.test.ts` and `economy-game.test.ts` (`f1-all.log`). A first try was cut off by my own ten-minute limit |
| 38 examples against `cli-base` | all exit 0; 33 byte for byte; abl, brokerage, correspondent, ndfi, warehouse equal to `cli-a2`, whose differences were explained there (`cli-f1/`) |
| Four invented pins without the five accounts (`hash-bridge.mts`) | all return |
| Random play (`f1-long.mts`, logs 1 to 3) | 440 bank-months, three seeds, both entities, F1 pairs included. Save, reload and packet every month, and on a copy an order with an instruction after it. No failure after P1 was fixed; P1 was found here |
| Both desks in one game, 40 months (`f1-two.mts`); hiring freeze and technology changes (`f1-tech.mts`) | passed |

Not done: timing (W13), browser tests, any game on the supplied data.
