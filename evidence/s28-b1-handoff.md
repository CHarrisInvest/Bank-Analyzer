# Unit B handoff — FHC dealer, placement and advice (ID 32), Stage 28

Work is in `/tmp/claude-0/s/672673455311/scratchpad/side/b`. Everything unit B changed against unit A's tree as it stood when I began: `s28/b1-src.diff` (`patch -p1` from `denovo/packages`).
Design: `s28/design.md`, section "ID 32 on the same engine", and defaults 9.28.17 to 26. Nothing committed, nothing re-pinned.

## Scope done
- **Config**: `businesses/investment-bank.json` with `config/src/investment-bank.ts` (strict, versioned), `BankConfig.investmentBank`, profile `investmentBank` (fhc_sub, registered), `bankerMandate`
  (SEC, SIPC, principal, clearing), `underwriterTake.kind`, policy bounds `equity` and `services`. Every ID 32 figure was written with its reason before the first run and not changed since.
  Hash and time: `s28/b1-config.sha256`. Bands and study points for C are in it, unused.
- **B1**: license and FINRA (6 months, $5,000, from `dealer.json`) with plan and notice, all at once; six months to open, three with a partner. Refused with a bank alone and with a BHC alone. Board
  consent is `fhcActivity`, at launch and at each funding.
- **B2**: bonds and shares underwritten (inventory at fair value), debt placed as agent, sales of companies advised on for 1% to 3%, paid only if they close.
- **B3**: net capital before each signature, at settlement and at every close.
- **B4, B5**: group issues refused; twins show the group's own state and the whole bank unchanged.
- **A3 with 32**: neither line permits the other's securities; each has its own client draws, authority, capital and team.
- `--capital-markets-example` prints ID 32 as a third entry. The first two are identical to unit A's.

