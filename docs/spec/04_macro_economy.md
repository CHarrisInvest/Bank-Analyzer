# 04 — Macro Economy

The economy is simulated from day one (July 2026), starting from actual June 2026 values supplied
in the data files. There is no historical replay. Cycles must vary in timing, length, and
severity; the near term should be reasonably forecastable and turning points should not be.

## 1. Variables

### 1.1 Core national variables (the Fed stress-test domestic set)

| Variable | Unit | Frequency in engine |
|---|---|---|
| Real GDP growth | % q/q annualized | Monthly latent, published quarterly (with revisions) |
| Nominal GDP growth | % q/q annualized | same |
| Real disposable personal income growth | % annualized | monthly |
| Nominal disposable personal income growth | % annualized | monthly |
| Unemployment rate (16+) | % | monthly |
| CPI-U inflation | % annualized | monthly |
| 3-month Treasury rate | % | monthly avg |
| 5-year Treasury yield | % | monthly avg |
| 10-year Treasury yield | % | monthly avg |
| 10-year BBB corporate yield | % | monthly avg |
| 30-year conforming fixed mortgage rate | % | monthly avg |
| Prime rate | % | monthly |
| House price index (national) | index | monthly |
| Commercial real estate price index | index | monthly |
| Equity price index (total market) | index | monthly |
| Equity volatility index | level | monthly avg |

### 1.2 Additional variables (drivers for specific products)

| Variable | Drives |
|---|---|
| Fed funds target range (upper/lower), effective rate, SOFR | Floating loans, deposit pricing, IORB, overnight funding |
| 1-month, 2-year, 30-year Treasury | Curve shape, CD pricing, securities |
| Existing and new home sales (SAAR) | Purchase mortgage volume |
| Housing starts / permits | Construction lending demand |
| New and used light-vehicle sales (SAAR), used-vehicle price index | Auto loan volume, auto LGD |
| Retail sales / PCE growth | Card spend, interchange, merchant volume |
| Consumer credit growth, personal saving rate | Consumer loan demand, deposit growth |
| Business investment growth | C&I demand, equipment leasing |
| Bank deposits growth (system M2 proxy) | Deposit TAM growth |
| Money market fund yield / assets | Deposit disintermediation pressure |
| Oil price | Energy-region factor |
| Farm commodity price index / farm income | Ag lending demand and credit |
| Senior loan officer net tightening (C&I, CRE, consumer) | Industry credit standards cycle, applicant mix |
| CRE vacancy (office, retail, industrial, multifamily) | CRE credit by property type |
| Bankruptcy filings index | Consumer credit |
| Consumer sentiment | Marketing response, deposit behavior |

## 2. Model structure

A monthly **regime-switching structural model** with stochastic shocks, calibrated to post-1985
U.S. history and stress-scenario shapes.

### 2.1 Business-cycle regime

States: `expansion_early`, `expansion_mid`, `expansion_late`, `recession`, `recovery`.
Transition probabilities are duration-dependent and state-dependent:

```
hazard_recession(t) = base_h * f(expansion_age) * g(imbalances) * shock_multiplier
f(age) = 1 + 0.015 * max(0, age_months - 36)          # hazard rises with age
g = exp( b1*credit_gap + b2*curve_inversion_months + b3*equity_overvaluation
         + b4*policy_tightness + b5*oil_shock )
```

Default calibration: long-run probability of being in recession ≈ 12–14% of months; mean
expansion length ≈ 7–9 years with wide dispersion (2–12 years); recession length 6–18 months
(mean ≈ 10).

Recession **severity** is drawn at onset from a mixture: mild (55%), moderate (30%), severe
(12%), extreme/crisis (3%), with peak unemployment increase targets of roughly +1.5, +3, +5, +7
percentage points and correlated asset-price drawdowns. Severity weights and frequencies scale
with the new-game **Economic volatility** setting (Calm / Historical / Turbulent).

Recession **type** is drawn independently and shapes which variables lead: demand/credit-led,
housing-led, CRE-led, financial-crisis (spreads, equity, VIX first), inflation/rate-shock
(policy-led, long rates up), energy/commodity, pandemic-style (sharp drop, fast rebound).

### 2.2 Real side

```
output_gap_t = ρ_g * output_gap_{t-1} + regime_drift(type, phase) + ε_g
real GDP growth = potential_growth + Δoutput_gap (annualized)
unemployment_t  = NAIRU_t − okun * output_gap_t + ε_u      (okun ≈ 0.5; NAIRU slow random walk)
real DPI growth = real GDP growth * β + transfers(regime) + ε
```

Potential growth ≈ 1.8–2.0% with slow drift. NAIRU ≈ 4.2% ± drift.

