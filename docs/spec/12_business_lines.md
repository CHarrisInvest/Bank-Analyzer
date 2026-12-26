# 12 — Business Lines, Products, Services, and Add-ons

## 1. Principles

1. **Hard gates only where the law requires them** (charter powers, holding company/FHC status,
   licenses, regulatory approvals, capital/CAMELS conditions). Everything else is available at
   any size, with a visible **recommendation note** (e.g., "Typically profitable above $750M in
   assets or 2,000 commercial relationships; most banks under $300M partner instead") and a
   break-even estimate.
2. **Four ways to start** most businesses:
   - **Partner** (revenue share with a third party; low cost, low margin, low control; fastest)
   - **Build** (hire a minimum team, buy platform; J-curve; full margin at scale)
   - **Lift-out** (hire an established team from a competitor; faster ramp, signing costs,
     possible litigation/non-solicit friction, brings some book)
   - **Buy** (acquire a business or book from the marketplace; instant scale; integration risk)
3. **Lead times**: a new business takes **2 quarters** to launch (licensing/approvals may add
   more); an add-on to an existing business takes **1 quarter**; partnerships 1 quarter.
4. Each business is a config entry using the staffing-template + cost model (roles, min team,
   capacity per producer, revenue per unit, payout, fixed/step/per-unit costs, ramp, macro
   factors, synergies, add-ons). Revenue engines are registered by family key.
5. Every business has its own P&L, KPIs, and profitability (FTP + allocations) in Reports.

## 2. Business-line config schema (summary; full in Appendix A)

```
id, name, family, entity: bank|bank_sub|bhc_sub|fhc_sub, legal_gates[], approvals[],
licenses[{name, cost, delay_months}], recommended{min_assets, min_customers, note},
launch_modes{partner|build|liftout|buy: {cost, delay, ramp_months, initial_volume, rev_share}},
volume_metric, revenue_model{type, rate|fee_schedule, drivers[]},
staffing{min_team, producer_role, capacity_per_producer, support_ratio, mgmt_ratio, payout},
costs{fixed{}, per_unit{}, step[]}, capital{risk_weight|rbc}, macro_factors[],
synergies[], addons[{id, prereqs, cost, delay_months, effects}], kpis[], exit{sale_multiple_basis}
```

## 3. Catalog

Legend for entity: **B** bank (or bank subsidiary), **H** BHC nonbank subsidiary, **F** FHC
subsidiary. "Rec." = recommendation note (soft), not a lock.

| # | Business | Entity | Legal gate | Rec. scale (soft) | Main revenue (call report) |
|---|---|---|---|---|---|
| 1 | Consumer deposits & debit | B | — | Any | 5.b service charges; 5.l interchange; NII |
| 2 | Business deposits & cash management basics (RDC, ACH, online banking) | B | — | Any | 5.b analysis fees; NII |
| 3 | Treasury management (advanced: positive pay, lockbox, wires, sweeps, ARP, integrated payables, ECR) | B | — | ≥ $300M assets or ≥ 150 commercial clients | 5.b, 5.l |
| 4 | Merchant services (referral → ISO partnership → own acquiring) | B / H | Own acquiring: network sponsorship & PCI | Own acquiring ≥ $1B processing volume | 5.l |
| 5 | Credit cards — agent bank program | B | — | Any | 5.l rev share |
| 6 | Credit cards — own issuing (consumer/business), rewards | B | — | ≥ 25k accounts | 1.a interest; 5.l interchange; fees |
| 7 | Consumer lending (auto direct, personal, student partner) | B | — | Any | 1.a |
| 8 | Indirect auto / dealer finance | B | — | ≥ $500M assets (dealer coverage staff) | 1.a; dealer reserve expense |
| 9 | Residential mortgage — portfolio | B | — | Any | 1.a |
| 10 | Mortgage banking (originate-to-sell, GSE seller/servicer) | B / H | GSE approvals (1 quarter), state licensing for nonbank sub | ≥ $250M/yr originations | 5.i gain on sale |
| 11 | Mortgage servicing (retained MSRs; subservicing) | B / H | GSE servicer approval | ≥ 5,000 loans serviced | 5.f net servicing fees |
| 12 | FHA/VA/USDA lending; Ginnie Mae issuer | B / H | HUD/VA approval; Ginnie issuer approval (net worth) | ≥ $500M/yr | 5.i, 5.f |
| 13 | Mortgage warehouse lending | B | — | ≥ $1B assets | 1.a, fees |
| 14 | Commercial lending (C&I, CRE, construction) | B | — | Any | 1.a, loan fees |
| 15 | SBA lending (7(a), 504), USDA B&I | B | SBA lender approval; PLP after track record | ≥ 20 loans/yr for 7(a) desk | 1.a; 5.i premiums; 5.f servicing |
| 16 | Agricultural lending | B | — | Any (rural focus) | 1.a |
| 17 | Asset-based lending | B | — | ≥ $2B assets | 1.a, fees |
| 18 | Equipment leasing (bank direct or leasing company) | B / H | — | ≥ $500M assets | 1.b lease income |
| 19 | NDFI / fund finance / specialty lending | B | — | ≥ $5B assets | 1.a |
| 20 | Loan syndications (agent) and participations desk | B | — | ≥ $3B assets | 5.l fees |
| 21 | Customer interest-rate derivatives | B | Swap dealer de minimis | ≥ $1B assets | 5.l / trading revenue |
| 22 | Public finance (municipal deposits & loans) | B | Collateral pledging | Any | NII |
| 23 | Correspondent banking (services to other banks) | B | — | ≥ $5B assets | 5.l, NII |
| 24 | Trust department (personal trust, estates, custody, employee benefit) | B | Trust powers (3–6 months); qualified trust officer | ≥ $300M assets or ≥ $250M AUM potential | 5.a fiduciary |
| 25 | Wealth management / private banking (advisory) | B / H (RIA) | RIA registration for sub (1 quarter) | ≥ $100M AUM | 5.a or 5.l advisory |
| 26 | Retail brokerage — networking arrangement with third-party broker-dealer | B | Networking arrangement rules | Any | 5.d.(1) rev share |
| 27 | Broker-dealer subsidiary (own) | H / F | FINRA membership (6 months), net capital | ≥ $500M client assets | 5.d.(1), (2) |
| 28 | Annuity sales | B / H | Insurance licensing | Any with brokerage | 5.d.(3) |
| 29 | Credit-related insurance / debt protection | B | — | Any | 5.d.(5) |
| 30 | Insurance agency (P&C, life/health, benefits) | B (place < 5,000 pop.), H (limited), F (full) | State agency licenses | ≥ $3M premiums placed | 5.d.(5) |
| 31 | Insurance underwriting | F | State insurance license; statutory capital (RBC) | Very large | 5.d.(4)-like underwriting income |
| 32 | Investment banking / M&A advisory / debt placement | F (B for bank-eligible securities) | Broker-dealer; FHC for all-securities underwriting | ≥ $10B assets | 5.d.(2) |
| 33 | Municipal underwriting (bank-eligible) | B / H | Municipal securities dealer registration | ≥ $5B assets | 5.d.(2) |
| 34 | Securitization program | B | Risk retention, rating, trustee | ≥ $250–500M issuance | 5.g |
| 35 | BaaS / sponsor bank | B | Heightened third-party risk program | ≥ $500M assets | Program fees 5.l; deposits |
| 36 | Prepaid & payroll cards; HSA custody | B | HSA non-bank trustee rules n/a for banks | ≥ 10k accounts | 5.l, deposits |
| 37 | Community development corporation / LIHTC & NMTC investing | B / H | Public welfare investment limit (15% of capital and surplus) | Any | Tax credits; CRA |
| 38 | Title / settlement services | F (H limited) | State title licensing | With mortgage scale | 5.l |
| 39 | Merchant banking (private equity investments) | F | Volcker covered-fund limits | Very large | Gains (5.l / other) |
| 40 | Data processing / tech services to other banks | H | — | ≥ $10B assets | 5.l |
| 41 | BOLI (investment) | B | ≤ 25% of Tier 1 + ACL (supervisory guideline) | Any profitable | 5.l BOLI earnings (tax-free) |
| 42 | Safe deposit boxes, check printing, ATM network surcharge income | B | — | Any | 5.l |

## 4. Family details

### 4.1 Deposits & payments franchise

- **Debit cards**: active cards per checking account (0.6–0.85), transactions per active card
  per month (20–30, macro-sensitive), interchange per transaction (exempt ≈ $0.52; covered ≈
  $0.24), network fees ≈ $0.13 per transaction, processing $0.03–0.06, fraud losses ≈ 1.5–2 bps
  of purchase volume, card production and issuance costs.
- **ATMs**: own fleet (fixed + maintenance per ATM, surcharge and interchange income), network
  membership (surcharge-free network fee), reimbursement policy (cost per customer use).
- **Treasury management modules** (add-ons, 1 quarter each): ACH origination, positive pay,
  remote deposit capture, wires (domestic/international), lockbox, sweep (repo or MMF),
  account reconciliation, integrated payables, commercial card. Revenue via analysis fees
  (offset by ECR) and hard fees; drives commercial deposit attraction (`capability` term) and
  stickiness.
- **Merchant services**: referral (bank earns referral bounty and residual ~10–25% of net
  revenue; no risk), ISO/sponsor partnership (higher share, some chargeback risk), own
  acquiring (full margin of ~30–60 bps on volume net of interchange pass-through, heavy platform
  and compliance costs, chargeback/merchant fraud risk).
- **BaaS sponsor bank**: partner pipeline (quarterly offers like indirect programs), program
  fees per account, deposit inflows (concentrated, operational but partner-dependent), BSA/AML
  intensity (high compliance floor), consent-order risk if under-invested.

### 4.2 Cards

- **Agent bank program**: bank brands cards issued by a partner; bank earns per-account and
  revenue share (~10–20 bps of spend + bounty), no balance sheet.
- **Own issuing**: processor relationship, rewards program choice (none/cash back 1–2%/premium),
  APR margin over prime, annual fees, credit-line management, collections; cardholder spend
  drives interchange (~1.8–2.2% of purchase volume for credit), rewards cost, network fees;
  revolve rate drives interest income; credit losses high and cyclical.

### 4.3 Mortgage banking and servicing

- Channels: retail LOs (commission ~75–125 bps), consumer direct (digital), correspondent
  (buy closed loans), wholesale/broker (price to brokers).
- Volume is violently rate-driven (refi S-curve + purchase market). LO headcount lags
  (hire/fire speed), so a player who does not cut staff as rates rise bleeds (core mechanic).
- Gain on sale margin varies with capacity utilization industry-wide (wide when industry
  capacity is short in refi booms; tight in slumps).
- Servicing: fee ~25 bps (conventional) / 44 bps (Ginnie, older), float on escrow (NIB
  deposits), ancillary fees, cost per loan ($60–$200/yr performing; $1,000+ delinquent), MSR
  amortization/impairment rising as rates fall (prepay) — servicing is the counter-cyclical
  hedge to origination. Subservicing for others as a scale business.
- Warehouse lending to independent mortgage companies: floating, short-duration, volume tied to
  mortgage cycle.

### 4.4 Wealth, trust, and brokerage

- **AUM fee schedules**: tiered (e.g., 1.00% first $1M, 0.75% next $4M, 0.50% above);
  fiduciary minimum fees; trust/estate settlement fees; custody bps; employee benefit plan
  administration per participant.
- **Flows**: new AUM from (a) cross-sell from bank customers (wealth proxies in footprint), (b)
  COI referrals (attorneys, CPAs), (c) lift-outs, (d) acquisitions; outflows from client
  attrition (performance, service, advisor departures) and distributions (age); market
  movement with equity/bond indices by allocation.
- **Brokerage**: starting a brokerage gives basic equity trading only. Add-ons (1 quarter
  each): insured cash sweep program (sweeps client cash into the bank's deposits — a deposit
  growth engine that scales with AUM; sweep rate setting trades NIM vs client satisfaction and
  advisor competitiveness), options trading, margin lending (Reg T), securities-based lines of
  credit (via bank), crypto trading (via partner; volatile volume and reputational/regulatory
  risk), managed accounts/robo-advisor, premium research/market data (charge or free for
  satisfaction), annuity desk. Brokerage on its own may be unprofitable at small scale but
  raises deposit-customer satisfaction and cross-sell.
- Networking arrangement (bank-based investment program with a third-party BD) is the small-bank
  path: 30–40% revenue share to the bank, low fixed cost.
- **Funds** (add-ons at scale): collective investment funds run by the trust department
  (common/collective trust funds for trust and retirement-plan clients) and proprietary mutual
  fund or model-portfolio advisory through the RIA subsidiary. Revenue: management fees on fund
  AUM; costs: portfolio managers, fund administration, compliance. Raises margin on existing AUM
  and attracts retirement-plan mandates.

### 4.5 Insurance

- Bank-level: credit-related insurance/debt protection; full agency only if the bank is located
  in a place with population < 5,000 (national banks; state law varies) — the county card shows
  small-place eligibility as a proxy.
- BHC: limited insurance agency activities; FHC: full agency and underwriting.
- Agency economics: commissions 10–20% of premiums (P&C personal/commercial, benefits,
  life/health), contingency bonuses, producer payouts 25–40%, high retention (book stickiness
  85–92%), agency acquisitions priced at multiples of revenue/EBITDA (common, realistic growth
  path).
- Underwriting (FHC): premiums earned, loss ratio (cat exposure from disasters), expense ratio,
  reserves, reinsurance cost, investment income on float, statutory RBC capital in the insurance
  sub (not bank capital). Late-game, high-variance.

**9.33.19, 25 December 2026.** An insurer takes the nation's storms and draws none of its own. An
agency earns no contingent commission on what it places in a county struck that month.

**9.31.1–7 and 22, 25 December 2026 (title and settlement, ID 38).** A holding company
without financial standing may own a company that closes files and sells no policy; selling
title insurance needs a financial holding company (the owner). The company is the agent of
an outside title insurer and closes the bank's own first-lien home loans alone. It needs a
license in each state or territory it works in, and earns a fee and part of the premium at 5.l.

### 4.6 Capital markets (FHC unlocks most)

M&A advisory (fees 1–3% of deal value for middle market), debt private placement, municipal
underwriting (bank-eligible), equity/debt underwriting via FHC broker-dealer, loan syndication
agent fees, customer derivatives. Brutal fixed floor (MD + associates + analysts) and lumpy
revenue tied to deal flow (equity markets, credit spreads, GDP).

### 4.7 Community development

CDC subsidiary or direct public welfare investments (LIHTC funds, NMTC, CDFI deposits/loans)
up to 15% of capital and surplus; benefits: tax credits (`17_tax.md`), CRA performance, community
brand. Proportional amortization of LIHTC.

**9.30.1–8, 25 December 2026.** The limit covers the bank and its own subsidiaries,
and not a holding company's corporation. Loans, deposits, fund shares and promises
count. Money that only pays a corporation's bills, tax and promised draws counts only in a
month in which something new is taken on (the owner, 9.30.48). The bank alone holds tax
credit funds. What is held counts first against the
level of community development set under the act (9.30.3, amending 7.5.10).

**9.32.2–17, 25 December 2026 (data processing for other banks, ID 40).** A holding company
needs no license and no financial standing, and $10B is advice. Clients are outside banks under
$10B, and none of their accounts becomes the bank's. The player signs each contract. A client is
converted at the company's cost before its first bill. Its outages, credits and capacity are
apart from the bank's own technology (13 §4). The bank bills the time of the people it lends at
the highest of three prices: the market's that month, the market's as the game opened raised 3%
for each full year since the signing, and what the person costs the bank. It is never billed over
the signed price, raised the same way (9.32.35).

**9.33.20–21 and 36–43, 25 December 2026 (companies a line relies on).** A line whose signed terms name an
outside company stops when that company fails, for one to three months, with every other line that names it.
The provider of the bank's core stops them all, and so does a main office shut by a storm. Merchant
processing and sponsor-bank programs keep their own draw. When the provider of the core or the digital
platform fails, that month is an outage of the processor (ID 40), by its contracts.

**9.34.36, 26 December 2026 (the other banks).** Of the 42 lines thirteen earn at the other banks on five
businesses their reports show, ten are lending in their loan books, and the rest have no filed evidence and
stay in their other income (14 §2.2).

## 5. Add-on trees (examples)

```
Brokerage (networking) ─► Own BD sub ─┬─► Sweep program ─► Bank-deposit sweep at scale
                                      ├─► Options ─► Margin lending
                                      ├─► Managed accounts / robo
                                      ├─► Crypto trading (partner)
                                      └─► Premium research & data
Trust powers ─► Personal trust ─┬─► Estate settlement
                                ├─► Custody ─► Institutional custody
                                └─► Employee benefit / retirement plans
Mortgage portfolio ─► Mortgage banking (HFS) ─┬─► Servicing retained ─► Subservicing
                                              ├─► FHA/VA ─► Ginnie issuer
                                              └─► Correspondent / wholesale channels
Business deposits ─► TM basics ─► TM advanced modules ─► Commercial card ─► Integrated payables
Cards (agent) ─► Own issuing ─► Rewards tiers ─► Co-brand partnerships
Merchant referral ─► ISO partnership ─► Own acquiring
Commercial lending ─► SBA ─► PLP status ─► Secondary market sales of guaranteed portions
                  └─► Customer derivatives ─► Syndications agent
```

## 6. Performance tracking

Each business shows: revenue by type, direct costs (comp fixed/variable, platform, per-unit),
allocated overhead, provision (if lending), FTP charges/credits, capital allocated (RWA ×
target ratio, or statutory capital for insurance/BD), pre-tax contribution, ROE/RAROC, volume
and KPI trends (e.g., AUM, flows, retention, gain-on-sale margin, servicing cost per loan,
interchange per account), break-even volume and distance to it, and peer comparison where
available. A "Business health" summary sorts businesses by contribution and trend.

## 7. Exiting or selling a business

Options: wind down (run-off; severance and contract termination costs; customer attrition),
sell to marketplace buyers (price based on profitability, growth, quality; discounts when
unprofitable or off-cycle — e.g., mortgage platforms sell cheaply in rate spikes), or convert to
partnership (sell book, keep referral revenue).
