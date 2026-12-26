# 14 — AI Banks, Credit Unions, and Competition

Every FDIC-insured institution in the June 2026 SOD (4,249) is a fully simulated agent with its
own balance sheet, P&L, customers, branches, policies, and goals, under a fictional name. Holding
companies (3,348 top-level HC IDs in SOD) own one or more banks and nonbank subsidiaries.
Credit unions are lightweight competitors.

## 1. Design principle: revealed strategy and continuation

Each AI bank starts as a faithful clone of itself: its recent financial statements reveal the
choices that produced them (pricing posture, deposit beta, underwriting appetite, fee
orientation, marketing intensity, cost discipline, capital posture). Absent shocks, it keeps doing
what it has been doing. It diverges only when conditions force it to (macro shocks, credit
cycle, competitor moves, player actions, distress), and then gradually.

**8.7, 17 December 2026.** In a game, filing banks with at least
$10B in assets obtain and retain bank coverage. Seed from available
filings and use the same quarterly lag and momentum as 15 §7. Use
the existing charge-off series, past-due balance, loan books,
twelve-month income ring and current book balances. Use NI as core
proxy, current loans for the charge-off base, borrowings plus brokered
deposits over assets and cash plus 85% of marked securities against
30% of deposits for coverage. County breadth is unknown. Hold service
fees inside existing operating costs. Price the ordinary unsecured
portion only, exclude emergency balances and respect the inherited
opening debt floor. Keep filing-only replays outside these game
mandates. No synthetic parent books, capital structure or exam release.

## 2. Seeding from call reports and Y-9C (pipeline)

### 2.1 Normalize

- Use 2021Q4–2026Q2 (minimum 2024Q2–2026Q2). Trailing 4–8 quarter averages for run-rates.
- Strip one-timers: securities gains/losses, merger charges, goodwill impairment, large reserve
  releases/builds above trend, DTA valuation swings, bargain purchase gains.
- Stock vs flow: balance items period-end (and averages where reported); income annualized.

**Reporting from the simulation (P75.3).** Each bank has a rolling year in dollars.
Seed 12 slots with one twelfth of annual flows and opening balance proxies. Replace
one slot per month. The starting loss estimate applies each book's nonnegative
reported loss rate to its opening balance. Simulated losses include the modeled
recovery immediately. The series has no separate realized recovery stream, exempt
interest detail or month-end loan history.

For each bank use annual book NII over average earning assets (loans, debt securities,
cash and other earning lines), net income over average assets, expenses over book
NII plus noninterest income and net losses over closing loans. Use the same available
bases for the player comparison (20 §2.1). Preserve the original aggregate calibration
ratios of sums and their zero defaults separately from individual bank quartiles.

**Fee income by business (9.34.25 and 34–41, 26 December 2026).** In a game each fee dollar a bank filed is
placed once: account charges, trust, brokerage and insurance, mortgage banking or trading, where its own
report shows one with something to move it, or the rest, which stays its share of assets. A business earns on
domestic deposits, client assets, the wealth and premiums of its counties, home lending, or trading assets.
A replay keeps the filed yield. Reasons by line: `industry/businesses.json`, `catalog`.

### 2.2 Revealed parameters

