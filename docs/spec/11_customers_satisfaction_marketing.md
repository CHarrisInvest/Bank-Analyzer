# 11 — Customers, Satisfaction, Fees & Features, and Marketing

## 1. Customer model

Customers are tracked as **counts and averages** by bank × county × segment, not individuals
(except material borrowers in `07_lending_and_credit.md` §10).

| Segment | Tracked fields |
|---|---|
| Consumer households | Count; primary vs secondary relationship; product holdings vector (checking, savings, CD, card, mortgage, HELOC, auto, personal, wealth, insurance); average balances; digital adoption; age band mix; rate sensitivity mix |
| Small businesses (< $10M revenue) | Count; holdings (operating account, line, term, SBA, merchant, payroll/ACH, card); balances |
| Commercial (middle market) | Count; holdings incl. treasury management modules; balances; credit exposure |
| Municipal | Count; balances; collateral pledged |
| Wealth clients | Count; AUM; trust accounts; lending |

Relationships matter:
- **Products per household** (cross-sell) raise retention and lower rate sensitivity.
- **Primary relationship** (direct deposit, bill pay) raises NIB balances and interchange.
- Household LTV (not product LTV) is computed for marketing decisions.

### 1.1 Cross-sell

Monthly cross-sell conversions per product = existing customers without the product ×
propensity (segment, satisfaction, product fit, macro) × sales capacity (bankers, RMs) ×
CRM/marketing (email/CRM channel spend and tech tier). Cross-sell is the highest-ROI growth
lever and rewards scale and satisfaction.

## 2. Satisfaction

Two scores (0–100): **Retail** (consumer + small business) and **Commercial** (commercial,
municipal, wealth), plus optional per-business scores for wealth and insurance.

### 2.1 Target score

```
target = 65 + Σ contributions (then diminishing returns above +20: excess × 0.5; clamp 0..100)
```