### 2.3 Prices

```
inflation_t = λ * inflation_{t-1} + (1−λ) * expectations_t + κ * output_gap_t
            + supply_shock_t (oil/food/tariff-type persistent AR(1) shocks) + ε_π
expectations_t anchored to 2% with credibility that erodes if inflation > 3.5% for > 12 months
nominal = real + inflation (for GDP and DPI)
```

### 2.4 Federal Reserve

- Decisions only in FOMC months (8/year) except emergency cuts when `crisis` flag and equity
  drawdown > 20% in a month or credit spreads spike > 200 bps.
- Rule with inertia and stance:
```
r*_t = neutral_real (≈0.75%, drifting) + inflation_expected
target = r*_t + 0.5*(inflation − 2) + 1.0*output_gap + stance_t
policy_t = round_to_25bps( policy_{t-1} + ψ * (target − policy_{t-1}) )   ψ ≈ 0.3 per meeting
```
- `stance_t` is a persistent latent (dovish ↔ hawkish) with occasional regime changes (e.g.,
  leadership change events), shown in the UI as the Fed tone gauge.
- Effective fed funds = lower bound + ~8 bps; IORB = upper bound − 10 bps; discount (primary
  credit) = upper bound; SOFR = EFFR ± small noise; prime = upper bound + 3.00%.
- Balance sheet (QT/QE) state affects term premium.

### 2.5 Yield curve

Nelson–Siegel factors driven by the expected policy path plus a stochastic term premium:
```
level   = average expected policy rate over 10y + term_premium
slope   = policy_now − level (mean-reverting toward expected path)
curvature small stochastic
yield(τ) = NS(level, slope, curvature; τ)  for τ ∈ {1m,3m,6m,1y,2y,3y,5y,7y,10y,20y,30y}
```
Term premium: AR(1) around 0.5% with shocks; rises with inflation uncertainty, fiscal events,
QT. Curve inversions emerge naturally before recessions in many (not all) paths.

### 2.6 Spreads and asset prices

```
BBB spread = base(≈1.4%) + a*VIX_excess + regime_add(recession: +1.0 to +4.0) + ε
10y BBB yield = 10y Treasury + BBB spread
mortgage rate = 10y Treasury + primary-secondary spread (1.4%–3.0%, widens with vol)
equity log-return_t = μ(regime) + σ(regime)*ε + jump (crash Poisson, size −10% to −35%)
VIX = mean-reverting (≈17) + function of realized volatility and drawdowns
HPI growth = momentum*prev + affordability term(mortgage payment / income vs norm)
           + supply term + regional/regime shocks              (monthly, smoothed)
CRE price growth = NOI growth(GDP, vacancy) − Δcap_rate(10y, BBB spread) + sector shocks
```

CRE is tracked by property type (office, retail, industrial, multifamily, hotel) with distinct
vacancy dynamics; office has a structural headwind parameter at game start.

### 2.7 Credit-cycle overlays

