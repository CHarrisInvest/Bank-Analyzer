# 24 — Design Decisions, Realism Corrections, and Open Items

## 1. Decisions confirmed with the designer (December 2026)

| Topic | Decision |
|---|---|
| Platform | Browser-based game; engine and stack chosen for browser (TypeScript, Web Workers, WebGL map); PC first, mobile later |
| Existing code | Do not reuse the old prototype or the old deposit-map code |
| Spec format | Modular Markdown pack for Claude Code |
| AOCI | Real regulatory rules (opt-out below Category I/II) plus an always-visible all-in economic capital view that markets, depositors, rating agency, board, and buyers react to |
| AI fidelity | Full detail for every AI bank; minimal detail for credit unions |
| Economy | Simulated from day one starting July 2026 (June 2026 data); no historical replay |
| End states | Open-ended; failure, board removal, sale, retirement; legacy summary |
| Starting setup | Private stock company; capital chosen within a realistic range; charter choice national / state member / state nonmember; **no S-corp**, no mutual; real rules where possible |
| Credit unions | Named fictional CUs, not acquirable; occasionally acquire small banks |
| Visual direction | Dark, data-dense, Football Manager-like layout with a distinctive banking identity |
| Data | User supplies all raw files; pipeline does not fetch (see `REQUIRED_DATA_FILES.md`) |
| Rule changes | None during play; rulebook frozen at July 1, 2026 |
| Hands-on vs hands-off play | Every decision area can be run manually, by policy, or delegated (`26_automation_and_delegation.md`) |
| Payment stablecoins | Out of scope for now |
| SOD vintage | June 2026 SOD (supplied); MSAs as in the existing deposit map (SOD `MSABR`, 2023 delineations) |

## 2. Realism corrections to the original notes

| Original note | Correction in this spec | Why |
|---|---|---|
| A state bank moving out of state must pay to "upgrade" its charter | Interstate de novo branching is allowed for national and state banks; friction is per-state setup and ongoing compliance/tax/licensing cost, plus deposit caps for interstate acquisitions | Dodd-Frank (2010) removed the de novo interstate branching barrier |
| FDIC assessment ≈ 1.5–4 bps of deposits | Assessment base is average total assets − average tangible equity; rates 2.5–42 bps by size and risk; newly insured banks priced by risk category for 5 years | FDIC rules |
| Durbin: interchange ≈ $0.50 → $0.23 | Exempt issuers average ≈ $0.52/transaction; covered issuers capped at 21¢ + 5 bps + 1¢ (≈ $0.24 at average ticket); coverage starts July 1 after a year-end ≥ $10B | Fed Reg II data and rule |
| HTM and AFS losses always hit CET1 | Real opt-out rules plus all-in economic view (decision above) | Keeps seeded banks' reported ratios consistent with reality while still making 2023-style stress bite |
| "Perpetual sub-debt may qualify as AT2" | U.S. terms: noncumulative perpetual preferred = Additional Tier 1; subordinated debt with ≥ 5-year original maturity = Tier 2 (amortizes in last 5 years); perpetual cumulative sub debt can be Tier 2 but not AT1 | U.S. capital rule |
| Insurance underwriting as a bank/BHC business | Underwriting only through an FHC subsidiary (plus credit-related insurance); agency limited for banks (place < 5,000 population) and BHCs; full agency for FHCs | GLBA, 12 USC 92, Reg Y |
| Exchange thresholds ($50M OTC, $100M national, $200M premier) | Kept as game rules, labeled as simplifications; real SEC registration (2,000 holders) and SOX 404(b) (≥ $75M float) costs added; fictional exchange names | Real listing standards differ and use brands |
| De novo starts "with basic choices" | Added the real de novo period: Tier 1 leverage ≥ 8% for 3 years, business-plan adherence, more frequent exams, dividend non-objection, newly-insured assessment pricing, pre-opening costs, valuation allowance on early NOLs | FDIC policy |
| Quarterly simulation references in the notes | All mechanics converted to monthly ticks; quarterly items (reports, earnings, dividends, assessments invoicing, M&A stages ~3 months) run on the monthly calendar | User direction |
| Mortgage volume only rate-driven | Added purchase vs refi split, home sales, seasonality, nonbank lender share, industry capacity effects on gain-on-sale | Realism |
| Credit unions "not in the game" | Included as minimal competitors with deposit and consumer-loan shares; plus non-bank aggregates (MMFs, nonbank mortgage, captives, Farm Credit, private credit, fintech) | Needed for honest TAMs and shares |
| FDIC failed-bank deals close in one quarter | Realistic pre-failure confidential marketing (1–3 months), sealed bids, least-cost selection, weekend close; loss share only in crisis regimes | FDIC practice |
| Brokered deposits as a default plug | Allowed only when well capitalized (waiver needed when adequately capitalized; prohibited below) | FDI Act §29 |
| Exam/regulatory burden only as cost tiers | Kept the tier costs (from Part 7.6) and added real thresholds ($3B small BHC, $10B Durbin/CFPB/CBLR, $50B resolution plans, $100B/$250B/$700B categories) | Real thresholds |
| Natural disasters possibly only negative | Modeled both: damage and delinquency, but also insurance/aid deposit inflows and rebuilding loan demand | Documented post-disaster patterns |