| Driver | Contribution range | Notes |
|---|---|---|
| Deposit rate competitiveness (rate percentile vs market) | −10 … +10 | Matters most for rate-sensitive mix |
| Fee load (maintenance, overdraft, NSF, analysis fees vs market) | −12 … +2 | Overdraft above market is the largest negative |
| Features & digital experience (tech tier, mobile app, bank-network P2P payments, card controls, early direct deposit, RDC, budgeting tools) | −6 … +8 | Tech spend and platform tier |
| Service capacity (staff per account vs norm, wait times) | −8 … +5 | Staffing lever |
| Convenience (branch/ATM density in the customer's county, ATM fee reimbursement level) | −5 … +6 | |
| Relationship (products per household, banker coverage) | 0 … +5 | |
| Incidents (outage, breach, error, integration disruption, consent order, scandal) | −20 … 0 | Decaying shocks |
| Brand/community (sponsorships, CRA activity, local presence) | 0 … +3 | |
| Combination penalty | −7 | Below-market rates **and** high fees together |

### 2.2 Dynamics

Live score moves toward target each month: rising speed 4.4% of gap per month (≈ the original
1/8 per quarter), falling 7.2% per month (≈ 1/5 per quarter). Shocks apply immediately.

### 2.3 Effects

- Retention multiplier on deposit and loan attrition (piecewise; neutral at 65, ×0.5 at 0,
  ×1.06 at 100 on retention-adjusted growth, as in the original notes, extended to loans).
- Acquisition attraction (logit `β_sat` term).
- Cross-sell propensity (+/− up to 40%).
- Rate sensitivity: higher satisfaction reduces attrition response to rate gaps (κ reduced up
  to 30%), lowering effective betas.
- Run severity modifier.
- Complaints (CFPB complaint volume) and reputation events probability.
- Thresholds trigger log entries: below 50 (retention turning negative), below 35 (flight
  episodes), recovery above 60.

## 3. Fees and features (Customers → Fees & Features)

| Control | Options | Trade-off |
|---|---|---|
| Consumer checking maintenance fee | $0–$25 with waiver rules | Income vs satisfaction & acquisition |
| Overdraft fee / NSF fee / OD limit / daily cap / de minimis | Levels or custom | Income vs satisfaction; regulatory/reputation risk at high levels |
| Business account analysis | ECR rate, fee schedule | Commercial deposit attraction vs fee income |
| ATM fee reimbursement | None / $10 / $25 / unlimited | Satisfaction & convenience (esp. with few ATMs) vs cost (customers × usage × out-of-network fee) |
| Account incentives | Opening bonus ($100–$500), requirements | CAC, attracts bonus-chasers (higher churn) |
| Digital features | Feature list with cost (build vs vendor) | Satisfaction, acquisition (digital), operating cost |
| Wealth/brokerage premium features | Advanced charting, premium market data, robo-advisor, research | Charge (income) vs free (satisfaction, AUM growth) |
| Card rewards | None / basic / premium | Interchange share returned; acquisition, spend |
| Safe deposit boxes | Price | Small income; branch space |

Presets: No fees / Low / Medium / High (default Low for a de novo consumer bank). Each control
shows income impact, satisfaction impact, and peer range.

## 4. Marketing

Marketing operates as a **simultaneous game for shares of finite, segmented, macro-sized demand**,
cleared each month at endogenous channel prices. The model follows the original Part 6 and its
appendix, with monthly time steps and the adjustments below.

### 4.1 Channels

| Channel | Funnel role | Fits | Economics |
|---|---|---|---|
| Brand: TV, radio, outdoor, digital display, sponsorships | Awareness | All consumer, deposits | High fixed buys; adstock carryover 0.5–0.8/month for TV/OOH; builds brand stock |
| Local / branch signage, events, community | Presence | Retail deposits, SB, local mortgage | Tied to branch footprint |
| Direct mail (incl. prescreened credit offers) | Mid/bottom | Cards, personal, HELOC, CD promos | Per piece; 0.3–1% response |
| Paid search | Bottom | Mortgage, personal, HYSA, cards, SB | CPC auction per market (DMA≈MSA), congestion pricing |
| Paid social / video | Mid | Consumer deposits, cards, younger segments | CPM auction |
| Creator / influencer partnerships | Mid | Digital deposits, cards, financial-education content | Flat fee per campaign; high variance; UDAAP/disclosure review cost; reputation-event risk |
| Mobile in-app and push (own app) | Retention/cross-sell | Existing customers | Near-zero marginal cost; requires digital tier |
| Rate tables / aggregators | Bottom | Mortgage, CDs, HYSA, personal | Only effective if price is top-ranked; low loyalty |
| Lead purchase | Bottom | Mortgage, personal, insurance | Per lead; quality varies |
| Email / CRM / in-app | Retention/cross-sell | All to existing customers | Near-zero marginal cost; capped by base size |
| Referral & relationship (RMs, COIs, realtors/builders, dealers) | Relationship | Commercial, CRE, wealth, trust, mortgage, auto (dealer) | Producer time and referral fees, not media |
| Events & seminars | Relationship top | Commercial, wealth, treasury | Pipeline over quarters |
| Partnerships / co-brand / embedded | Distribution | Co-brand cards, POS lending, BaaS deposits | Revenue share |
| Content / SEO / financial education | Durable top | Digital products | Slow build, compounding |
| Rate promotions (pricing as marketing) | Deposits | CDs, MMDA, HYSA | Cost = incremental interest on whole tier unless new-money-only |

Product × channel fit matrix (0–1) in config; commercial/CRE mass-media fit ≈ 0.

For county deposits, customer and marketing leads use the same effective
price multiplier as the counter network (05 §5.1, P75.5). Digital quality
affects service and customer behavior. Paid acquisition cannot reopen a closed
counter or create an independent player national pool.

### 4.2 Response and clearing (monthly)

```
adstock_c = spend_c + carry_c · adstock_c,prev
eff_units_ic = spend_ic / CPC_c(market) ;   CPC_c = base_c · (Σ_i spend_ic / capacity_c)^e
response_ip = Σ_c fit_cp · Hill(eff_units_ic; Vmax_cp, K_cp, h)   × brand_multiplier_i
```
`response_ip` feeds the logit attraction (`05_markets_and_geography.md` §5). Then the funnel:
applications → approval (credit standards) → booking → retention. Channel lead quality affects
approval rates and early losses (bought leads and broad mail bring weaker credits).

### 4.3 Brand equity

Stock at county, MSA (media market), and national levels:
`brand_t = brand_{t−1} · (1 − decay) + α · brand_spend_effect + presence_effect + satisfaction_effect + size_effect`.
Decay ≈ 1.2–1.6% per month. Brand multiplies performance-channel response (multi-touch synergy)
and lowers CAC.

### 4.4 Modes

- **Simple**: one budget slider (e.g., 0–1.5% of assets annualized, with peer markers) and an
  emphasis preset: Balanced, Deposit growth, Loan growth, Fee businesses, Brand building,
  Defend & retain. Geographic focus: Current footprint / Footprint + expansion markets /
  National digital.
- **Advanced**: budget by product × channel × geography (MSA media markets), acquire vs retain
  split, segment targeting, campaign calendar (e.g., CD special for 3 months), creative refresh
  (fights fatigue).

### 4.5 Projections and measurement

For each budget line the UI shows projected applications/accounts/balances, marginal CAC,
average CAC, household LTV, payback months, and incremental lift over the organic baseline. After
the month, observed results are shown **with measurement noise and attribution bias**
(last-touch view by default, with a toggle to the model's "true incremental" view only after
investing in marketing analytics — a deliberate realism trade-off).

### 4.6 Compliance overlay

Reg DD/Reg Z disclosure costs per campaign; fair-lending flag if lending marketing systematically
avoids LMI counties in the footprint (CRA/fair lending risk); TCPA/CAN-SPAM constraints on
outbound channels; UDAAP risk for teaser-heavy promotions (event probability).

## 5. AI bank marketing

AI banks set budgets and emphasis from their goal weights and archetypes
(`14_ai_banks_and_competition.md` §4) with partial adjustment, budget caps tied to earnings and
capital, and lagged, noisy observation of results. Their combined spend drives channel prices.
