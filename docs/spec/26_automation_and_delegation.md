# 26 — Automation, Delegation, and Quality of Life

Players differ: some want to set every CD rate, others want to steer strategy and press
Continue. Every decision area must be playable at three levels of involvement, switchable at any
time, per area, without penalty for switching.

## 1. Control modes (per decision area)

**Current single-bank controls (P75.9).** Delegation shows the applied mix,
the proposed style and any per-area overrides. Hands-on sets Manual throughout.
Balanced uses Policy for deposit and loan pricing, securities, funding, rate
risk, mortgage sales, marketing and fees, delegating the other seven areas.
Chair delegates all fifteen. See `player/defaults.json`. Manual keeps direct
settings, Policy applies the player's rules, and Delegated uses house rules.
Reserved actions stay with the player in every style, including office
openings and closures, core tier changes and regulatory responses.
The wider controls below remain the design for later phases.

| Mode | Who decides each month | Player effort |
|---|---|---|
| **Manual** | Player sets every control (simple or advanced view) | High |
| **Policy** | Player sets targets and guardrails once; the engine adjusts the controls each month to follow them | Low; revisit when conditions change |
| **Delegated** | A department head runs the area toward the bank's strategy and the board's risk limits; reports what was done | Minimal |

Rules:
- Mode is set per area (and can be set per product or per business inside an area).
- A global **management style** preset sets all areas at once: *Hands-on* (all Manual),
  *Balanced* (pricing and treasury on Policy; operations and staffing Delegated; strategy
  Manual), *Chair* (everything Delegated except strategic actions in §4). Shown at new game and
  in Settings; changeable any month.
- Switching to Manual keeps the current settings as the starting point (no reset).
- Delegated and Policy decisions use the **same decision policies as AI banks**
  (`14_ai_banks_and_competition.md` §4) parameterized by the player's strategy, so behavior is
  competent and explainable, not optimal. Quality is that of a solid, median management team:
  it will not exploit niches, time the cycle, or take unusual risks. This keeps hands-on play
  rewarding without making hands-off play a trap.
- Delegated areas never break board limits or regulatory constraints, and never take an action
  on the "always ask" list (§4).

## 2. Areas and their policies

For the current deposit controls see 08 §3.2. The player’s offset belongs
to Policy, Delegated uses house settings and Manual keeps explicit rates
subject to regulatory limits. All three clear on identical terms in 05 §5.1.

| Area | Policy-mode targets and guardrails | Delegated behavior |
|---|---|---|
| Deposit pricing | Target cost of deposits vs market percentile, target deposit growth, max rate by product, loan-to-deposit band, new-money-only preference | Tracks market percentile for the chosen posture; reacts to funding need |
| Loan pricing & standards | Target yield/RAROC floor by product, risk appetite (conservative / moderate / growth), max share by tier, concentration caps | Holds standards level; nudges pricing to hit growth within RAROC floor; tightens when delinquencies rise |
| Tier allocation | Max % per tier per product | Fills best tiers first up to capacity |
| Liquidity & funding | Minimum liquidity ratio, preferred funding order, tenor preferences, max wholesale share | Runs the contingency waterfall and invests excess cash per policy |
| Securities | Target portfolio size (% of assets), duration target, allowed classes, ladder rule, AFS/HTM split | Reinvests maturities and cash flows along the ladder; no discretionary loss sales |
| Interest-rate risk | NII and EVE limits; hedge ratio band | Adds or removes plain swaps to stay inside limits |
| Marketing | Annual budget (% of assets or $), emphasis preset, geographic focus, CAC ceiling | Allocates across channels by marginal CAC vs LTV with partial adjustment |
| Staffing | Posture per function (Lean / Standard / Generous), hiring freeze toggle | Hires and reduces toward required headcount with normal lags |
| Fees & features | Fee preset; satisfaction floor | Keeps preset; flags when satisfaction floor is at risk |
| Credit administration | Workout stance (patient / balanced / aggressive), OREO disposition preference, Q-factor rule (model / cautious) | Handles modifications, charge-offs timing options, OREO sales |
| Material loans | Review cadence; auto-actions by rating (watch, require collateral, exit at maturity) | Applies the rule set; escalates large exposures |
| Mortgage secondary marketing | Sell/hold rules by product; servicing retained/released rule; pipeline hedge ratio | Executes monthly sales and hedges |
| Branch network | Minimum branch contribution; auto-renew leases; flag-only vs act on closures | Flags under-performers (closures always ask) |
| Technology & back office | Refresh policy (run to failure / scheduled / leading edge); outsourcing preference | Renews vendors; schedules upgrades inside budget |
| Capital distributions | Dividend policy (payout or growth rule), buyback rule above target capital | Declares per policy when constraints allow (changes to the policy always ask) |
| CECL forecast | Scenario source and weights | Applies each quarter |
| Businesses (each) | Growth target, staffing posture, pricing preset | Runs the line; add-ons and exits always ask |

Every policy shows its projected effect through the same impact preview as manual controls.

