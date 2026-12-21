# Stage 26 — Syndications (catalog ID 20) — design note (builder 1 of 3)

Base da1398c5. Line id `syndications`, entity bank, family `syndications`. No screens. Paths are under
`denovo/packages/`. B1/B2/B3 = the builder that delivers the item.

## What exists and is kept (not rebuilt)

- Overlines: `sim/src/bank/material.ts formLoans` lends up to the house limit and "sells" the rest at
  closing with no cash, fee or record of who holds it; `participatedOut` + `loan-book.ts settleLoanFees`
  skim `sales.participations.servicingFee` (7160, RI 5.f). Loan action `participate` sells part of a kept loan.
- Purchases (07 §15, Phase 4 stage 10): `game/programs.ts offerParticipations / buyParticipations /
  purchaseRisk / relationshipWith / leadBanks`, config `credit/programs.json participations` (lemons share
  and health = the `u_channel` uplift, diligence cost and catches, relationship per purchase), decisions
  `participationOrders` (player's own in every mode, 4.10.1, `agents/assemble.ts`). Counterparties synthetic.
- Inactive path: with no desk nothing below runs; `formLoans` and `participatedOut` take their old branches.

## Model

1. **Desk.** `EntityBooks.syndications?: Desk[]` (same shape as `swaps`): `{id, paid, expires, seats, hire?,
   policy, pending?, plan?, exit?, completed?, book:{credits[]}, history: Close[]}`. Created at 11a by the
   funded `commit` entity order (`settle.ts`), never by approval alone.
2. **Leading (R1).** While the desk is effective, staffed and inside capacity, `formLoans` takes a `lead`
   argument. For a formed credit of `asked` cents: `limit = min(house, floor(legal × policy.hold))`. If
   `asked ≤ limit` it is an ordinary loan. Else the credit is led when (a) `limit ≥ ceil(asked × skin)`
   (the agent keeps at least the config's share), (b) the panel's cleared room covers `asked − limit`,
   (c) a slot is free; retained = `limit`, placed = `asked − limit`. Otherwise the old overline branch
   runs unchanged (sold at the house limit without a fee, or turned away). One funnel: `asked` is drawn
   from the month's closings exactly as before (C3); the desk adds no demand, product or collateral.
3. **Panel (synthetic, I6).** Config members `Participant k` (label + number). Room for the month is set
   in `clearing` on prior information: `floor(panel.monthly / saleMarket.stress)`. Placed amount is split
   over `n = min(members, ceil(placed / ticket))` parts, floor plus remainder to the first. Stage 27
   replaces the panel with real counterparties; nothing here settles another bank's book.
4. **Retained piece (R4, R5).** It is the `MaterialLoan` in the grid (always recorded when led, never
   trimmed), marked `agent: <desk id>`; `lent` = retained, `participated` = placed. Balance, interest,
   ACL, RWA, delinquency and loss come from the existing engines. Legal limit: retained ≤ house ≤ legal by
   construction; sold parts never enter the bank's exposure. Selector gives each piece's balance, its
   exact share of the product's allowance and RWA, and its use of the legal limit.
5. **Servicing (R2).** Others' outstanding is a pure function of the retained balance:
   `others(B) = floor(placed × B / retained)` (BigInt), per part by cumulative floors. During the month
   material code appends events for agent loans to a transient `MaterialBook.agentEvents` (cure, charge,
   collateral sale, property taken, forgiveness); gaps between events are principal. At 11a the desk
   replays the path and posts once: collected for participants Dr cash / Cr 2377; remitted Dr 2377 / Cr
   cash; servicing skim Dr 2377 / Cr 7160. 2377 closes at zero every month. Losses and property taken in
   kind reduce the parts with no cash. Agent loans are skipped by `participatedOut` so the old 7160 skim
   cannot charge them twice. `sell` / `participate` loan actions are refused on an agent loan.
6. **Agent fee (R3).** `round(placed × fee)` once, in the month of closing, to new account 7187 (RI/HI
   5.l), less the partner's share on the partner route. Never on the retained piece, never again.
7. **Costs.** Opex phase: seats × staff, platform, per-credit administration, step per `span` credits;
   doubled payroll and `terminationMonths` of platform in the last month (as swaps).
8. **Purchases (B2).** Desk order `buys[]` wraps the existing `participationOrders` path: the rule
   (`agents/syndication-policy.ts`) proposes amount, grade, diligence and concentration bounds from known
   information; nothing is bought unless the player's order of that month names the offer (signature).

## Checklist map

| ID | Implementation | State / config | Test | B |
|---|---|---|---|---|
| R1 | `material.ts formLoans(lead)`, `syndication-book.ts leadTerms`, `syndications.ts lock/clear/lead` | `MaterialLoan.agent?`, desk credits; `hold, skin, panel` | syndications.test: unit boundaries, month-runner integration, hand example | 1 |
| R2 | `syndication-book.ts others/parts/replay`, `syndications.ts settleSyndications`; events in `stepMaterial`, `actOnLoans` | `MaterialBook.agentEvents?` (transient), 2377, 7160 | property (conservation, ≤1 cent), journal to the cent through payoff, default, sale of collateral, foreclosure | 1 |
| R3 | `settleSyndications` fee leg | 7187; `fees` | hand fee vs postings; no second fee on later months; zero on retained | 1 |
| R4 | `syndications.ts retained()` selector; `capital.ts` untouched | — | balance in grid cell, ACL and RWA sum to product totals | 1 |
| R5 | `leadTerms` + `formLoans` | `material.lendingLimit` (existing) | accept at limit, reject +1 cent (skin and panel room); sold parts excluded | 1 |
| R6 | existing `purchaseRisk`, `relationshipWith`; rule reads relationship | `programs.json` (existing) | uplift with/without relationship, through a bought loan's health | 2 |
| R7 | existing `buyParticipations` diligence, `payDiligence` | existing | levels lower undetected odds; cost posted once | 2 |
| R8 | `agents/syndication-policy.ts purchaseRule`; `decisions/programs.ts`; desk order `buys` | `syndications.json purchase` bounds | each bound: amount, grade, diligence, concentration | 2 |
| R9 | `assemble.ts` passes no buy without order; recommendations in view | — | Manual/Policy/Delegated: recommendation inside bounds, unsigned buy rejected | 2 |
| C1 | `config/src/syndications.ts` + `data/businesses/syndications.json`, `bankConfig`; `catalog.ts registerSyndications`; selectors; `bin/syndications.ts` | schema v1 | config tests (B1), CLI (B3) | 1,3 |
| C2 | `month/business.ts`: lock (lockDecisions) → clear (clearing) → lead (originations, in lending) → cost (opex) → settle (corporate 11a) | — | order test; late order refused (month ≠ current) | 1 |
| C3 | one funnel; `participatedOut` skip; no payroll outside desk | — | duplicate checks; inactive equivalence | 1 |
| C4 | `authority.json` profile, route declarations in `registerSyndications`; routes | modes partner/build/liftout/buy | route tests incl. Buy as proposal only | 2 (B1 registers) |
| C5 | `powers.ts schedule` (6 / 3 turns), lifecycle refusal on mandate, expiry → suspend at lock, restart check | `terms.syndication {panel, expires, accepted, approved}` | B1: last blocked / first effective turn build and partner; B2: refusal, cancellation, expiry, suspension, restart | 1,2 |
| C6 | `lifecycle.ts` runoff sets `desk.exit`; `discharged`; offer/convert | — | wind-down to zero, sale vs partner conversion, no buyer | 2 |
| C7 | `profit.ts capture`, `health.ts profitability` rows | — | B1: line row and ledger tie; B2/B3: spans | 1,2 |
| C8 | `syndication-economics.ts`, `bin/syndications-study.ts` | `bands`, `study` frozen now | independent study | 3 |
| C9 | `lockSyndications` applies mode (manual keeps, policy clamps to bounds, delegated uses house rule) | `policy.mode` | mode tests, digest, change list | 2 (B1 minimal) |
| C10 | `loop.ts previewSyndications`; no leads drawn in forecasts (formLoans is not run there) | — | forecast tests | 2 |
| C11 | `SAVE_VERSION` 109, `RULE_VERSION` 52, `invalidSyndications` in `validation.ts` | — | B1: save/load/identical continuation, corrupt rejection; B2: interrupted, packets | 1,2 |
| I1 | `invalidSyndications` every tick; `materialProblem` unchanged | — | month runner with `checkInvariants` | 1 |
| I2 | two new leaves appended last; `previous-books.ts beforeSyndications` | 2377, 7187 | pins re-proved leaf by leaf, one dated re-pin | 1 |
| I3 | — | — | 35 captured CLI outputs compared | 1,3 |
| I4–I7 | no existing test weakened; version assertion the one edit | — | — | all |
| D1–D5 | records | — | — | 3 |

## Defaults (for OWNER_DECISIONS 9.26.x; builder 3 records)

- 9.26.1 Standalone bank business, six turns (three as partner). The 12 §5 arrow from customer
  derivatives is shown as advice, not a lock (12 §1: only law locks; same as swaps after commercial
  lending, own cards after agent cards). Other: `addonOf: customerSwaps`. `authority.json`, `catalog.ts`.
- 9.26.2 The retained piece stays an ordinary loan in the grid; the desk keeps only what others hold.
  Other: a desk-owned loan book like NDFI. `material.ts`, `syndications.ts`.
- 9.26.3 Lead a credit only above `min(house, legal × hold)`, keep exactly that limit, and at least the
  config's `skin`. Other: a free retained amount per credit. `syndication-book.ts leadTerms`.
- 9.26.4 Agent fee once at closing on parts placed, recognized at once (the agent keeps its piece on the
  same terms). No annual agency fee. Other: defer over life or add a yearly fee. `syndications.json fees`.
- 9.26.5 Servicing skim stays the existing 7160 rate; the desk posts it for led credits and the old
  product skim skips them. Other: a second fee. `material.ts participatedOut`.
- 9.26.6 Participants share pro rata, no recourse; property is taken in kind for their share and leaves
  the record. Other: the agent buys them out. `syndication-book.ts`.
- 9.26.7 Synthetic panel with monthly room cut by credit-market stress; always funds. Other: real banks
  (Stage 27). `syndications.json panel`.
- 9.26.8 `sell` and `participate` are refused on a led credit while the bank is its agent. Other: allow
  and re-paper the syndicate. `material.ts actOnLoans`.
- 9.26.9 Custody account 2377 and fee account 7187 appended; both pins re-proved by removing two zero
  leaves. Other: reuse 7190 and no custody journal. `coa.json`.
- 9.26.10 Mandate `{panel, expires, accepted, approved}`; expiry or weak compliance suspends intake,
  servicing continues, restart is explicit. Other: no mandate. `config/src/syndications.ts`.
- 9.26.11 (B2) Purchases stay the player's signature each month through the desk order; the rule only
  proposes. Other: automatic buys under a policy. 4.10.1, 9.P1d.
- 9.26.12 Same-borrower aggregation across separate led credits is not modeled (names are drawn per
  loan, as in the existing engine). Other: aggregate by name. Limitation, recorded.

- 9.26.13 Participants' interest is on the average of what they held at the open and close of a month paid
  through, at the rate known at the open; none in the opening month or a month a payment is missed; a cure pays
  the months missed. Other: interest on the closing balance, or from the day of closing. `syndication-book.ts service`.
- 9.26.14 Only products repaid by level payments and recovered from collateral can be led (`ci_term` and
  commercial real estate). Lines that draw later (`ci_line`), staged draws and pooled collections are refused at
  registration. Other: fund participants' share of later draws. `catalog.ts registerSyndications`.

## Boundaries

Stage 27: AI counterparties, bids, both-book settlement, participant failure. Phase 10: marketplace
deals (Buy and sale stay proposals). Stage 35: screens. Later sell-down of a retained piece: not built.
