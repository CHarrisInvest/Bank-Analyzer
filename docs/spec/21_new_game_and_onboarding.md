# 21 — New Game, De Novo Setup, Onboarding, and End States

## 1. New game flow

On the title and Settings lists, identify earlier or incompatible slots,
distinguish a pending check, and allow original-file export. Title Continue
picks a compatible active slot. Loading or importing validates the file again.
A previous build's file remains available for use with that build.

1. **Start date**: July 1, 2026 (data as of June 30, 2026). Future data vintages add more
   start dates; the selector is built now with one option.
2. **Settings**: economic volatility (Calm / Historical / Turbulent), competitor aggressiveness
   (Passive / Realistic / Aggressive), guidance level (Full / Standard / Minimal), management style (Hands-on / Balanced / Chair; see
   `26_automation_and_delegation.md`), save mode
   (standard / single save), seed (random or
   entered).
3. **Choose your county** (map or list; §2).
4. **Charter and identity** (§3).
5. **Business model** (§4).
6. **Capital raise and ownership** (§5).
7. **Opening setup** (§6): HQ/first branch, core and digital platforms, initial team.
8. **Review the approved business plan** (3-year projections the regulators approved; §7).
9. **Confirm**: charter certificate view with the bank's seal; then the founding message and
   turn 1.

Every step offers recommended defaults so a player can start in under two minutes.

## 2. Choosing the county

- Map: choropleth with presets tuned for de novo decisions ("Underserved and growing",
  "Wealthy and under-banked", "Small business density", "Ag counties with few lenders",
  "Low competition near a metro").
- Clicking a county shows its card: demographics, deposit TAM (adjusted) and growth, loan
  demand by product, competitors and shares, rates in market, CU share, cost index, disaster
  risk, standard federal plus modeled state income tax rate (17 §1), and a **de novo viability estimate** (projected deposits/loans by year for
  each business model, break-even month, capital needed) from a quick expectation-mode run.
- List view with the same metrics, filters, and saved views.
- Select → confirm prompt. The standard rate precedes exemptions and losses.
  Business plans use each projected close’s signed tax expense (P75.10.17–19).

## 3. Charter and identity

- Bank name (free text with collision and real-name checks; suggestions from the name
  generator), short name, seal (generated; reroll allowed).
- Charter: national (OCC), state member (Fed), state nonmember (FDIC). Short comparison:
  supervisor, assessments/fees, trust powers path, preemption effect on multi-state overhead.
- No S-corporation option; no mutual option.

## 4. Business model (from the notes: start minimal)

| Model | Starting products | Strengths | Watch-outs |
|---|---|---|---|
| Consumer bank | Consumer checking (with debit), savings, MMDA, CDs; auto (direct), personal installment, 1–4 family portfolio mortgage, HELOC | Granular deposits, interchange, diversified small loans | Slower loan growth, thinner margins at small scale, consumer credit cyclicality |
| Commercial bank | Business checking (basic cash management: online banking, ACH, RDC), MMDA, CDs; C&I lines/term, owner-occupied CRE, non-owner-occupied CRE | Faster loan growth, relationship deposits | Concentration risk, larger single-loan losses, uninsured deposits |

Both include: securities portfolio, fed funds/IBD, and the ability to add any product later.
Everything else (mortgage banking, SBA, trust, wealth, cards, treasury modules, etc.) is added
through Businesses with lead times.

## 5. Capital raise and ownership

- Amount: slider with a realistic range ($15M–$60M; default $30M) and guidance tied to the
  business plan (Tier 1 leverage ≥ 8% through year 3 at planned growth).
- Investor base: organizers/directors (typically 15–40%), local accredited investors, a few
  institutional/community investors. Holders of record count matters later for SEC
  registration (2,000 holders).
  In Stage 2 derive whole shares from common stock at configured par.
  Assign the residual after organizer and community shares to local investors
  using largest remainders across the three cohorts. Preserve the cohorts
  across an optional exchange (06 §4.2). Cohorts are not record counts.
- Organizer warrants (optional; common in de novos): dilutive, cost-free now, may be exercised
  later.
- Price per share (e.g., $10.00) and shares outstanding.
- Pre-opening costs (legal, consultants, application fees, pre-opening salaries, systems
  setup): $1–2M, expensed at opening → initial accumulated deficit.
