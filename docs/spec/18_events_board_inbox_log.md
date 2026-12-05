# 18 — Events, Inbox, Log, and Board

## 1. Event engine

Events are data-driven definitions (`packages/config/events/*.json`):

```
id, category, scope (national|state|msa|county|bank|player), trigger {conditions, hazard_per_month,
seasonality, cooldown}, effects [{target, variable, op, value, duration, decay}], player_choices
[{label, effects, costs}], inbox {template, severity, blocking, expires_in}, log {template, importance}
```

Triggers can be scheduled (calendar), conditional (state thresholds), or stochastic (hazards on
the `events` RNG stream). Effects apply in the event phase and persist with decay.

## 2. Inbox (actionable)

An email-style inbox for items needing attention or offering choices. Features: folders
(Regulators, Board, Deals, Operations, Market, Archive), filters, flags, archive, search,
"requires decision by" dates, links to the relevant screen.

Examples:
- Regulator: exam first-day letter, exam report with MRAs, business-plan deviation response,
  dividend non-objection, enforcement action, CRA results, brokered waiver decision.
- Board: approval request (M&A, capital raise, dividend change, new business), concern letter
  (capital, risk limits, performance), annual plan review, CEO evaluation.
- Deals: new listing matching saved criteria, FDIC confidential invitation, counteroffer,
  approval outcome, unsolicited offer for the bank.
- Operations: lift-out team available, vendor contract renewal, cyber incident, system outage,
  key client at risk, large loan downgrade, fraud discovered.
- Market: partner program offers (indirect, BaaS, co-brand), branch for sale nearby, competitor
  exit from a county, disaster in footprint.

Blocking items must be resolved before Continue (few; most items are advisory with defaults).

## 3. Log (chronicle)

Read-only, append-only, filterable timeline of everything notable:
- Macro: FOMC decisions, recession start/end announcements, market crashes, data surprises.
- Industry: failures, major deals, de novo openings, rating actions, enforcement actions
  (public), competitor market entries/exits.
- Player: products/businesses launched, branches opened/closed, capital actions, deals,
  exam outcomes, milestones (first profitable month, cumulative breakeven, valuation allowance
  release, $100M/$500M/$1B/$10B assets, listing, index inclusion, first acquisition, FHC).
Importance levels drive what appears in the month-end summary.

## 4. Event catalog (starter set)

| Category | Examples |
|---|---|
| Macro shocks | Oil spike, financial panic, term-premium shock, tariff/supply shock, pandemic-like, CRE office crisis, ag commodity bust, regional bank stress |
| Regional | Plant closure/opening, military base change, energy boom/bust, tech hub boom, population migration wave |
| Disasters | Hurricane, flood, tornado outbreak, hail, wildfire, earthquake, winter storm (FEMA NRI-driven) |
| Bank operational | Cyber breach, core outage, wire fraud, check-kiting scheme, employee fraud, lawsuit, key-person departure, vendor failure, BaaS partner failure |
| Credit | Large borrower default, fraud on a commercial borrower, dealer fraud in indirect program, CRE tenant loss |
| Reputation | Social-media rumor (run trigger), fee backlash, community award, CRA praise |
| Market structure | Competitor exits county, large competitor fintech launch, CU merger, CU acquires a small bank |
| Opportunities | Lift-out team, branch divestiture, partner programs, distressed note sale, municipal RFP |

## 5. Rule changes (not modeled)

Laws and regulations are frozen as of July 1, 2026 (`10_capital_and_regulation.md` §15). There
are no random or pending-rule policy events. Fed leadership and stance shifts remain part of
the macro model (`04_macro_economy.md` §2.4) because they are monetary policy, not rule changes.

## 6. Board of directors

### 6.1 Board sentiment (0–100)

Components (weights shift with ownership and stage): capital comfort (ratios vs targets and
peers, all-in capital), profitability vs plan and peers, shareholder return (TSR for public;
book value growth and dividends for private), risk & compliance (limit breaches, exam ratings,
enforcement), growth vs plan, strategic execution (deal outcomes, launches), surprises
(negative events not flagged in advance).

### 6.2 Effects

- Approvals: major actions need board approval (whole-bank M&A, capital raises > 10% of
  equity, dividend policy changes, new FHC activities, entering a new state, risk-appetite
  limit changes). Approval odds and conditions depend on sentiment and the quality of the
  pro forma (e.g., a deal with > 4-year TBV earn-back meets resistance).
- Warnings: concern letters at < 45; a formal performance review at < 35 for 2 consecutive
  quarters; **CEO removal** (game over) at < 20 for 2 consecutive quarters or following a
  consent order combined with large losses. The board also reacts to capital levels near
  regulatory minimums (early warning).
- Board risk appetite statement: limits for capital, liquidity, IRR, concentrations, credit
  quality. The player proposes changes; the board may accept, counter, or refuse.

### 6.3 Annual cycle

December: budget/plan approval (the plan becomes the yardstick); April/May (public): annual
meeting; quarterly: board package (auto-generated from reports) with commentary prompts.

## 7. Alerts (non-inbox)

Contextual warnings on screens and in the pre-Continue check: projected liquidity shortfall,
limit breach (current or projected), approaching threshold ($10B etc.), CBLR grace period
start, PCA category change, run risk elevated, exam due, deal deadline, lease expirations,
large maturities (CDs, FHLB, sub debt), covenant issues on HC debt.