## 3. Mechanics the original notes did not fully develop (added here)

- Deposit TAM reallocation algorithm for HQ-booked, digital, card, custodial, brokerage-sweep,
  and money-center corporate deposits, with conservation and diagnostics (`02` §4).
- Competition clearing as a simultaneous multinomial logit with partial adjustment across all
  providers including CUs and non-banks (`05` §5).
- Applicant mix shifting with the cycle; tier allocation sliders combined with pricing and
  standards dials (`07` §3–4).
- PCD vs non-PCD purchase accounting, day-2 CECL, CDI, Section 382 (`16`, `17`).
- HTM tainting; bank-qualified munis and TEFRA; §582(c) ordinary securities losses (`09`, `17`).
- Funds transfer pricing and RAROC for product/branch/business profitability (`20` §5).
- Board risk appetite statement, approvals, and CEO removal (`18` §6).
- Consensus forecast that lags turning points and official recession dating with lag (`04` §8).
- Expectation-mode forecast engine shared with impact previews (`03` §5).
- Material loan records for commercial portfolios with discrete loss events (`07` §10).
- Legal lending limit, Reg W, bank dividend limits, small BHC double leverage (`05`, `06`).
- HQ capacity, operations centers, tech debt and cyber (`13`).
- Analyst consensus, guidance credibility, and index reconstitution (`15`).
- Mutual conversions as M&A preconditions (`16` §10).

## 4. Mechanics from the notes that were reshaped

| Note | Reshaped as |
|---|---|
| Single "reputation/scale" level | Distinct channels: brand stocks (county/MSA/national), presence/convenience, product breadth, balance-sheet capacity, rating/listing, regulatory tiers (`05` §4) |
| Customer satisfaction (simple BankCEO model) | Kept the target-and-hysteresis core; added drivers (features, service, convenience, incidents), two scores, and effects on betas and cross-sell (`11` §2) |
| Pricing & underwriting at "~5 levels" | Two independent 5-level dials per product with a "set all" control and an advanced term sheet that maps to the same internals (`07` §3) |
| Marketing (Part 6 + appendix) | Adopted nearly whole; converted to monthly; added measurement noise/attribution and the simple/advanced split (`11` §4) |
| Firm overhead step formulas from the prototype | Replaced by size/complexity-scaled corporate functions and regulatory tier costs (`13` §2–5) |
| M&A stages by quarter | Same stages in month units (~3 months each), with concurrency rule, break-up fees, and approvals model (`16` §2) |
| ETF qualifications | Fictional indices with modest, realistic valuation effects; dividend consistency factor; cuts penalized (`15` §4, §8.4) |

## 5. Frozen rulebook

By designer decision (December 2026), rules pending or in litigation at the start date are
**not** modeled and no rule changes happen at random. The campaign uses the rules in force on
July 1, 2026 throughout (`10_capital_and_regulation.md` §15).

## 6. Open items for the designer (non-blocking; defaults chosen)

| Item | Default chosen |
|---|---|
| Fake names for credit unions and new entrants | Generated by the name generator |
| Placeholder names: rating agency, exchanges, indices, consensus survey | *Arbor & Vale Ratings*, *Continental Securities Market*, *Atlantic Stock Exchange*, *Lodestar Consensus Economic Survey* (rename freely in config) |
| Public market data for seeded public banks (prices, shares) | Optional file; if absent, initial prices imputed from P/TBV vs ROTCE |
| Additional start dates | Framework supports them; only July 2026 shipped |

## 7. Implementation deviations

(Claude Code appends entries here when implementation departs from the spec, with date, reason,
and affected files.)
