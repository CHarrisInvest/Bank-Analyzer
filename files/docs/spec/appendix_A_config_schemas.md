# Appendix A — Configuration Layout and Schema Sketches

All tunables live in `packages/config/`. Each file carries `schemaVersion` and is validated by a
zod schema in `packages/config/schemas/`. The sketches below are TypeScript-style; field names
are normative, exact zod definitions are implementation detail.

**Phase 8 Stage 14.** The guidance schema also covers the corporate
control families in `data/ui/guidance.json`. Each names the action,
affected measures and risks. Numeric indications and actual peer bands
come from worker reads. Text and presentation do not supply simulated
market prices, authority flags or stored approvals.

## 1. Layout

```
packages/config/
  game.json                     # global settings, difficulty presets, calendar (FOMC months, report timing)
  macro/model.json              # national model parameters, regimes, shocks
  macro/regional.json           # sector factor definitions, shrinkage settings
  macro/shocks.json             # storms' effects, offices, outside companies that fail (hazards by county: macro/regional.json)
  macro/outlook.json            # consensus construction parameters, survey name
  markets/tam.json              # TAM flows, contestable fractions, seasonality
  markets/clearing.json         # logit coefficients by segment, partial adjustment
  markets/nonbank.json          # non-bank provider shares and dynamics
  products/loans/*.json         # one file per loan product
  products/deposits/*.json      # one file per deposit product
  products/securities.json
  credit/tiers.json             # tier definitions, multipliers, applicant mix, approval tables
  credit/pd-lgd.json            # coefficients by product family
  credit/cecl.json
  customers/segments.json
  customers/satisfaction.json
  marketing/channels.json
  marketing/fit-matrix.json
  businesses/*.json             # one file per business line
  costs/roles.json
  costs/templates.json          # staffing templates
  costs/tech.json
  costs/facilities.json
  costs/regulatory-steps.json
  regulation/capital.json       # risk weights, CCFs, PCA, buffers, CBLR
  regulation/assessments.json
  regulation/exams.json
  regulation/thresholds.json
  player/new-game.json          # private common par, price and cohorts (21)
  regulation/applications.json  # Fed review, notice, costs and cure window (10 §7.1)
  regulation/states.json        # per-state foreclosure, entry and insurance rules
  tax/rates.json                # federal rate, uniform net state rate, carry, losses and settlement (17)
  accounting/group.json         # group chart, costs, leverage, affiliate and supervision terms (06 §4, 10 §9.1)
  corporate/capital-markets.json
  corporate/valuation.json
  corporate/ratings.json       # 8.7 scale, component bounds, fee, funding and confidence (15 §7)
  corporate/indices.json
  mna/marketplace.json
  mna/integration.json
  agents/archetypes.json
  agents/policies.json
  agents/credit-unions.json
  agents/entrants.json
  events/*.json
  accounting/coa.json           # chart of accounts with call report / Y-9C mappings
  ui/help-text.json             # guidance strings keyed by control ID
  ui/presets.json               # map/list presets, dashboard default layouts
  names/placeholders.json       # rating agency, exchanges, indices, survey names
```

## 2. Schema sketches