## Interfaces for unit C
- `businesses/investment-bank.ts` is pure: `bankActivity` (`busy`), `bankSolicit`, `sharePrice`, `placeable`, `closing`, `figures(c,line)`. `capital-markets-book.ts` dispatches by kind and security.
- A close of this line also has `advised` (sales that ended), `engagements` (sales in hand), `agency` (fees that bought nothing), `rates.equity`, `evidence.net`. A municipal close has none of them, and a save that adds one is refused.
- `climate().shares` is the index's year less the economy's own trend (`macro.config.equity.trendGrowth`). Dry and booming: move the index, the spread, the yield and the gap in `s.macro`, or call the pure functions.
- `stock` for a sale offer is what was bought, placed and closed on advice over twelve months.
- `businesses(s).cases[i].banking` is the view (`underwriting` stays ID 33's), with net capital and each sale's chance.
- `bin/investment-bank.ts`: `bankBench(config, moving)`, `ask(s, {ask:'corporate'|'equity'|'placement'|'company'})`, `bounds`, `order`, `take`. The board lets a tenth of the group's equity in at a time, so the bench funds in four parts.
- For C: a wound-down subsidiary's cash stays in it (about $29M in the bench), as for ID 33. A runoff lasts until the last sale ends, twelve months at most, then severance.
- Rate risk, the 5% trading test and bank liquidity never see this line: its inventory is never on the bank. Group capital weighs it (100% and 300%).

## Decisions, with the other course
Rows 9.28.17 to 26 of `design.md`. The ones to look at first:
- **9.28.18**: no advance to it and no distribution from it, the same answer as 9.17.4 for ID 27. Keyed on `isDealer(terms)` in `dealer.ts`, which is ID 27 or 32 and never `terms.underwriter`.
- **9.28.17**: "Broker-dealer" in row 32 is read as ID 27's gate, license review included. The license never lengthens the wait, but it is one more approval that can be refused.
- **9.28.22**: sales in hand survive a suspension and a runoff.
- **9.28.23**: shares carry no risk of their own beyond 1.2 times the index.

## Assumptions
- Rules are from general knowledge, nothing fetched: 15% haircut on listed shares, 7% on 5 to 10-year bonds, 300% weight on listed shares.
- With the house limits (a quarter and a half of its own equity) statutory net capital seldom binds at signature. It binds after losses. The tests at the cent use a higher minimum, no house limits, or `choose` directly.
- "Membership lost" is modeled as the signed agreement running out, or the home jurisdiction and FHC checks failing. There is no separate FINRA expulsion event.

## Hand calculations, outside the production formulas
`s28/b1-hand.py` (Decimal, constants typed from the config text) against postings dumped by `b1-hand.mts`: one mandate of each kind, eight months, 35 account-months, 0 differences.
- Bonds $6,000,000 at 1%: fee $60,000, closing $76,200, coupon 5.57%. Shares $6,000,000 at 6%: $360,000 and $150,000. Placement $30,000,000 at 1.5%. Sale of $25,000,000 at 2.6%: $650,000 or nothing, $25,000 spent either way.
- Net capital: $12,000,000 of bonds and $11,000,000 of shares take $2,490,000. With closing costs, $2,967,000 of equity signs and one cent less does not.
The same sums are typed out in the tests.

## Files of unit A I edited, and why
| File | Reason |
|---|---|
| config `capital-markets.ts` | `company` added to `SECURITIES`; the `eligible` refinement now names what is allowed (go, revenue), the same effect; `bankerMandate`, `bankingLine`, `kind`, two optional bounds |
| config `authority.ts`, `authority.json`, `bank.ts`, `index.ts` | the new line, its mandate shape, its profile |
| `capital-markets-book.ts` | dispatch by kind and security; `netCapital` takes shares; `choose` and `close` have the two new kinds |
| `capital-markets.ts` | engagements, share prices, net capital, group issues, own draws, validation, 4228 |
| `catalog.ts`, `powers.ts`, `profit.ts`, `selectors.ts` | registration, schedule, statutory capital, view |
| `month/business.ts`, `month/parts.ts`, `bin/run.ts` | credit entities 20 and 21; example |
Inherited files touched only where a dealer rule is keyed: `dealer.ts` (`isDealer`), `settle.ts`, `entity-validation.ts`, `validation.ts`, `lifecycle.ts` (`bankerBars`). No existing test was edited.

## Limits
- No issuer default, no dividend, no greenshoe, no shares of the group's own.
- The bench's subsidiary signs issues of about $6M to $8M. The flow's ordinary sizes need $40M or more of equity, so in the example few underwritings fit.
- As with ID 33: which clients asked and how chance fell are bounded in a save, not drawn again; group capital is tested before a subsidiary signs and not after its closing.
- `capitalMarkets.limits.haircut` (ID 33's file) is the bonds' haircut of ID 32, so that the figure has one owner.
- Not done: timing, browser tests, any game on the supplied data, re-pin, README, STATUS, log, OWNER_DECISIONS (integration); C1 to C4.

## Tests and exits
| Check | Result |
|---|---|
| New tests | config `investment-bank` 7; sim `investment-bank` 20, `-authority` 17, `-guards` 11 |
| Full Vitest, once on the final code, two halves (`b1-all-1.log`, `b1-all-2.log`) | 3,665 passed, 2 failed: the golden hashes of `save.test.ts` and `economy-game.test.ts`, the only failures in those files. All neighbours named in the orders are in it |
| eslint `packages`, `apps/web/src` | 0 |
| Typecheck, every package | 0. A first run failed in `apps/web` because my mutation copy shared its `node_modules`; the copy is gone and the package was checked again |
| Four old invented pins without the five empty accounts (`b1-hash.mts`) | all return; the new hashes are unit A's, so unit B changes nothing in a game without the line |
| 38 examples against `cli-base` (`cli-b1/`) | 38 exit 0; 33 byte for byte; abl, brokerage, correspondent, ndfi and warehouse are byte for byte unit A's, explained there |
| Mutations (`b1-mutate.py`, `b1-mut.log`, `b1-mut-2.log`) | 48 broken lines. 46 are killed, two of them only after I added a test. One was a redundant clause, now removed. One survives: the check of the last close's share price, which a second check of the same figure also makes |
| Random play (`b1-long.mts`, logs 1 to 6) | 420 bank-months in five full runs (260 before that clause was removed, 160 on the final code), save, reload and packet every month, and a copy with a second instruction after the order. No fault in this line. Log 4 stopped, see below |

## Inherited fault found, not changed
Random play stopped on `corporate.ownership` (log 4). It has nothing to do with Stage 28: `s28/b1-inherited.mts` reproduces it on the base commit with no business line at all.
In the reports phase the organization step reads whether the financial holding company is eligible (`game/month/organization.ts`), and the regulation step after it may raise an informal action to a formal one
because a finding is past due (`game/month/regulation.ts`, `actOnPastDue`). The standing is then lost in the same month, `restrictedSince` stays empty, and the invariant stops the game.
Any financial holding company under an informal action with a finding falling past due can reach it. The fix belongs to the coordinator: recheck the standing after that step, or let the action count from the next month.

## Undone
Nothing of section B or the [B] items of D. The integration items are under Limits.
