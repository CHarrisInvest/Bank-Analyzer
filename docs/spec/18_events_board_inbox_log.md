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

**9.33.1 and 30, 25 December 2026.** Disasters and vendor failure happen in every game since Stage 33, and
raise the alerts `disasterStruck`, `officesStruck` and `supplierFailed`. The other rows of the catalog not
built before stay with Phase 11.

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

### 6.4 Private governance in the engine (8.5.1–7, 16 December 2026)

The bank and any parent oversee one CEO. Each has its own responsibilities
(13 §2.4). At quarter close use published observations available by then.
One score survives the share exchange. Read the record in cents and decimal
rates with `pnpm sim:run --months 12 --bhc 0 --governance`.

Begin at 65. Retain 55% of last quarter's score. Allocate new points
according to `player/governance.json`. Each signal lies in [0,1]. For
a signed difference use half credit at parity and linear interpolation
to the configured bounds. Save the prior, each contribution and the
observations in the package (20 §2.4). Use these seven weights in order.

| Signal | De novo | Established | Observation |
|---|---:|---:|---|
| Capital | 30 | 25 | Least headroom across applicable required ratios, internal targets and the all-in threshold. Include unrecognized marks. |
| Profit | 20 | 20 | Annualized quarterly recurring income less planned income over closing assets. Exclude the deferred allowance release and positive after-tax securities gains. Keep losses. |
| Private return | 5 | 15 | Change in book value per share including paid external distributions, annualized. Allow planned losses and gains in the initial charter period. |
| Risk | 25 | 20 | Weakest of supervisory action, reported Management and unresolved findings or breaches. A past-due finding exhausts this component. Clear remediated findings. |
| Growth | 10 | 10 | Penalize either direction of deviation from approved assets, reaching zero at a quarter of the target. |
| Execution | 5 | 5 | Decisions on organization cases, otherwise spending against budget. |
| Surprises | 5 | 5 | Lose these points once for a reported incident, material charge-off, deposit run or penalty in the quarter. |

After the de novo period use 30% peer weight within both capital and
profit when comparable observations exist. Peers reflect current economic
conditions (14 §10). Keep full plan weight otherwise. The private owner
return follows consolidated book after exchange. Reserve 20% of new
points for the group once formed. Award full credit for sound condition,
half for arrears, a quarter for remediation and zero on order, insolvency
or a deficient capital plan. Use one group assessment per quarter.

Lock the July–December stub before first activity. Each December evaluate
against previously locked targets, review breaches and freeze next year's
limits and targets. An accepted appetite change applies at submission
for the open month. Retain the limits at each annual approval and every
intervening amendment. Changes in the regulatory plan have their own
non-objection process. The internal budget uses annual decimal rates of
asset growth, ROA and noninterest expense divided by assets. Set quarterly
targets with straight-line growth from December assets and a quarter of
annual rates on target assets. With no accepted proposal use available
charter targets for assets and income. Otherwise use the house outlook,
flat growth near required capital and a positive return hurdle at least
as high as current peer ROA. Use available spending history or the
opening assumption. The initial stub earns no incentive.

Compare existing lending, investment, liquidity, interest-rate and
capital limits plus loans at least 90 days late or in liquidation as a
share of outstandings. A breach of the latter stops new automated
originations subject to the growth gate until recovery. Formalize tighter
limits during remediation. Refuse requests that would also relax a limit
under capital stress, a formal agreement, a consent order or a concern
letter. An informal memorandum alone permits a new limit subject to
review. It still prevents an incentive and delays applications. Counter excessive credit
tolerance or an implausible budget. The player must submit revised terms.
See 15 §10 for other vetoes, 26 §4 for delegation and 13 §2.3 for awards.