| Parameter | Derivation |
|---|---|
| Deposit beta by product | Δ cost of interest-bearing deposits (RI 2.a / avg IB deposits) vs Δ fed funds over 2022Q1–2023Q4 (hikes) and 2024Q3–2025Q4 (cuts); product-level via RC-E mix |
| Deposit mix & stickiness | NIB share, time-deposit share, brokered share, uninsured estimate (RC-O memoranda), deposit growth volatility |
| Pricing posture (deposits) | Cost of IB deposits vs peer percentile (UBPR peer groups or computed peers) |
| Loan mix & concentration | RC-C shares; CRE/capital ratios; ag share; consumer share |
| Loan pricing posture | Loan yield by category vs peer percentile, controlling for mix |
| Underwriting appetite | Yield percentile + NCO history (RI-B) + past-due/nonaccrual (RC-N) → tier distribution and standards level |
| Fee orientation | Service charges / deposits; fiduciary income / estimated AUM; mortgage banking (5.f + 5.i) / originations; noninterest income / assets |
| Marketing intensity | Advertising & marketing (RI-E/HI-M) / assets |
| Cost discipline / management quality | Efficiency ratio and comp/revenue vs peer, residual after size and mix |
| Capital posture | Operating leverage and CET1 vs minimums; dividend payout and buyback history |
| ALM posture | Securities share, AFS/HTM split, maturity/repricing data (RC-B memoranda, RC-C memoranda), fixed vs floating, unrealized losses |
| Growth posture | Asset, loan, deposit growth trends vs market growth in footprint |
| Businesses present | Nonzero fiduciary income (trust), 5.d lines (brokerage/insurance), 5.f/5.i (mortgage banking), card balances, NIC nonbank subs |

Low-confidence fields (proxied) are flagged and anchored to peer medians.

### 2.3 Cohorts and customers at start

Loan cohorts initialized by product × tier × seasoning bucket from balances, growth history
(recent growth → younger cohorts), and past-due/nonaccrual (cohorts already delinquent).
Customers per county derived from adjusted deposits per county and segment averages.

### 2.4 Backtest gate

Initialize from 2024Q2 data, run the sim forward 8 quarters with the actual macro history
(test harness only) and continuation priors, and compare to reported 2026Q2 values: core NIM
±15 bps, efficiency ±4 pts, loan and deposit growth ±4 pts, NCO rate ±15 bps, leverage ratio
±50 bps for ≥ 80% of banks by count and ≥ 90% by assets. Out-of-band banks: revisit
normalization or peer-anchor parameters. (See `22_calibration_and_validation.md`.)

## 3. Goals and archetypes

Each bank has goal weights over: **profitability**, **asset growth**, **deposit growth**,
**shareholder return**, **safety & soundness** (from the notes), plus **independence**
(resistance to being acquired). Weights are inferred (e.g., fast growth + high marketing →
growth weight; high capital + low growth + high payout → safety/return).

Archetypes (labels for behavior bundles; banks can blend):

| Archetype | Signature |
|---|---|
| Relationship commercial | Low media spend, RM-heavy, commercial deposits, TM capability |
| Retail deposit franchise | Branch-dense, low betas, fee income from deposits |
| Rate-buyer / growth | High deposit rates, fast growth, wholesale reliance, thinner capital |
| Ag/rural lender | Farm concentration, seasonal liquidity, stable deposits |
| Mortgage-centric thrift | Residential heavy, liability-sensitive, rate-risk exposed |
| CRE specialist | High CRE/capital, construction exposure |
| Wealth/private bank | Trust/wealth income, high-balance deposits |
| Digital/national | Branch-light, national deposits, consumer/card lending |
| Niche specialist | SBA, warehouse, fund finance, BaaS |
| Perennial underperformer | Small, inefficient, high capital, low ROA, family/insider controlled, resists sale, rarely fails |
| Money-center / super-regional | All businesses, national brand, scale |

## 4. Decision policies

### 4.1 Monthly (tactical)

- **Deposit rates**: target funding need (loan growth plan − deposit growth) and margin goal;
  set posture relative to market with inertia: `posture_t = posture_{t−1} + λ (target − posture_{t−1})`,
  λ 0.2–0.5 by archetype; react to the player and others only through lagged rate surveys.
- **Loan pricing & standards**: by goal weights, capital headroom, liquidity, and credit-cycle
  signals (rising NCOs → tighten); standards also follow the industry tightening index.
- **Marketing**: budget = base intensity × growth gap × affordability (earnings, capital);
  channel mix by archetype; partial adjustment ≤ 15%/month; observes own results with noise.