```ts
type Rate = number;            // decimal annual
type Money = number;           // dollars in config
type Bps = number;

interface LoanProduct {
  schemaVersion: 1;
  id: string; name: string; family: 'residential'|'consumer'|'commercial'|'cre'|'ag'|'specialty';
  callReport: { rcLine: string; y9cLine: string; mdrm?: string[] };
  rate: { type: 'fixed'|'floating'|'hybrid'|'reset'; benchmark: BenchmarkId; spread: Rate;
          floor?: Rate; caps?: { periodic: Rate; lifetime: Rate } };
  term: { months: number; amortMonths: number; ioMonths?: number; balloon: boolean };
  fees: { upfront: Rate; unusedLine?: Rate; prepayPenalty?: PenaltySchedule };
  collateral: CollateralType; riskWeight: number; hvcreEligible?: boolean;
  prepayment: PrepayModelRef; utilization?: UtilizationModelRef;
  credit: { tiers: 'consumer'|'commercial'; ttcNco: Rate; pdModel: string; lgdModel: string;
            seasoningCurve: number[] };
  channels: ChannelId[]; capacity: { role: RoleId; unitsPerFtePerMonth: number };
  gates: Gate[];               // legal gates only
  recommendation?: { minAssets?: Money; note: string };
  segment: SegmentId;          // management reporting
}

interface DepositProduct {
  schemaVersion: 1;
  id: string; name: string; callReport: { rcELine: string };
  type: 'nib'|'ib_transaction'|'savings'|'mmda'|'time'|'brokered'|'reciprocal'|'sweep'|'public';
  termMonths?: number; tiers?: { minBalance: Money }[];
  segments: SegmentId[]; earlyWithdrawalPenaltyMonths?: number;
  feesRef?: string; collateralRequired?: number;   // public funds
}

interface BusinessLine {
  schemaVersion: 1;
  id: string; name: string; family: string;
  entity: 'bank'|'bank_sub'|'bhc_sub'|'fhc_sub';
  legalGates: Gate[]; approvals: ApprovalRef[];
  licenses: { name: string; cost: Money; delayMonths: number }[];
  recommendation: { minAssets?: Money; minCustomers?: number; note: string };
  launchModes: Partial<Record<'partner'|'build'|'liftout'|'buy',
                { oneTimeCost: Money; delayMonths: number; rampMonths: number;
                  initialVolume?: number; revenueShare?: Rate }>>;
  volumeMetric: string;
  revenueModel: { engine: string; params: Record<string, number> };
  staffing: { templateId: string };
  costs: { fixed: Record<string, Money>; perUnit: Record<string, Money>;
           steps: { trigger: string; oneTime: Money; ongoing: Money }[] };
  capital: { method: 'rwa'|'statutory'|'none'; riskWeight?: number };
  macroFactors: { variable: MacroVar; type: 'linear'|'power'; coef?: number; ref?: number;
                  exp?: number; invert?: boolean }[];
  synergies: SynergyRef[];
  addons: { id: string; name: string; prereqs: string[]; cost: Money; delayMonths: number;
            effects: EffectRef[] }[];
  kpis: string[];
  exit: { valuationBasis: 'revenue'|'ebitda'|'aum'|'book'; cycleSensitivity: number };
}

interface Gate {               // hard legal/regulatory requirement
  kind: 'structure'|'charterPower'|'license'|'approval'|'capitalCategory'|'camels'|'cra'|'date';
  value: string | number;
  message: string;             // shown when locked
}

interface MarketingChannel {
  schemaVersion: 1;
  id: string; name: string;
  pricing: { unit: 'cpc'|'cpm'|'piece'|'lead'|'fixed'; base: Money; congestionExp: number;
             capacityPerMarket: number };
  carryover: number; leadQuality: number; retention: number;
  response: { vmaxByProduct: Record<ProductId, number>; kByProduct: Record<ProductId, number>; h: number };
  compliance: { costPerCampaign: Money; fairLendingFlag: boolean };
}

interface EventDef {
  schemaVersion: 1;
  id: string; category: string; scope: 'national'|'state'|'msa'|'county'|'bank'|'player';
  trigger: { hazardPerYear?: number; conditions?: string[]; seasonality?: number[];
             cooldownMonths?: number };
  effects: EffectRef[];
  choices?: { label: string; effects: EffectRef[]; cost?: Money }[];
  inbox?: { folder: string; severity: 'info'|'warning'|'critical'; blocking: boolean;
            expiresInMonths?: number; template: string };
  log?: { importance: 1|2|3; template: string };
}

interface Archetype {
  schemaVersion: 1;
  id: string; goalWeights: Record<'profit'|'assetGrowth'|'depositGrowth'|'shareholderReturn'|'safety'|'independence', number>;
  adjustmentSpeed: { deposits: number; loans: number; marketing: number };
  channelMix: Record<ChannelId, number>;
  maPropensity: { buy: number; sell: number };
  businessAdoption: Record<BusinessId, { minAssets: Money; annualProbability: number }>;
}

interface SaveHeader {
  format: 'denovo-save'; saveVersion: number;
  identity?: { rules: number; config: string; dataVersion: string | null; economy: string; markets: string };
  projection?: true;
  bankName: string; seed: string; monthIndex: number; status: 'active' | 'failed';
  savedAt: string | null; stateHash: string;
  catalog: { loans: string[]; deposits: string[]; securities: string[]; accounts: string[]; macro?: string[] };
}
```

### Private board rules (8.5, 16 December 2026)

`player/governance.json` version 1 uses the strict governance schema.
Seven nonnegative weights in the order of 18 §6.4 total 100 in each
stage. Require ordered warning levels below opening confidence, positive
durations, bounded shares and memory below one. Validate three private
cohort hurdles in points. Budget rates and award shares are fractions.
Committee thresholds use nominal dollars. Reuse operating fee schedules,
capital, enforcement and calendar rules. New coefficients are W8 judgments.
Layout 62 and rule 5 include governance in compatibility checks. Reject
inconsistent voting totals, expired execution, rewritten targets, missing
periods and incompatible dismissal status. Keep W9, with no migration.

### Common distributions (8.6, 16 December 2026)