- Ownership state: private (listing available once equity ≥ $50M).

## 6. Opening setup

- **HQ/first branch**: lease and fit out (default), buy and fit out, or build (if chosen, a
  temporary modular facility is used until completion). Costs from the county cost index.
- **Core and digital platforms**: service-bureau core (default), digital tier (basic/standard/
  premium), loan origination system tier.
- **Team**: CEO (player), CFO, chief credit officer, lender(s) matching the model, BSA/
  compliance officer, operations manager, universal bankers/tellers; outsourcing defaults for
  internal audit, loan review, IT security, ALM modeling.
- **Initial customers**: organizers' networks deliver initial deposits (default 25–40% of
  capital raised, mostly insured relationship balances) and a small loan pipeline
  (commercial model) or account openings (consumer model).
- **Policies**: pre-filled risk appetite, credit policy (standards level 3), investment policy,
  liquidity policy, IRR limits (board-approved defaults).
- **CBLR election**: on by default when eligible.

## 7. Business plan and de novo period

- The approved plan lists quarterly projections for 3 years (assets, loans by type, deposits
  by type, NI, capital). It is the yardstick for regulators (deviations need non-objection) and
  for the board.
- Plan adherence indicator on the Risk screen and in the month briefing.
- The de novo period rules in `10_capital_and_regulation.md` §5 apply.

**8.5.3, 16 December 2026.** The initial internal budget draws on that
charter plan. Later December approvals bind future management comparisons
only. Preserve earlier targets through plan amendments and preserve all
regulatory deviation tests regardless of directors' support (18 §6.4).

## 8. End states and legacy

| End | Trigger |
|---|---|
| Failure | Bank closed by regulators (capital or liquidity) |
| Removed by the board | Board sentiment collapse (see `18_events_board_inbox_log.md` §6) |
| Sale | Player accepts an offer for the whole company |
| Retirement | Player chooses to retire (available after year 3) |

**8.5.6, 16 December 2026.** A dismissal ends live decisions and advances
with a separate `removed` status. Keep the closing bank and company for
inspection and save recovery. Only statutory closure produces the failure
record and resolution. It prevails if both triggers coincide. Parent
arrears alone end neither the franchise nor the CEO's tenure. Phase 11
retains comprehensive career events and legacy reporting.

Legacy summary: years in charge; total shareholder return / IRR to original investors;
franchise value (deposit premium-based); peak and final size; safety record (exam ratings,
enforcement history, worst capital point); community impact (CRA ratings, small business and
LMI lending); milestones; timeline with key decisions; comparison against peers founded at the
same time (AI de novos).

**8.8, 17 December 2026.** Start with no instruments. Formation alone
does not fund the parent. New debt is subject to the existing plan
and growth controls. Keep issuer default distinct from statutory
closure or dismissal. Neither pending support nor anticipated funding
can reopen a closed month.

## 9. Onboarding and guidance

Opening setup labels staffing in full-time equivalents. At opening explain
what cash remains after startup costs and investment in the first office.
After the first close explain the different leverage and risk-based capital
denominators, limited operating history and the effect on early returns.
Show “First month” until a trend can be drawn (19 §4.1).

- Month briefing in the first year explains what typically matters at that stage (deposit
  gathering, first loans, CECL day-1, burn rate, plan adherence, first exam, path to
  profitability, valuation allowance).
- Contextual "first time" explanations on each screen (dismissible; controlled by guidance
  level).
- No forced tutorial; a sandbox practice mode (seeded, consequences shown, no save) is
  optional.

**§5, 8.10.3, 17 December 2026.** Split founding cohorts by largest
remainder across the configured synthetic owners. Count positive accounts
only. One beneficial owner per record, one vote per share. Track employees
and directors by recurring account and new accredited syndicates by
offering. The exchange preserves the individual positions. These counts
do not decide registration or listing eligibility yet.

**§8, 8.12, 17 December 2026.** Public trading records a zero terminal
recovery on closure. Preserve the final record, earlier prices and votes.
A sponsor purchase ends public trading on separate consideration.
Shareholder advocacy and advisory votes have no direct sale or removal
authority. Public TSR spans observations and is distinct from the return
of an original investor through every private transaction.