- **Liquidity**: own contingency waterfall with archetype-specific preferences.

The implemented deposit contest (05 §5.1) measures incumbent moves from
their accustomed pricing, including through national pools. Office capacity
on a new entrant’s level premium does not rescale incumbent growth targets
or their historical betas. A competitor paying more can increase switching
and reduce another bank’s share of those switching at the same time.

**Nondeposit repricing (P75.6.1).** For borrowed money and other earning
assets separately, take the initial yield from each bank's model and add
the configured borrowing pass-through times the change in the policy
rate from the opening reference. Floor the result at zero. Retain the
same decision lag, emergency spread, deposit anchors, deposit adjustment
speeds, resetting loan cohorts and securities ladder. A fall through the
floor cannot reset the spread on the way back up. See 22 §4.1.

**Fee businesses, monthly (9.34.27, 37 and 38).** A share of the clients of every bank and outside provider move
each month and choose by each one's standing at the opening and by how it is liked; a bank short of capital
draws none. What the player's desks win comes off them once.

### 4.2 Quarterly (operational)

Dividends (target payout, buffer constraints), buybacks (if public and excess capital),
securities strategy (duration target vs rate view = consensus with archetype bias), branch
openings/closings (opportunity scores in/near footprint vs branch economics), hiring plans,
loan sales/participations to manage concentrations, CECL Q-factors (cautious vs aggressive).

**8.6.4.** Preserve 6.1.8, 6.4.8 and 6.13. The player schedule in 15 §4
requires a register and legal books unavailable for AI agents. Continue
using the AI quarter earnings proxy, enforcement holds, leverage plan,
de novo limits and filing-based taxes. Preserve the replay path.

**Fee businesses, quarterly (9.34.42).** Each one's people move a tenth at most toward what its income calls for.
Between quarters they do 15% over their usual work and the rest goes to others. What is paid away moves at once.

### 4.3 Annual (strategic)

Market entry/exit, launching businesses (by archetype and size, matching realistic adoption
curves: e.g., trust adoption probability rises with assets and wealth pools in footprint), HC
formation/FHC election, M&A appetite (buyer, seller, or neither), capital raises, listing changes,
technology refresh, charter changes.

**Fee businesses, yearly (9.34.43–48).** Each January a bank may start one of trust, brokerage and insurance or
mortgage banking, by how common it is among banks of its kind and how rich its counties are, on what it knew
in December. One that lost money two calendar years running is wound down over twelve months. A failed bank's
go to the buyer of the whole bank once, or end.

### 4.4 Bounded rationality and stability

- Agents use the consensus outlook and lagged data; they misjudge turning points like humans.
- Noise and inertia prevent synchronized herding; profit discipline ends deposit wars when
  marginal cost exceeds value; budget caps tie to earnings.
- Management quality (latent, persistent) affects execution: forecast error, operational
  losses, integration success, exam outcomes.

### 4.5 Distress behavior (turnaround mode)

Triggered by observable conditions (Texas ratio > 50%, NCOs rising sharply, capital buffer
eroding, enforcement action, liquidity stress): cut costs, tighten credit, shrink balance sheet,
sell assets/branches/businesses (marketplace listings), raise capital (dilutive), suspend
dividends, seek a buyer. Mean reversion applies to unsustainable outliers (abnormal margins or
loss rates drift toward peer norms over 4–8 quarters).

### 4.6 Credit continuation (Phase 4.6, 6.13.6, P75.7)

A book has
one representative product, six seasoning buckets and, in games, a pooled
tier mix and within-tier risk adjustment. Record means filed annual losses
divided by modeled losses, within configured limits. Use the same surviving
principal as the grid after the first payments, including in the peer pool
and when initializing stages with filed excess. The asymmetric record fade
in industry/books.json supersedes the generic 4–8 quarter rule above.
Apply the record at initial conditions. Allocate extra cycle hazard by
relative standing and concentration, normalized on paying exposures. A
small book can experience discrete losses. Use simple misses on the
remainder after troubled entries (07 §17). Runoff is book-wide. Scale
stages back if needed and clear them on extinction before new production.