Layout 63 and rule 6 add the distribution schedule. Include review
months, extended review, validity and maximum payment lag from the
strict governance catalog. Validate the discriminated command schema
and explicit authorization. Validate the actual register, matching
minutes, payment history, earnings and dates, and reconcile payables to
claims and equity movements. Reject pre-beta older saves under W9.

### Credit ratings (8.7, 17 December 2026)

Layout 64 and rule 7 add the issuer records, industry coverage and
publication history. Include the agency catalog in the configuration
fingerprint. Validate the scale order, score cutoffs, line, spread
and confidence ordering, weights summing to 100, bounds, timing and
fees. Validate each request or withdrawal with explicit authority.
Reconstruct renewals and grade transitions and reconcile effective
bank grade to funding on load. Keep W9 and the 01 §6 forecast limits.

### Debt and preferred (8.8.7, 17 December 2026)

Include `corporate/instruments.json` and the extended chart in identity.
Validate tenor ranges, reset horizons, fractions, limits, spreads,
positive denominations, charges and assessment settings. Validate
`instrumentCommand` as an explicit tagged instruction, with safe integer
cents, entity and applicable reference. Reconcile the accepted minute,
locked quote, closing dates, order, contract, service, reset sequence,
postings and named claim to the legal ledger and issuer data. See 01 §§6–7.

## 3. Config change rules

- Pre-beta W9 and P75.8.1 govern. Raise `SAVE_VERSION` for layout changes and
  `RULE_VERSION` for incompatible semantics outside the configuration. Identity
  includes the group chart and policy from v59, even for a standalone bank.
  Layout 60 adds retained close schedules and parent returns and arrears.
  Rule 3 includes operating obligations in the group close. Validate annual
  expenses and the payment term in accounting/group.json (8.3.1).
  Identity is optional only to read earlier headers. Current saves require it. No migrations.
- Fingerprint gameplay inputs with sorted object fields, preserving array and binary
  column order. Ignore display names, labels, descriptions, guidance prose, citations
  and game verification settings. Gate messages, approval agency display text and
  marketing unit labels are editorial. Keep gate values, agency IDs and channel
  economics in identity. Deposit source is a gameplay category. Check content
  even if a data release string matches. Fingerprints detect accidental mismatches.
  They do not authenticate files. The implementation schema is in data-schema/save.
- Rule values are frozen per `10_capital_and_regulation.md` §15; no runtime rule patches.
- A future editor reads/writes these same files; schema validation errors are shown inline.

### Private valuation (8.9.7, 17 December 2026)

`corporate/valuation.json` version 1 enters BankConfig and the catalog
identity with `valuationSchema`. Rates and proportions are fractions.
Size uses dollars. Require positive tenors, group counts and horizons,
at least eight usable peers within the selection, positive denominators,
bounded weights, franchise relief below beta × ERP, dividend uplift
within 1–3% and a private discount within 20–35%. See Appendix B.

W9 save 66, rule 9. Preserve monthly estimates with claim and earnings
inputs, dated filing summaries and annual appraisal events in
`valuation`. Keep twelve operating observations, prior ordinary annual
amount and consecutive increases. Reconcile dates, ownership, common
book, forward earnings, cost, multiples and discounts at recovery.
Player aggregates use integer cents, per-share divisions use cents and
peer records use industry dollars. A null amount needs its dated reason.

### Private common (8.10, 17 December 2026)

`corporate/common.json` defines offering discounts, premium, fees, size,
participation, owner counts and loss tests. Validate with `commonSchema`.
The strict `commonCommand` union requires explicit authorization for issue,
retirement or cancellation and safe integer shares, cents and dates.

**8.11, 17 December 2026.** Validate corporate/access.json with
accessSchema. Include it in the catalog fingerprint. Extend commonCommand
with optional tier required exactly for list, uplist and ipo. Administrative
orders have zero shares, price and minimum. For takePrivate use the whole
outstanding count, cash price and minimum seller amount. Use the same
issuer, settlement, authorization and cancellation contract as 8.10.

**8.12, 17 December 2026.** Validate corporate/trading.json through
tradingSchema in BankConfig. Include sector, tier, news, market, votes
and research rules in the W9 digest. Use disclosureCommand, a strict
union with authorized true and issuer 1 or 2. Require the current year
and one or more ordered finite pairs for issue or revise. Withdrawal
has a year only. A response identifies the campaign by starting month
and chooses engage or decline. See 15 §8 and 26 §4.

**8.13, 17 December 2026.** Validate the public order kinds and optional
ATM/market end date with `offeringSchema`. Validate `common.market` and
`industry.behavior.capital.placement` with their containing schemas.
Appendix B gives units and bounds. Config identity covers both.