## 3. Standing orders and rules

Simple if-then automation the player can add anywhere a control exists:

- Triggers: a metric crossing a value (own or market), a calendar date, an event type.
- Actions: set a control, change a mode, pause auto-advance, create an inbox reminder.
- Examples: "If loan-to-deposit > 95%, raise CD posture one level." "If 30+ day delinquencies
  in auto exceed 2.5%, tighten auto standards one level." "If the 10-year yield rises 50 bps
  in a month, stop auto-advance." "Match the county median on 12-month CDs, never above
  fed funds minus 25 bps."
- Limits: max 50 rules; each rule logs when it fires; rules cannot perform "always ask"
  actions; conflicts resolve by rule order with a warning.

## 4. Always-ask actions (never automated)

**8.12.4 and 7, 17 December 2026.** Issue, revise or withdraw guidance and respond to a campaign only by explicit issuer instruction with board review in every control mode. A repeated disclosure needs fresh authority. Estimates, votes and demands never instruct trades, expansion or distributions.

Whole-bank and whole-business acquisitions or sales; FDIC bids; equity, preferred, or debt
issuance; listing changes; forming a BHC or electing FHC status; charter changes; entering a new
state; launching or exiting a business line; opening or closing branches; changes to the board
risk appetite statement; dividend **policy** changes; securities sales at a loss above a
materiality threshold; responses to regulators; accepting an offer for the bank. Department
heads may **recommend** these (inbox item with a pro forma), never execute them.

**9.31.7, 25 December 2026.** Applying for a title company's license in another state
is asked of the player in every mode, as its launch, money and exit are.

**9.32.16 and 36, 25 December 2026.** A processor's contracts are signed by the player in
every mode. Taking its staffing back by hand starts from the team in force, with those on
their way (§1).

**9.34.72–73 and 78, 26 December 2026.** So on every line: a desk taken back by hand keeps the people, price, pace,
hold, fee and review in force at its last close, and an order naming a policy signed in that month is the
hand's. By a rule a company lets go only as many people as its own cash covers.

**8.10, 17 December 2026.** Every private common instruction,
including rights, employee or director purchases, holder repurchases
and cancellations, requires explicit player authorization in every mode.
A consent minute, indication or preview cannot create a standing mandate.

**8.8.1, 17 December 2026.** File each issue, facility transaction,
optional retirement, preferred declaration, downstream contribution
and named security trade explicitly. Service and fixings follow
contract without further discretion. No implicit issue, dividend,
refinancing or draw in any mode or stress path.

**8.7.** Starting or withdrawing issuer coverage requires an explicit
player instruction in every mode. Treat it as a professional service
under the current mandate. No shareholder vote or new strategic board
power. The instruction covers anniversary fees until withdrawal.
Reviews and published opinions are independent. No automated request,
support, financing or waiver. See 15 §7.2.

**8.6.2.** A dividend instruction names the legal issuer and records
explicit player authorization. Policy changes include starting, stopping,
changing mode, growth, ceiling, excess request authority and payment lag.
A special always asks separately. In Manual submit the ordinary declaration
each quarter. Policy and Delegated may only request the approved formula
and its specified clearances. Neither can accept a counter, change the
policy or act on a source-of-strength request. See 15 §4.1.

**8.15.2, 18 December 2026.** Reject an identical special while its
request is scheduled, under review or approved for declaration. This holds
across save/load and for the entire submitted batch. Cancellation before
declaration releases those terms for a new instruction. A different special
still needs independent authorization and the ordinary policy stays separate.

**8.5.3–5, 16 December 2026.** A player submission authorizes only its
terms. Record board deliberation and any required owner vote before filing.
A refused batch changes no settings and posts nothing. Preserve its reason
for committed recovery. Delegated credit limits use the more protective
of house and approved bounds. A forecast, preview, mode change or a prior
regulatory approval supplies no new mandate. See 15 §10 and 18 §6.4.

**8.14.4–5, 18 December 2026.** Set all changes the recurring rows in
the draft only. Style, set-all and individual edits cannot grant authority
for Corporate. Confirm one instruction or cancellation at a time. Carry
the existing corporate filings through Risk edits and the other filings
through Corporate edits. Retain the original vote for identical terms only
if it remains valid. Record a rejected proposal separately from a mandate.
The month change list and Home and Delegation summaries distinguish
instructions, scheduled action, settlement and the signed formula. The
broader inbox, item takeover and scorecard remain Phase 11 work.

## 5. Reporting on automated decisions

In the current game the rail names the applied mode for the section's main
area. A section can contain several independently controlled areas. Use
Delegation to check each area and last month's actions. Until Apply, the
edited mode is a proposal. The projection does not commit it. The digest,
takeover and scorecard extensions below stay in Phase 11.

A rule requiring last year's actual income receives no signal until there
are twelve closed months. The annualized short record used for run risk does
not substitute for it (20 §2.1). A checkpoint includes only applied changes.

- **Delegation digest** in the month briefing: what each delegated or policy area changed, why
  (one line each), and the estimated effect. Collapsible; filter by area.