Allocate initial allowance by balance and loss weights. The target starts
at filed allocated coverage times closing principal. Multiply by
1 + 0.25 × (min(30, outlook) − 1), where outlook is aggregate annualized
modeled loss for this book divided by its starting expectation. Use one
for a missing positive observation or denominator. This is a rate ratio,
independent of the bank's record and subject to shifts in age and mix.
Move a quarter of the distance monthly, bounding funded ACL between zero
and surviving principal. Provision equals this change plus net losses.
The cap changes neither migration nor loss severity. The bank-wide
allowance filed without loans remains unallocated economically (kept on
the first book per initialization). No new credit estimate is imputed.
This approach cannot replicate detailed player lifetime CECL or simulate
a separate recovery cash calendar. See 22 §5.2.

## 5. Failures (emergent)

No scripted failures. Failures emerge from capital or liquidity breaches given heterogeneous
risk profiles and correlated shocks. Under 6.12.1, 6.12.5 and 6.13.7, quiet years
average at most six failures. Mild and moderate recession windows have at most
50 in their worst year, including two years of aftermath. Report severe game
recessions by type. Hold the forced severe scenario to 2–4% in the worst year
(22 §4). Keep the historical comparisons (2 in 2024, 2 in 2025, 6 in 2026
through September, peak of 157 in 2010) and the original orders of magnitude
(tens in a moderate recession, 100+ at a severe peak) as context. The player
sees FDIC resolution events in the log and gets invitations when eligible.

**8.8.6, 17 December 2026.** Use existing filing debt and coverage.
A secondary purchase changes the outside holder. Leave aggregate
AI liabilities, interest, assessment, capital, tax and historical
replay intact. No second proceeds or inferred AI parent. Under 6.8.5
subordinated debt stays with the receiver even in a whole-bank sale.
Flag the failed issuer on resolution and write off cost and accrued
interest net of modeled recovery in the next open period. Preserve
public information timing and 5.9.14. General AI raises remain Stage 13.

**8.9.5, 17 December 2026.** The valuation panel uses only the last
available simulated filings and carried tax rates. The five largest
noninterest flows and sensitivity remain visible even when a nearest
peer median is insensitive to them. This is a current size cohort.
Preserve the distinct opening-cohort experiment in
[Phase 7.5 Stage 10](phase_75_stage_10.md). No price, share register,
fee correction or feedback to industry behavior arises from the panel.

## 6. AI mergers and acquisitions

- Sellers: succession-driven small banks (age of leadership proxy from tenure), underperformers
  with low independence weight, distressed banks, banks near costly thresholds, mutuals
  converting.
- Buyers: banks with capital headroom, good CAMELS/CRA, strategic fit (geographic overlap or
  adjacency, product fit), acquisition-oriented archetypes.
- Matching each quarter with pricing from valuation (P/TBV, deposit premium, earnings) and
  competition among bidders (the player may compete).
- Target industry consolidation: roughly 3–5% of institutions per year in normal times (more
  than 150 bank deals were announced in 2025); fewer in crises (except failed-bank deals).
- Divestitures required by antitrust screens create branch listings.
- AI banks can bid for the player's listed assets and may approach the player with offers.

## 7. De novo entrants

- Entry rate depends on economic conditions, bank valuations (high P/TBV encourages formation),
  and underserved opportunity scores. Recent history: only 4–5 de novo
  banks opened in 2025 (sources differ) and the pace increased in 2026; normal-times target 5–15/year in game, up to
  20–40 in strong regulatory/economic climates.
- Location: high-growth or underserved counties; typical capital $20–50M; start as single
  branch; follow realistic growth paths (deposits, branches, LPOs, HC formation, product
  expansion, eventual sale or growth).
