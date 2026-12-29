# 13 — Costs, Staffing, Operations, Facilities, and Technology

Design decision (from the original notes, option 1): **no individual talent system**. Compensation
and headcount scale with size and complexity; efficiency comes from choosing a focused, well-run
set of activities and from scale. (The "department heads" used for delegation in
`26_automation_and_delegation.md` are abstract roles with uniform median competence, not
managed individuals.)

## 1. Cost model per business and per function

```
cost = fixed_base + step_costs(thresholds crossed) + per_unit × volume + comp(fixed + variable)
average_cost_per_unit = cost / volume       ← shown as the scale curve
```
Scale behaviors: economies (platform, compliance spread), constant (pass-through, fraud bps),
diseconomies (regulatory thresholds, complexity, CAC saturation, legacy tech debt). Shared
platforms (core, digital, data) are cost pools allocated by driver share, never purchased twice.

## 2. Staffing

Display fractional staffing as full-time equivalents (FTEs) in founding,
Operations, office plans, alerts and cost comparisons. Fractions measure
work capacity. Use annual pay and benefits per FTE where that is the base.

### 2.1 Role library and templates

Roles with base salary (regional wage index × national base, inflated annually by an
employment-cost index tied to CPI and unemployment), loading factor 1.30–1.40 (taxes,
benefits), and producer payout where applicable. Templates per business: minimum team, producer
capacity anchors, support and management ratios (original Part 1–3 values as defaults in
Appendix B).

### 2.2 Headcount dynamics

- Required headcount computed from volumes each month; actual headcount moves toward it with
  hire/fire lags (hiring 1–3 months to fill; producers 2–4 months; severance on layoffs).
- Player staffing posture per function: Lean (90% of required: lower cost, slower service,
  higher error/operational-loss rates, examiner management concerns if chronic), Standard,
  Generous (110%: better service and satisfaction, capacity for growth).
- Explicit overrides for producer headcount (e.g., hold mortgage LOs through a downturn to be
  ready for the recovery, or cut early).
- Lift-outs: hire a team of producers with a book; signing bonuses, guaranteed comp for 12–24
  months, partial book transfer (30–70%), litigation risk.

### 2.3 Executive and corporate staff

Executive team and corporate functions (finance, risk, compliance/BSA, audit, HR, IT, legal,
marketing) scale with total assets, number of businesses, number of states, number of charters,
public status, and regulatory tier. Example progression for a de novo: CEO, CFO, chief credit
officer, chief lending officer, BSA/compliance officer, operations manager (≈ $2.5–4M/yr loaded
including board fees). Executive comp rises with size and public status; incentive comp tied to
performance vs plan (cost moves with results).

**8.5.4, 16 December 2026.** Review closed calendar years at December
close. For each quarter require the larger of approved earnings and a
quarter's positive ROA hurdle (higher of 1% and available peer ROA)
on actual assets. Sum the four hurdles. Award 5% of recurring earnings
above that sum, capped on payment at 10% of loaded annual executive pay.
A partial year, review, breach, open finding or action precludes the award.
Require well-capitalized status, de novo and internal compliance, full
buffer availability, group payout clearance and no current concern,
capital warning or enforcement at review and again at payroll.
Pay once in January if cash permits and the full pre-tax award fits
internal capital targets and the conservation buffer on the last close.
Otherwise forfeit the award.
Include it in bank salary expense, operating cash and ordinary tax inputs
once. No dedicated parent payroll, accrual for a conditional award or
incentive on the current month's results. See 18 §6.4.

**8.6.3.** Test consolidated targets and the applicable combined buffer
after the full cost as well. January payroll consumes current bank and
applicable group allowance before 11a. See 10 §4.7.

### 2.4 Board of directors

Director fees scale with size and public status; committees required by tier (audit, risk,
compensation, nominating). Board spend contributes to Management (CAMELS) and governance.

**8.5.1, 16 December 2026.** Preserve 7.2.9. Seven seats grow to thirteen
on the existing real asset schedule. Charge bank fees once as before.
Seat 1 is the CEO. The outside chair and other outside directors fill
three-person audit, risk and compensation committees. Always seat audit.
Seat risk at $1B and compensation at $10B, both earlier under heightened
oversight. The full board retains duties without a separate committee.
Reserve independent nominations for a listed issuer. These are simulation
conventions. The parent shares directors and covers its additional mandate
from the existing administration charge, including amounts still unpaid.
Bank directors cover depositors, credit, ALM and exams. Parent directors
cover consolidated capital, parent liquidity, support and external owners.

