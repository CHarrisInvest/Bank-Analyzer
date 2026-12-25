# Stage 30 [a] handoff: direct and CDC routes, CDFI loans and deposits, the 15% limit

**Built.** Three lines of catalog 37, `communityDesk` (bank), `cdc` (bank subsidiary), `cdcCompany` (holding company), each by Partner, Build or Lift-out, Buy a proposal. No FHC, no license. A desk hears offers (one finite, seeded list a month for the whole group), takes loans to community development funds and deposits at community development banks on the player's order or inside bounds, and carries them to their end: draws, interest, principal, allowance, missed payments, write-down, workout, a failed bank. The 15% limit binds the bank and its own corporation at signature and again at 11a, to the cent. Runoff, conversion to a partner, a sale proposal, renewal, suspension and restart.
**New files.** config `data/businesses/community.json`, `src/community.ts`; sim `businesses/{community,community-book,community-validation,community-view}.ts`, `bin/community.ts`; six test files (77 tests). `pnpm sim:run --community-example`. Design: `s30/design.md` (figures frozen there and in the json before any result, none changed after). Save 113, rule 56.

**One change from the design.** The four accounts (1132, 1476, 4142, 4216) stand just before the insurer's eleven, not between them and 1350: an inherited test (`packages/config/test/insurer.test.ts`) holds the eleven next to 1350.

## Defaults, with the other course
| Taken | Other course |
|---|---|
| Counts at what is carried before any allowance, plus promises; for a CDC of the bank the larger of the bank's money in it (net assets and advance) and its own holdings and promises (M1, M2) | After the allowance; or the investment and the holdings both |
| Over the cap nothing new is taken, even by a CDC with its own cash; money for a CDC that only pays for what it had promised is let through (M3) | Any purchase that leaves the count unmoved |
| A month's new holdings settle all or none; an order is refused whole for cash, capacity or the limit | Take what fits |
| A draw waits whole until its holder has the cash, intake suspended meanwhile, no penalty | Partial draws; a default on the promise |
| A CDC needs cash for the whole promise when it signs; the bank needs it too at lock, and only the first draw at 11a | First draw alone |
| The team leaves at an exit, severance and notice once; what is left is followed for 0.25% a year | Team stays until the last loan is repaid |
| No allowance on deposits; a loss when the bank fails | A few dollars of allowance |
| The bank's house lending limit binds each holding of the bank and its CDC | Legal limit alone |
| Forecasts and given economies: nobody fails, the usual loss is taken monthly, no new offers | Draws |
| Allowance and provision on the shared 1490 and 6110, with their own part tied | Accounts of their own |
| Odds move with the output gap; the month's odds for two years, plain ones after | Flat odds |
| The launch terms carry the board's finding that the work serves the public welfare (`welfare: true`), as other lines carry theirs | Nothing signed |

## Payments, and what happens without the cash
| Payment | Engine | Check and save |
|---|---|---|
| Desk's month (pay, systems, review, following) | Bank pays. A CDC pays from what is over tax already owed and its advance; the rest waits in 2320, intake suspended at the next lock, restart refused | `unpaid` rolls and ties to 2320 |
| Severance and notice at exit | Same path, once | Cost worked again by stage of the desk |
| Draw of a loan | Whole or not at all, bank or CDC; waits, told, nothing new meanwhile | `missed` worked again from the cash recorded |
| New holding | None of the month's are taken: Cash, Funded capital restriction, Public welfare limit or Draws waiting | `failed` and the register worked again; months with a signing must fit the cap |
| A CDC's income tax | Federal first as far as cash goes, the rest waits (as the insurer's) and is paid first when cash comes | New check: paid + waiting = due, and it waits only if the last cent was taken |
| Advance repaid | Reserved: borrowed money never buys, draws or pays | Inherited |
| Distribution | What is promised and tax owed stay | Promises also leave the pledge for an advance |
| Capital in suspension or runoff | Only what bills, tax and draws lack (`wanting`), else refused | Refused at the order |
| In: a failed fund, a failed bank | Written down at the third month, rest a year later; $250k at once, rest after six months | Replayed from the recorded luck |

## Pairs of events
Same month and a month apart, saved, loaded, packeted and continued, invariants on; from the first, second and third month, holding, offers waiting, a draw outstanding, suspended, leaving, left and closed. Orders: policy, stop, delegated, no review, take one, take all, renew, runoff, restart, convert, sale offer, freeze, capitalize (large, small), advance, distribute (small, large), form, commit, relaunch, staffing mode; and those of a second desk. **Slices run here: 8 across the five cases, 63 to 112 accepted and played in each (691 in all), 0 bad.** Those with two desks ran after offers became one list for the group, the six others before it. `cancel` cannot apply to an open desk; it is in the route tests. The rest is in `play.txt`.
| Pair | Outcome |
|---|---|
| Take, then runoff or conversion | Order dropped, nothing taken; draws promised before still paid |
| Take at the bank and capital for the CDC, either order | Counted together; a cent over refuses the second |
| Take and capital fell before 11a | Whole order left out |
| Take while a draw waits | Left out, draw waits |
| Capital or advance and take at a CDC | The CDC buys with what it had; new money is for next month |
| Draw due and distribution | Draw first, promise kept back |
| Failure with draws to come | Promise ends |
| Runoff before anyone is hired | No pay, closes the next month |