- Initial deposits and loans of entrants **add to** market TAM in their county (organizers bring
  relationships), partly drawn from incumbents.

## 8. Credit unions (minimal detail)

Each federally insured credit union is a lightweight competitor:

| Field | Use |
|---|---|
| Fake name, HQ county, branch counties | Presence and convenience |
| Shares & deposits (total and by county allocation) | Deposit market share |
| Loans by type (auto, mortgage, card, other consumer, member business) | Consumer loan shares |
| Members, growth trend | Growth dynamics |
| Pricing posture | Deposit rates typically above bank median by 10–30 bps; consumer loan rates below by 25–75 bps (tax exemption, member focus) |
| Field of membership type (community vs select employee groups) | Reach breadth |

Dynamics: total shares grow with county deposit growth adjusted by pricing posture and a
persistent CU-specific drift; CU consolidation events (mergers among CUs, ~3–4% of CUs per year);
occasional CU acquisitions of small banks (a real trend) as an event that removes a bank and
transfers its deposits/loans to the CU. CUs have no full balance sheet, no capital model, and do
not fail in the sim (a distressed CU simply merges into another).

## 9. Non-bank competitors

Aggregate shares per product and market (`05_markets_and_geography.md` §3.4) with macro-driven
dynamics. They compete through the `A_outside` attraction term and drive realistic limits on how
much share banks can win (e.g., mortgage originations, auto, personal loans, ag via Farm Credit,
CRE via private credit/CMBS/insurers, deposits vs money market funds).

## 10. Information sets

| Information | Player sees | AI sees |
|---|---|---|
| Competitor call reports | Quarterly, 1-month lag | Same |
| Posted rates (county surveys) | Previous month | Previous month |
| Competitor marketing spend | No (estimated share of voice only) | No |
| Competitor CAMELS | No (inferred from enforcement actions, which are public when formal) | No |
| Stock prices (public banks) | Monthly | Monthly |
| Deals | On announcement | On announcement |

**8.5.2, 16 December 2026.** Use only open established filers in the
same asset band for the player's quarterly peer comparison. Require at
least eight comparables, the low end of 20 §6's group size, to avoid
letting a few observations set executive rewards. Average
each bank's annualized earnings over available monthly assets in the
rolling window and its latest all-in equity ratio. No peer contribution
where observations are missing. Retain the last observed comparison
when a projection omits the industry. AI banks continue to act through
their capital targets, operating budgets, examination, remediation and
turnaround rules. Filing data supply no director registers, CEO votes or
authority to issue capital. Preserve filing-based expenses, tax and replay.

**8.12.6, 17 December 2026.** A player's June relative size rank uses
the dated comparison file of 15 §8.1. Use dollar book equity only as a
proxy. No stock series, issued shares, investor positions or capital
raising are inferred for competitors. Include losses and fee-heavy banks
under the existing selection rules. Keep the P75.10 fee sensitivity.
The sector factor is modeled from macro conditions and public failure
counts independently of this cross-sectional rank.

### §§4.2–4.5 capital access (8.13.7, 17 December 2026)

Outside driven paths, at each completed year of play consider a raise
when the bank's existing capital plan has reached full growth restraint.
Use reported leverage exposure including the effect of new cash on the
denominator, grossed up for costs. Market the book one quarter. Use
then-observable prior results, management grade, business tightening
and all-in capital. No issue after closure, under a consent order,
on critical capital, on exhausted all-in Tier 1, after recovery to
target or below the minimum subscription. Leave unsuccessful attempts
visible. A viable placement may still be insufficient. Measure the
dilution proxy against discounted all-in capital without reconstructing
owners. Book net whole dollars to cash and common equity before monthly
funding and resolution. Include the increase once in CET1. Keep
retained earnings, deposits and the filed tax model separate. Never
assume a group, historical issuance, share count or market price. Leave
forced paths and filing backtests alone. See 6.13.8 and Appendix B.