- Every automated change is in the log with the rule or policy that caused it.
- A badge on each rail section shows its mode (M / P / D).
- "Take over" button on any digest line opens the control in Manual for that item only.
- Quarterly **delegation scorecard**: results of each delegated area vs peers and vs plan, so
  the player can see where stepping in might pay.

## 6. Advancing time

- **Continue**: one month.
- **Auto-advance**: to next quarter end, next year end, N months, or until a chosen date.
- **Stop conditions** (player-selected defaults): any blocking inbox item; any always-ask
  recommendation; any red alert; board or regulator letter; deal milestone; failed bank in
  footprint; macro regime change announcement; a standing-order stop; plan variance beyond a
  tolerance; quarter end (optional); a business that comes to need the player's answer, by the rule of
  Home's "waits for you" (optional, off until chosen: 9.35.59).
- During auto-advance the month-end summary is condensed to a ticker; a recap covers the whole
  skipped period (KPIs start vs end, notable events, automated decisions count).
- Speed is bounded only by processing time; no artificial delays.

## 7. Advisors (recommendations without delegation)

In Manual mode the same department-head logic can surface **suggestions** (toggle per area):
"Treasurer suggests extending the ladder: $4M in 3-year agencies would lift NII by $38K over 12
months and keep EVE within limits." One click applies; suggestions are never applied silently.
Guidance level (Full / Standard / Minimal) controls how often suggestions appear.

## 8. Planning and bulk tools

- **Multi-period plan**: schedule future actions (branch openings, rate paths, hiring, capital
  raises, dividend path) on a timeline; the forecast includes them; scheduled always-ask actions
  prompt for confirmation when due.
- **Templates and presets**: save and load setups for pricing/standards, marketing mixes,
  securities ladders, dashboards, table views, peer sets, map views, stop-condition sets.
- **Bulk edit**: multi-select rows in any product, branch, or county table and apply one change
  (e.g., +10 bps on all CDs; standards level 4 on all CRE products).
- **Copy settings** from one product, branch, or market to another.
- **Compare**: before/after view of any pending change set; side-by-side scenarios in Plan.
- **Month change list**: a review panel of everything changed this month with per-item revert
  and "revert all", available until Continue.
- **Annual budget wizard**: proposes next year's plan from current run-rates and the consensus
  outlook; the player edits targets instead of building from scratch.

## 9. Navigation and information QoL

- **Command palette** (Ctrl/Cmd+K): jump to any screen, bank, county, product, or setting; run
  common actions ("open branch planner in …", "set CD 12m rate").
- Global search across banks, counties, MSAs, products, log, and inbox.
- **Pins and watchlists**: pin any metric to the top bar or Home; watchlists for competitors,
  counties, and listings with change alerts.
- **Alert thresholds**: player-defined alerts on any KPI (above/below/changes by).
- **Notes**: free-text notes on any bank, county, deal, loan, or month; searchable; shown in the
  inspector.
- Bookmarks and back/forward history; "recently viewed".
- Glossary popovers on every term; "Why?" on every KPI (`19_ui_ux_spec.md` §6).
- Inbox rules: auto-archive categories, auto-accept routine items (e.g., vendor renewals within
  budget), default responses.
- Notification preferences: which events appear as toasts, inbox, or log only.
- Undo for in-month UI actions; confirmation prompts only for irreversible or always-ask
  actions (each prompt can show the pro forma).
- Autosave every month; named saves; optional single-save mode; export/import.
- Display options: theme, density, number format, accounting-style negatives, colorblind
  palettes, reduced motion.
- Keyboard shortcuts for all rail sections, Continue, search, and table operations.

## 10. Engine requirements

The current projection follows the modes subject to 03 §5.4. In particular
it omits marketing reviews and automatic hedge changes. Disclose these
limits on Plan and in the preview.

- A `ControlMode` per decision area in player state; decision assembly at tick phase 0 merges
  manual values, policy solvers, and delegated agent policies into one `PlayerDecisions` object.
- Policy solvers and delegated logic live in `packages/sim/src/agents/` and are shared with AI
  banks; no separate code path.
- Standing orders are evaluated at phase 0 on last month's published state (same information
  set as the player would have had).
- All automation is deterministic under the seed and recorded in the save.
- The forecast engine applies the same modes, so projections reflect what automation will do.

## 11. Acceptance checks

- A scripted player who sets the *Chair* style and only answers always-ask prompts with the
  recommended option survives 10 years across seeds with median-peer results (not top quartile).
- A *Hands-on* scripted expert outperforms *Chair* on average but with wider dispersion.
- Switching modes mid-game never changes a setting without a visible entry in the change list.
- Auto-advance always stops on every enabled stop condition (property test).

**§4, 8.13, 17 December 2026.** Explicitly authorize each public
mandate and any cancellation in every style. The contractual
installment rule in 15 can execute a signed remainder inside its
deadline. It cannot reprice outside the limits, choose a new quantity,
extend the period, switch issuers, or launch a replacement.