## 3. Back office and outsourcing

| Function | Insource | Outsource | Notes |
|---|---|---|---|
| Core processing | Licensed in-house core (large fixed, cheaper per account at scale) | Service bureau (standard for de novos; per-account pricing) | Conversion projects 6–12 months, risky |
| Digital banking | Vendor platform tiers (basic/standard/premium) or in-house build at scale | Vendor | Drives features & satisfaction |
| Card processing | Processor | — | Per account/transaction |
| BSA/AML monitoring | Staff + software | Managed service | Scales with accounts, wires, risk profile |
| Internal audit | Internal team | Co-sourced / outsourced | Outsourced common below ~$1–2B |
| Independent loan review | Internal | Outsourced annual reviews | Spend improves early detection |
| IT security / SOC | Internal | MSSP | Cyber incident probability |
| Compliance testing | Internal | Outsourced | |
| Model validation (CECL, ALM, BSA models) | Internal | Outsourced | Step-up at $10B |
| IRR/ALM modeling | Internal | Outsourced ALM provider | |
| Payroll, HR, benefits | Internal | PEO/outsourced | |
| Collections | Internal | Agencies (contingency fee) | |

Each function: cost curve, quality score, and effects on CAMELS components, operational loss
rates, and incident probabilities. Outsourcing lowers fixed cost and quality variance early;
insourcing wins at scale.

**8.8.3, 17 December 2026.** Apply external issue charges on actual
subscription at closing. Allocate debt costs through service and equity
costs directly against proceeds. Keep annual ratings and existing parent
professional charges separate from transaction legal fees (15 §6.1).

## 4. Technology

- **Platform tiers** (core, digital, data/analytics, lending origination systems): basic,
  standard, premium. Higher tiers raise satisfaction, conversion (pull-through), capacity per
  employee, cross-sell, and cost.
- **System upgrades** (from the notes): one-time investment that lowers per-unit costs or raises
  satisfaction/capacity going forward (e.g., automated underwriting for consumer loans, digital
  account opening, RPA in operations, data warehouse enabling better marketing attribution and
  "true incremental" measurement).
- **Tech debt**: platforms age; maintenance costs rise and incident probability grows unless
  refreshed; acquired banks on different cores impose dual-run costs until converted.
- **Cyber**: incident probability from security spend, size (target attractiveness), vendor
  count, BaaS exposure; incidents cause direct costs, satisfaction shocks, regulatory findings.

## 5. Regulatory step costs (from `10_capital_and_regulation.md` §9)

One-time build and ongoing annual costs per tier, scaling within tier by assets. Default
order-of-magnitude values are in Appendix B §9 (e.g., crossing $10B: one-time $5–10M,
ongoing $8–15M/yr for compliance, model risk, CFPB readiness, plus the Durbin revenue haircut;
crossing $100B: one-time $50–100M, ongoing $60–120M/yr).

## 6. Headquarters and corporate facilities

HQ space grows with corporate headcount: when headcount exceeds capacity, the player must lease,
buy, or build more (lead time 3–12 months); crowding (over capacity) reduces productivity and
raises turnover cost. Operations centers can be placed in lower-cost markets (cost index from
regional price parities). Data centers only for in-house core/large banks (otherwise vendor).

## 7. Branches and offices

Deposit reach uses open counters and their condition (05 §5.1). Coverage by
staff against workload and digital service affect satisfaction (11). The
distribution allowance applies to incremental rate demand alone. It sets
neither a staff quota nor a maximum size for the office book.

### 7.1 Opening options

| Type | Lead time | One-time cost (indicative) | Ongoing |
|---|---|---|---|
| Build full-service branch (buy land + construct) | 9–15 months | $2.5–6.0M scaled by county CRE cost index | Depreciation, maintenance, utilities, staff |
| Buy existing building and fit out | 4–6 months | $1.5–4.0M | same |
| Lease and fit out | 4–6 months | $0.5–1.5M fit-out | Lease (2,500–4,000 sq ft × local rent), staff |
| In-store / retail branch | 2–4 months | $0.2–0.5M | Lease, small staff |
| Loan production office | 1–2 months | $50–200k | Small lease, producers |
| ATM / ITM site | 1–2 months | $40–120k | Maintenance, cash logistics |