## Seams for [b]
- `community.ts`: `holdingsOf(s)` (register: desk, holder, kind, balance, amount, funded), `welfareCount` and `welfareCap` (what counts, and the 15%), `developmentHeld(s)` (cash at work at the bank and its subsidiaries: feed 7.5.10 as amended and the 0 to +3 driver from this one figure; no CRA or satisfaction file is touched), `holderOf` (keep credits to `'bank'`), `publishedCommunity` (what the bank's readers read), `earmarked`, `wanting`.
- Add kinds in `COMMUNITY_KINDS`; `Holding.amount/funded/draws`, `due` and `settle` already pay installments once. New kinds need their branch in `service`, `allowance`, `riskItems`, `runs`, their accounts in `bookCommunity` and in the sums at the end of `invalidCommunity`.
- `accrueReturns` is untouched; `sumAllowance` in `bank/tax.ts` has one more term. No credit exists here.
- Left to [b] by the checklist: sale and conversion values, study and bands (no `study` block in the json yet), B and C.

## Shared files touched (one entry or line each, no line reflowed)
config: `authority.{ts,json}`, `bank.ts`, `index.ts`, `coa.json`; `data-schema/save.ts`; sim `bin/run.ts`, `save/identity.ts`; bank `{bank,capital,catalog,liquidity,rate-positions,tax}.ts`; businesses `{agency-license,books,capital-markets (exports freeCash),catalog,entity-validation,health,lifecycle,profit,selectors,settle,validation}.ts`; corporate `{books,capital,history,reporting,validation}.ts`; game `{assessments,credit-views,loop,reporting,supervision}.ts`, `decisions/index.ts`, `month/{bank,business,parts}.ts`. In 31's way: the chains of `lifecycle`, `settle`, `validation`, `entity-validation` each gained a `community` line of its own.
Tests: `previous-books.ts` gains `beforeCommunity`; the two exact version lines 112 → 113 (`syndication-reconciliation`, `treasury-policies`). No other existing test changed.

## For the records and the re-pin
- `save.test.ts` and `economy-game.test.ts` fail as they stand, on their four pins only: wrap `beforeInsurance(state)` as `beforeInsurance(beforeCommunity(state))` and pin the old value on `beforeCommunity(state)`. Done in an experiment copy: every earlier pin returned, a1724084f4318e47, 5d95e3c5b3f433b7, bbf081638fd178b7 and c26b748352bd86fb among them. New: save e7b58da7d54d31e3 / 94e6e2497d45f6a6, economy 2ae1e3436b17ff92 / 9d59336f258602b6.
- Examples expected to change: none. The ten-year report prints one more line, "Without community development accounts"; its hash moves by the four empty columns.
- Generators `credit` 23 (offers) and 24 (failures) are taken.
- Source checks for the owner: capital and surplus as total capital (the rule as recalled adds allowance left out of Tier 2); whether loans and deposits count to 15% at all; the lower limit that needs prior approval is not modelled and the view says to check with counsel.
- At these rates the desk's own costs need some $80 million of loans to break even: the concession is the point, and [b]'s study must show it.

## Checks (Node 24, `denovo/`)
| Command | Exit |
|---|---|
| `pnpm -r typecheck` | 0 |
| `eslint` on sim src and bin, config, data-schema, new tests | 0 |
| `vitest run packages/sim/test/community packages/config/test/community` | 0, 77 passed |
| Neighbours: 55 files, 561 tests (authority, catalog, profit, entity books, organization, holding capital, reporting, capital, rate risk, agency, desk orders, CRA, satisfaction, all of config, syndications, treasury) | 3 failed first: two version lines, one account order; both mended, those files 0 on rerun |
| Tax, liquidity, funding, hedges, runs, treasury and loan readers, after the last edit: 17 files | 0, 342 passed |
| Pins in the copy (`-t "golden hashes"`) | 0 |
| `sim:run --community-example` twice | 0, same bytes |
| Deliberate errors, slice 3/9 of 30 | 3 of 3 caught; the other 27 have **not** been run |
| Altered saves, bank | 31 of 626 still load: cash and room recorded beside a close (no effect unless a payment turns on them, and then refused) and one shared policy object |
Forecast with seven holdings 52 to 61 ms, without 51 to 67. 95 months of desk add 33 KB to a save. Not W13.

**Probes:** `s30/probes/` (`community.mts`, `play.txt` 73 runs, `errors.json` 30).

## Known limits
- A CDC's loans are not in the bank's rate gap or EVE (as for the other subsidiaries); its weights and promises are looked through.
- Loans one and two payments behind are not shown as 30 and 60 days late; at three they are nonaccrual everywhere.
- Reg W's 10% line is not reached in this line's tests: on the fixture the board refuses so large a payment first. Collateral is.
- The late tax case is tested on books changed by hand with that month's checks off; over a hundred games searched here never reached it by play.
**Not to be read as done:** full suite, other examples, W13.

**Time.** About 45 minutes by the clock: reading 7, design and code 10, tests written and mended 12, waiting on runs and probes 16 (estimates from the clock between commands).