- Senior-loan-officer tightening index rises with recession probability and bank losses (it is
  partly endogenous: the industry's aggregate realized losses feed back into tightening).
- Applicant credit-quality distribution shifts down in downturns (fewer super-prime applicants
  for consumer credit; more watch-grade commercial borrowers).

## 3. Shocks and scenarios

Discrete shocks (Poisson arrivals per year, scaled by volatility setting): oil spike, financial
panic, rate shock (term premium +150 bps), fiscal standoff, pandemic-like, tariff/supply shock,
regional bank stress (2023-like: deposit flight from uninsured-heavy banks, spreads on bank debt),
CRE office crisis, ag commodity bust. Each shock has a signature: which variables move, lags, and
decay. Shocks can trigger regime transitions through the hazard function.

Calibration anchor: a severe draw should look like the Fed's 2026 severely adverse scenario
(unemployment up ~5.5 pp to ~10%, house prices −30%, CRE −39%, real GDP peak-to-trough ≈ −4.6%);
an extreme draw resembles 2008–2009.

## 4. Regional economy

Each county has a factor model:
```
x_county,t = α_c + β_c · national_t + Σ_k γ_c,k · sector_factor_k,t + η_msa,t + η_county,t
```
- `x` ∈ {employment growth, unemployment rate, personal income growth, HPI growth, CRE growth,
  population growth, deposit growth}.
- `β_c` and `γ_c,k` estimated in the pipeline from county history (LAUS, BEA, FHFA) with
  shrinkage to MSA/state estimates for small counties.
- Sector factors: energy (oil), agriculture (farm prices), manufacturing (business investment),
  tourism/leisure (consumer spending + disasters), technology/finance (equity market), government
  (fiscal), military, healthcare/education (stable). Exposures `γ` from CBP employment shares.
- MSA and county idiosyncratic terms are AR(1) with modest variance (counties nested in MSAs).
- Population growth uses Census trend + migration shocks correlated with house prices and jobs.

Regional variables feed county TAM growth, local credit losses (e.g., county unemployment and
HPI enter PD/LGD for loans located there), and branch-level deposit trends.

## 5. Natural disasters

Event probabilities per county per month from FEMA National Risk Index annualized frequencies
by hazard (hurricane, coastal/riverine flood, tornado, hail, wildfire, earthquake, winter storm),
with seasonality (hurricanes Jun–Nov peaking Aug–Oct; tornado Mar–Jun; wildfire Jun–Nov;
winter storm Dec–Mar). Severity drawn from a heavy-tailed distribution; footprint spans the hit
county and neighbors (hurricanes and floods often multi-county).

Effects (realistic, both negative and positive):
- Immediate: local employment and income dip, business interruption; property damage reduces
  collateral values for affected RE loans in proportion to damage × (1 − insured share);
  delinquency spikes (forbearance programs common, so defaults lag and many cure).
- Deposits: temporary inflows from insurance proceeds and federal aid in months 1–9
  (well documented after major hurricanes), then drawdown as rebuilding spends them.
- Lending: rebuilding drives construction, home improvement, and equipment loan demand for
  12–36 months; local HPI may rise if housing stock was destroyed.
- Branch operations: closures for days/weeks (cost, satisfaction effects), possible
  physical-damage expense.
- Insurance businesses (agency/underwriting) see claims and premium changes.
- Island territories carry elevated hurricane/typhoon exposure and higher operating costs.

**9.33.1, 11–19 and 29, 25 December 2026 (as built in Stage 33).** Storms strike in every game, drawn
once a month for the nation, and every bank in a struck county feels them. House prices do not rise.
Aid leaves in full over months 10 to 36, and rebuilding loans are asked for over months 3 to 36. Three
causes reach loans, each once: the damage owners bear (40%, one figure for every owner), late payers, and
lost jobs. An agency earns no contingent commission on a struck county that month. Community development
holdings take nothing, and the other banks' offices and collateral take nothing yet. Forecasts draw no
storm and go on with what has struck. Figures: `macro/shocks.json`.

## 6. Seasonality

Monthly seasonal indices for: purchase mortgage applications, home sales, auto sales, card spend
(Q4 peak, January trough), tax-refund deposit inflows (Feb–Apr), municipal deposit cycles
(property-tax months), agricultural loan draws (spring) and paydowns (harvest), construction
starts (spring/summer), commercial line utilization (Q4 inventory builds).

## 7. Starting state (June 2026)

`macro/initial-state.json` from the user's data files: latest values of all variables, recent
history (≥ 36 months monthly) for momentum terms, and an inferred regime (e.g.,
`expansion_late` with expansion age measured from the last NBER-style trough). The first months
of play should be consistent with the data's trajectory.

## 8. Consensus outlook (in-game "economist survey")

A fictional survey (placeholder name: *Lodestar Consensus Economic Survey*) published monthly:

- Quarterly forecasts for 8 quarters + annual for 3 years for: real GDP, unemployment, CPI,
  fed funds, 10y Treasury, mortgage rate, HPI, CRE, equity (year-end), plus recession
  probability (12-month).
- Construction: the model's conditional expectation **under the no-new-shock path**, blended
  with an extrapolative bias (consensus anchors on recent data), plus small forecaster noise.
- Turning-point realism: consensus lags. Recession probability rises only once leading
  indicators deteriorate and does not exceed ~60% until a recession is ~1–3 months old; it never
  includes unknown future shocks.
- Shown alongside a dispersion band (high/low forecaster), and the Fed's own projections
  (fictional "summary of projections" each Mar/Jun/Sep/Dec).
- Official recession dating ("Business Cycle Dating Committee" analog) announces peaks with a
  4–12 month lag.

## 9. Public data the game shows (with lags)

- GDP: advance estimate at month +1 after quarter end, revisions at +2 and +3.
- Unemployment, CPI, retail sales: monthly with 1-month lag.
- House prices: 2-month lag; CRE prices: quarterly with 1-quarter lag.
- Market prices (rates, equities, VIX, spreads): real-time (current month average).

## 10. UI: Economy section

Dashboard of all variables with history and consensus; Fed tone gauge and dot-plot-like
projections; recession-probability chart; regional heat map (unemployment, HPI growth, income
growth, permits) with drill-down; disaster tracker; "What's driving this?" explanations
generated from the model's decomposition (e.g., "Mortgage rates rose 40 bps this month:
10-year +25 bps, spread +15 bps on higher volatility").