At each close warn on entry to within one percentage point of required
capital, including the applicable leverage regime, conservation headroom
and tangible critical line. Issue a letter on crossing below 45. Open
review or dismiss on the second consecutive calendar quarter strictly
below the respective line. A recovery to the line resets that count.
Close a review on recovery. Repeated low quarters keep the review open.
A current **bank** consent order together with a quarter's net loss of
at least 20% of positive opening owner book also triggers dismissal.
An annualized small loss or an HC order alone cannot trigger this rule.
Record simultaneous warnings. Give bank failure precedence (21 §8).

**8.6.2 and 8.6.7.** At quarter end include cash actually paid to outside
owners from either issuer during the quarter. A distribution payable
already reduces book equity. Count it in cash return only on payment.
Retain the single continuing share basis across the one-for-one exchange.
Minute dividend policies and specials by issuer, including counter terms.
Record control changes separately from review, omissions and arrears.

**8.8.1 and 8.8.4, 17 December 2026.** Apply strategic raise thresholds
per issuer and use support authority for voluntary contributions.
Require explicit player consent even within mandate. Preserve the
quote and exact terms in the minute. For private return measure common
book only. Track settlement refusals, resets, three-month maturity
warnings, stock covenants, skips, missed service, cures and issuer events.

## 7. Alerts (non-inbox)

Contextual warnings on screens and in the pre-Continue check: projected liquidity shortfall,
limit breach (current or projected), approaching threshold ($10B etc.), CBLR grace period
start, PCA category change, run risk elevated, exam due, deal deadline, lease expirations,
large maturities (CDs, FHLB, sub debt), covenant issues on HC debt.

**§6, 8.10.4, 17 December 2026.** Use authorized gross for the strictly
greater than 10% major-raise test. Remedial common can be considered under
stress subject to positive capital, board confidence and settlement gates.
Require a majority of outstanding votes for an accredited block potentially
taking at least half, a modeled control test. Staff follow organizer
thresholds, accredited investors the local threshold. Require full board
review for private purchases. Recheck the same mandate, classification,
issuer, ownership and standing through execution. New shares invalidate
old external dividend policies, leaving declared claims on their record
date. Quarterly return uses opening and closing share counts and cash
per entitled share.

**§6, 8.11, 17 December 2026.** Keep the maximum gross major-raise
test. Require separate affirmative common votes on the primary IPO and
sale to a sponsor. Apply existing constituency thresholds and terms
expiry. Include venue instructions in the corporate manual record,
with conditional clearance, effectiveness, loss of eligibility and SEC
changes in alerts. Keep the book-and-cash owner measure pending Stage 12.

**§6, 8.12.7, 17 December 2026.** Use cash paid per entitled share plus
the change in public price divided by the opening price for a quarter
with both closes and uninterrupted venue access. Label book fallback
when evidence is incomplete. Retain the same sentiment weights and
escalation thresholds. Compare annual compounded observed TSR with the
sector. After 12 months, at least 18 points of underperformance and
a potential coalition of 5% can open a twelve-month campaign. Seek a
repurchase on a deep discount, sale on severe relative losses or cost
review otherwise, including during formal restrictions. The player
can engage or decline once. Unresolved pressure reduces the execution
component. This never authorizes the demand.

Hold a May meeting after a continuous April register at the same public
issuer. Record one vote per common share, largest individual holding,
eligible counts and turnout by constituency. Separate passive votes
from other institutional votes. Fix the proposal before the meeting
month. Use a 50% quorum and strict majority of participating votes.
Support varies with the constituency, relative returns, a performance
award, pressure and engagement. A failed director or pay vote, lack
of quorum or carried proposal triggers review, reduces execution credit
and costs surprise points. Record succession under 13 §2.4. Leave
binding strategic consent, supervisory vetoes and failure priority intact.

**§6, 8.13, 17 December 2026.** Minute public terms including price
limits, maximum shares, issuer, first settlement and optional deadline.
Require a fresh outstanding majority for the common votes in 15.
A separate installment minute cannot expand the signed terms.
Registration, regulatory clearance and board authority are distinct.
Retain the reason for refusal, expiry, partial settlement or withdrawal.