Costs scale with the county cost index (regional price parity, metro size tier, median home
value). Regulatory branch application adds 1–2 months for branches (not LPOs).

### 7.2 Branch economics shown in the planner

Projected deposits ramp by year (from market share model given location, brand, competition),
loans originated, fee income, contribution after FTP credit, staffing cost, occupancy, and
**break-even deposits** (typically $40–70M for a full-service branch at mid-cycle margins).
Comparison of build vs buy vs lease NPV.

### 7.3 Closing, selling, relocating

- Closing: 90-day notice; lease termination (remaining lease × buyout factor) or property sale
  (gain/loss vs book); severance; deposit attrition (10–30% of branch deposits lost unless a
  nearby branch within a few miles; less with strong digital adoption).
- Selling branches to another bank: deposit premium (core deposit premium 2–8% of deposits
  depending on rate environment and deposit mix), buyer takes staff and leases.
- Relocation and remodels: moderate cost; satisfaction and convenience effects.

**§7, 9.33.32, 35 and 36, 25 December 2026.** A storm shuts a county's offices for one month where 2% of
its buildings are destroyed and for three where 20% are. The bank expenses the 40% of the damage to its own
building and fit-out that insurers do not pay, and $25,000 for each office that shuts. A shut office wins
nothing. A shut main office stops the business lines too.

## 8. Efficiency metrics

- Book efficiency for filed comparisons = RI 7 noninterest expense / (book NII + RI 5
  noninterest income). Use the same basis in the operations calibration. Management
  uses tax-equivalent NII in this denominator (20 §2.1). Both exclude RI 6 securities
  gains and losses. The examiner's separate score is defined in 10 §6.1.
- Operating expense ratio = annualized noninterest expense / average assets.
  Use the latest 12 month ends, or the available shorter span for a new player.
  Keep staffing, pay and spending at the current run rate separate from actual costs.
- Current cost medians group open filers by present size. The filed comparison groups
  established filers by size at filing, with the filed cost rate and valid efficiency
  observations. For even samples use the midpoint of the middle two observations.
  The broader Industry quartiles in 20 §6 include open banks without filings.
- Revenue per FTE, assets per FTE, deposits per branch, cost per account, cost to originate by
  product, servicing cost per loan.
- Peer percentiles and decomposition of the gap to peers (comp, occupancy, tech, professional
  fees, marketing, regulatory).

## 9. Operational losses and incidents

Base operational loss rate (bps of revenue) by business plus tail events (fraud schemes,
check-kiting, wire fraud, cyber, compliance failures, litigation). Probabilities depend on
staffing posture, controls spend, growth speed (rapid growth raises error and fraud rates),
product complexity, and third-party exposure.

**9.33.9, 20 and 38–40, 25 December 2026 (outside companies).** The provider of each of the three platforms,
and each company a line names, fails one time in a hundred a year, once for all who rely on it. It
costs the bank three months of the platform's fees, or a quarter of what was paid to open with it, and
$10,000 at the least; customers mind once, and examiners count it once against third-party risk. A successor
takes over on the same terms after one to three months. The digital and lending platforms' providers
stop no line. Neither this nor a storm is one of the incidents of the bank's own.

**§§2–3, 8.11 (17 December 2026).** Public ownership or registration
adds the independent committee package, director stipends, executive
premium, investor relations and incremental D&O cover at the issuer.
Registration adds dedicated reporting staff, filing, incremental securities
audit and counsel. Apply SOX auditor work only at §15's applicable steps.
Budget incremental public work alone. Retain the ordinary financial audit,
asset-triggered bank controls, existing directors and group administration.
These annual dollar retainers represent contracted capacity, with no
second local hiring or premises requirement. End them when their respective
obligations cease. Keep unpaid parent invoices in the normal sweep.

**§2.4, 8.12.7, 17 December 2026.** At the public issuer's May meeting
put each seat to the eligible April common. Advance the incumbent number
of an outside seat on a failed majority with quorum. Retain seat duties,
fees and independent committees. Refer a CEO defeat, pay dissent or lost
quorum for review under 18 §6. An advisory vote cannot itself dismiss
the CEO, rewrite an incentive contract or authorize a payment.
