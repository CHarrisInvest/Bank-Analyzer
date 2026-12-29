# 19 — UI/UX Specification

The game is played almost entirely through menus, tabs, tables, panels, the map, and
confirmation dialogs, in the spirit of Football Manager's left-rail management screens, but with
a more refined, distinctive, banking-specific visual identity. It must not look generated or
templated.

## 1. Design direction

### 1.1 Subject grounding

The vernacular of banking supplies the identity: banknote intaglio engraving and guilloché
security patterns, security-paper tints, vault brass, ledger ruling, charter certificates, the
seal. These are used with restraint; the product is a professional instrument first.

### 1.2 The one bold element: the bank's guilloché seal

Each bank (player and AI) gets a procedurally generated guilloché rosette (SVG, parametric
hypotrochoid/epitrochoid curves seeded from the bank's charter number). It appears:
- Large on the charter/new-game confirmation screen and the founding intro message.
- On quarterly and annual report covers.
- Small as the bank's mark in the top bar and on competitor cards (helps recognize banks).
Everything else stays quiet and disciplined.

### 1.3 Tokens (dark "Vault" theme is default; light "Ledger" theme available)

| Token | Vault (dark) | Ledger (light) | Use |
|---|---|---|---|
| `surface-0` (app ground) | `#1B2A26` engraving slate | `#EEF2EC` security paper | Page background |
| `surface-1` (panels) | `#22342F` | `#F8FAF6` | Panels, tables |
| `ink` (primary text) | `#E4EAE1` | `#1D2A26` | Text, numerals |
| `ink-muted` | `#9DB0A6` | `#5B6E66` | Secondary text, axis labels |
| `rule` | `#34504A` | `#C8D3CB` | Ledger lines, borders |
| `brass` (single accent) | `#C9A24A` | `#8E6B1F` | Primary action, selection, focus ring, the seal |

Data colors are a separate validated set (colorblind-safe, tested in both themes): categorical
(8 hues starting from a steel blue and avoiding the brass hue), sequential (blue-green ramp for
quantities on maps), diverging (blue ↔ orange for above/below benchmark). Positive/negative
values use sign and arrow glyphs in addition to color.

### 1.4 Typography

- **Public Sans** for the entire interface (open source; its civic, regulatory character fits
  the domain). Tabular lining figures everywhere numbers align
  (`font-variant-numeric: tabular-nums lining-nums`).
- **Libre Caslon Text** only for report covers, statement titles, and the charter certificate
  (the printed-document voice). Never for UI controls.
- Scale (px, 1.2 ratio, base 14 desktop / 15 touch): 11.7 (legend), 14 (body/table),
  16.8 (section), 20 (panel title), 24 (page title), 34 (report cover). Weights: 400 body,
  500 table headers and labels, 600 titles. Sentence case throughout; no all-caps labels; no
  eyebrow labels above headings.
- Line length ≤ 75 characters in prose panels (help, reports narrative).

### 1.5 Shape and depth

Hierarchy through rules and spacing rather than card soup: tables sit on panels separated by
ledger rules; radii vary by role (2 px inputs/tables, 6 px panels, 10 px modal dialogs, round
only for avatars/seals); one elevation for overlays only (menus, dialogs). No decorative
gradients.

### 1.6 Motion

One orchestrated moment: **month close**. After processing, the top-bar figures (date, cash,
capital ratio, NI MTD) roll to their new values in sequence and the month-end summary slides in.
Elsewhere motion only responds to actions (expanding rows, opening panels, confirming). Honors
`prefers-reduced-motion` (instant state changes).

### 1.7 Review against generic defaults (done during planning)

| Default that was considered | Why rejected / what changed |
|---|---|
| Near-black UI with one bright accent | Ground is a green-slate taken from engraving ink; accent is brass from vault hardware, used sparingly |
| Cream background + serif display + terracotta accent | Light theme is a cool security-paper tint; serif only on printed-report surfaces |
| Grid of identical rounded KPI cards with soft shadows | Home uses a ledger-style dashboard: rows of figures with sparklines and ruled sections, widgets of different shapes by content |
| Monospace for data labels | Tabular figures in Public Sans; monospace only for code-like IDs (MDRM line refs) |
| ALL-CAPS eyebrows, "A · B · C" meta strings, "→" on buttons | Banned in copy rules (§10) |

## 2. Application shell

```
┌──────────────────────────────────────────────────────────────────────────────────────────┐
│ (seal) Juniper Ridge Bank   July 2026   Cash $24.1M   Lev 31.8%   NI MTD −$0.21M   [Continue] │
├────────────┬─────────────────────────────────────────────────────────────┬───────────────┤
│ Home       │ Lending  ›  Pricing & standards                              │ Inspector     │
│ Inbox (3)  │ ┌ Products ┬ Pricing & standards ┬ Pipeline ┬ Portfolio ┬ … ┐ │ (context for  │
│ Markets    │ │                                                          │ │  selected row,│
│ Bank       │ │   main content: tables, charts, controls                 │ │  impact       │
│ Lending    │ │                                                          │ │  preview,     │
│ Deposits   │ │                                                          │ │  "Why?")      │
│ Treasury   │ │                                                          │ │               │
│ Businesses │ └──────────────────────────────────────────────────────────┘ │               │
│ Network    │                                                              │               │
│ Marketing  │                                                              │               │
│ Customers  │                                                              │               │
│ Operations │                                                              │               │
│ Risk       │                                                              │               │
│ Corporate  │                                                              │               │
│ Deals      │                                                              │               │
│ Economy    │                                                              │               │
│ Industry   │                                                              │               │
│ Reports    │                                                              │               │
│ Plan       │                                                              │               │
│ Delegation │                                                              │               │
│ History    │                                                              │               │
└────────────┴─────────────────────────────────────────────────────────────┴───────────────┘
```

- Left rail: labeled sections (icon + text; collapsible to icons). Badge counts only where
  actionable (Inbox, Deals with deadlines, Risk with breaches).
- Top bar: seal, entity selector (company/bank/sub), current month, 3–4 player-chosen headline
  figures, **Continue** (brass, the only always-visible primary action).
- Command palette (Ctrl/Cmd+K) and global search in the top bar; mode badge (M / P / D) on each
  rail section; month change list button beside Continue.
- Sub-tab strip per section. Breadcrumbs for drill-downs.
- Inspector (right panel, toggleable): details of the selected row/entity, guidance, impact
  previews, related actions. Collapses below 1280 px into a slide-over.

## 3. Navigation map (sections → tabs)

| Section | Tabs |
|---|---|
| Home | Dashboard (customizable widgets), Month briefing, Alerts |
| Inbox | Folders: Regulators, Board, Deals, Operations, Market, Archive |
| Markets | Map, List, Market share, Opportunities, County/MSA/state detail, Compare |
| Bank | Balance sheet, Income statement, Capital, Liquidity, KPIs |
| Lending | Products, Pricing & standards, Tier allocation, Pipeline, Portfolio & vintages, Credit quality, Material loans, Workouts & OREO, Loan sales & securitization, Programs (indirect/partners), Participations |
| Deposits | Products & rates, Rate survey, Composition & segments, Betas, Uninsured & concentration, Fees |
| Treasury | Securities, Trade ticket, Interest-rate risk (gap, NII, EVE), Hedges, Funding, Contingency plan, ALCO summary |
| Businesses | Catalog (available/locked with reasons), Active businesses, Add-ons, Partnerships, Performance |
| Network | Branches & offices table, Expansion planner, Facilities & HQ, ATMs |
| Marketing | Overview (simple), Budget planner (advanced), Campaigns, Brand, Results & attribution |
| Customers | Satisfaction, Segments & households, Cross-sell, Fees & features |
| Operations | Staffing, Technology & systems, Back office & outsourcing, Vendors, Incidents |
| Risk | Regulatory status (PCA, CBLR, CAMELS), Exams & findings, Limits & risk appetite, Concentrations, CRA, Compliance programs |
| Corporate | Structure (org chart), Capital actions, Shareholders & stock, Dividends, Debt & preferred, Ratings, Board, Guidance & analysts |
| Deals | Marketplace (map/list), My pipeline, Integration tracker, Divestitures, FDIC invitations |
| Economy | National dashboard, Rates & curve, Consensus outlook, Fed, Regional, Disasters |
| Industry | Competitors (all banks list), Peer group, League tables, Deals & failures, Credit unions, Businesses (what the other banks earn by family, 9.35.68) |
| Reports | Monthly, Quarterly (statements, call report/Y-9C views), Annual report, NI/EPS walk, Profitability (segment/product/branch/business), Forecast vs actual, Exports |
| Plan | Forecast (scenarios, fan chart), Budget, Multi-period plan, Stress test |
| History | Log timeline, Milestones, Charts of the bank's life |
| Delegation | Management style, control mode per area, policies, standing orders, digest, scorecard (`26_automation_and_delegation.md`) |
| Settings | Save/load, display (theme, density, number format), difficulty info, accessibility, keyboard |

**Phase 8 Stage 14 (18 December 2026).** Open Corporate for the eight
tabs above. Show the bank name, organization, legal issuer, listing
and latest closed month. Remember the bank or parent on the three
dual-entity tabs during play. The shareholder register belongs to the
external common issuer. The Reports scope is separate and never changes
a ticket. From Bank, Treasury, Plan, Risk and Industry provide direct
paths to the related reports and decisions. Keep records accessible
after dismissal or closure, with authorization disabled.

Use the existing table controls for sorting, filtering, selecting, copying
and exporting. Pair the ownership diagram with labels and a register.
Offer underlying records on demand with source units explicit. Include
the listed and group states, board counter, coverage dialog, upstream
policy, secured facility, both plan paths and all reports in W12.

## 4. Key screens

### 4.1 Home dashboard (customizable)

In the opening year, explain cash awaiting deployment, the small risk-weighted
base, startup costs and short history. Keep the actual ratios, even above
1,000%. Distinguish first close, insufficient observations, zero and missing
bases. Link to the management and peer conventions on KPIs (20 §2.1).

Widget library: headline figures with sparklines, NIM and drivers, loan/deposit growth vs
plan, capital and liquidity gauges with limits, credit quality trend, rate sensitivity summary,
inbox digest, upcoming calendar (FOMC, maturities, exams, deal deadlines), market share movers,
peer percentile strip, stock and valuation (public), board sentiment. Players add/remove/resize
widgets (grid with three widths), save layouts, and choose top-bar figures.

```
┌ Earnings ─────────────────────────────┐┌ Capital & liquidity ───────────────┐
│ NI (Jul)  −$0.21M   plan −$0.25M  ▲    ││ Tier 1 leverage  31.8%  ▏limit 8%  │
│ NIM        2.11%    ▁▂▃ (3 mo)          ││ Liquidity ratio  72%   ▏min 15%   │
│ Efficiency 412%     (startup)           ││ LTD              18%               │
├ Balance sheet ────────────────────────┤├ Credit ────────────────────────────┤
│ Loans  $4.2M  Deposits $9.8M  Sec $12M ││ NPLs 0  ACL 1.42%  Day-1 CECL $60k │
└────────────────────────────────────────┘└────────────────────────────────────┘
```
(Shapes differ by content; no identical card grid.)

### 4.2 Markets: map and list

```
┌ Metric: [Underserved deposits ▾]  Level: [County ▾]  Bins: [Quantile ▾]  Overlays: [☑ My branches ☐ Competitors ☐ For sale] ┐
│                                                                                              │
│                       (WebGL county choropleth, insets AK/HI/PR/territories)                 │
│                                                                                              │
├ Legend ─────────────┤                                  ┌ County card: Pulaski, AR ──────────┐
│ ■ 0–20 ■ 20–40 …    │                                  │ Population   401k                   │
                                                         │ MSA          Little Rock            │
                                                         │ Deposit TAM  $14.2B adj, +3.1% y/y  │
                                                         │ HHI          1,640                  │
                                                         │ Nearest own branch   38 mi          │
                                                         │ [Plan branch] [Plan LPO] [For sale] │
                                                         └─────────────────────────────────────┘
```

List view: same metrics as columns; column chooser; presets; saved views; proximity columns;
row click → inspector; multi-select → compare.

### 4.3 Lending: pricing & standards

Per product row: pricing level (1–5), standards level (1–5), offered rate vs market median,
expected monthly applications/approvals/bookings by tier, yield, expected lifetime loss,
RAROC, capacity utilization. Selecting a row opens the inspector with sliders, the advanced
term sheet, tier allocation sliders, and the impact preview (Δ 12-month NI, provision, NIM,
capital) plus peer ranges and a plain-language explanation.

### 4.4 Plan: forecast

Label the scenario, horizon, limits, closure timing and cause (03 §§5.4–5.5).
Explain the survivor band separately from closures out of all fifty paths.
Give a table alternative. Show book earnings over the labeled period, end
balances, annualized tax-equivalent margin and the included memos in 20 §3.

After a forecast worker error offer retry on Plan and in decision guidance.
Hide stale answers on edits, game replacement or failure. If the live worker
fails, explain how to reload a committed game. Keep Saved for a committed
revision and explain that the interrupted action did not complete. Warn
about unsaved changes when the current revision has no committed slot.

Scenario selector, horizon, statement view or metric view, fan chart on demand, plan vs
consensus vs last month's plan, driver tree (NIM → yields, costs, mix; NI → NII, fees, opex,
provision, tax).

### 4.5 Deals: deal room

Stage tracker, valuation range evolution, pro forma tables (accretion/dilution, TBV earn-back,
capital, HHI), diligence findings, costs to date, approvals outlook, integration plan
selector with cost/risk trade-offs.

### 4.6 Reports

Statement viewers with drill-down to postings; call report/Y-9C layouts with line numbers;
quarterly report document (cover with seal, narrative generated from results, statements,
KPIs, walks); export CSV.

## 5. Tables (core component)

Keep Workouts, loan pricing and deposit policy controls within their panels
at 1280 × 800 and 1440 × 900 across densities at normal text size. Allow
headers and descriptions to wrap. Wider ledgers such as the repricing gap
need a named, focusable scroll region, instructions and a fixed row label.
Identify each closure by bank while scrolling to the cost. Keep focused
grid cells clear of the pinned name and remeasure virtual rows on text resize.

For flat data, keep TanStack sorting controls, column state and virtualization.
Match the trimmed filter against text columns. Sort row indices by the requested
keys with stable ties and missing values last. Selection, totals and export use
the same ordered rows. Avoid constructing a complete table object per branch.

Virtualized; sticky header and first column; column chooser with saved views; multi-sort;
quick filters and an advanced filter builder; inline sparklines; conditional formatting
(subtle, tokenized); totals rows; keyboard navigation; copy to clipboard; CSV export; density
toggle. Numbers right-aligned with tabular figures; units in headers ($M, %, bps).

## 6. Decision guidance pattern (every control)

The current guidance shows the applied mode when a change is proposed, the
comparison basis and the reconciled impact (03 §5.3, 20 §3, 26 §5). Keep
the guidance keyboard scrollable and announce calculation and result. Report
actual peer bases where available. Broader control-level peer bands and the
full drill-down pattern below remain future work (7.10.10).

1. **What it is** (one sentence, plain language).
2. **What it affects** (linked list of metrics).
3. **Projected impact** (from the forecast worker; Δ over 12 months; shows "calculating…" state
   for < 300 ms).
4. **Peer range** (median and interquartile band for similar banks).
5. **Risks and lags** (e.g., "Loss effects appear 2–6 quarters after origination").
6. **Why?** popover on any KPI: formula, current inputs, change since last month decomposed.

Help text lives in config keyed by control ID, so writers can edit without code.

## 7. Number and date formatting

$ with magnitude suffixes ($812K, $24.1M, $3.42B) and full precision on hover; percentages to
2 decimals for rates, 1 for ratios; basis points labeled "bps"; negative values with minus sign
(and red/orange tint optional) not parentheses, except in statement views (accounting style
toggle). Dates: "July 2026", "Q3 2026", "FY2026".

## 8. Accessibility

A trend needs two observations. Give the sparkline's months and values in
its accessible name. Name the decision area and mode on each rail badge.
Keep a visible keyboard outline, contain dialog focus and return it on
dismissal. Preserve long names and access to actions when text doubles.

WCAG 2.2 AA contrast in both themes; full keyboard operation (rail: Alt+1…9; Continue:
Ctrl/Cmd+Enter; search: "/"); visible brass focus rings; ARIA for tabs/menus/dialogs; charts
with accessible data-table alternatives; colorblind-safe palettes; no information conveyed by
color alone; text resize to 200% without loss; reduced motion honored.

## 9. Mobile adaptation (later build; foundations now)

- Rail → bottom bar (Home, Markets, Bank, Inbox, More) + drawer.
- Inspector → bottom sheet. Tables → row cards with 3–5 chosen key fields and expand.
- Map: simplified LOD, tap to select, two-finger pan/zoom.
- Continue → floating action at bottom-right with pre-flight sheet.
- Touch density tokens (44 px targets).

## 10. Copy rules

- Sentence case; plain verbs; banker's terms with hover definitions.
- Buttons say what happens ("Open branch", "Submit bid", "Raise capital"); toasts reuse the
  verb ("Branch opening started").
- No exclamation marks in system copy; errors state what happened and how to fix it.
- No emoji; no "✨"; no "→" appended to button text; no ALL-CAPS labels; no eyebrow labels; no
  "A · B · C" joined meta strings in shipped UI (use labeled fields or columns).
- Founding message (from the notes), shown once on the first turn over the seal:
  "Congratulations to {Bank name} on completing its capital raise and initial customer
  gathering following the receipt of all necessary approvals. The doors have opened, and now
  the journey truly begins."

## 11. Visual QA

Under 8.15.11, complete the outstanding W12 inventory in Phase 12 before
release-candidate sign-off and launch. Include subsequent screen changes.
Continue reviewing new screens as each phase delivers them.

**Phase 8 Stage 15, 18 December 2026.** Exercise all eight Corporate
tabs at both desktop widths, in both themes and all three densities.
For a repeated special dividend wait for the worker response, check that
review is disabled, then cancel the pending request and sign again.
Keep the [Linux inventory and production tours](phase_8_acceptance.md)
separate from the outstanding W12 comparison.
[Phase 9's record](phase_9_acceptance.md#c-screens-accessibility-platform) has the latest inventory and tours.

For the single-bank pass cover every screen at comfortable density and
representative dense screens in compact and touch in Vault and Ledger.
Use the [W12 procedure and inventory](../../denovo/README.md#windows-edge-reference-refresh-w12)
for reference updates. Include
first close, decision detail, closure costs and both desktop widths.
Check the earnings total and all six signed effects together with the banner
visible (`earnings-bridge`), then the limits separately (`earnings-detail`).
In compact and touch `modifications` keep the first loan, its program and
column headings visible together above the action bar with the banner in view.
On the supplied-data tour wait for the rendered forecast and statement.
Keep temporary Linux review separate from Windows Edge comparisons (W12).
Inspect each regenerated image and exercise keyboard, focus, accessible
names, dialogs, chart alternatives and recovery in Edge. Test 200% text,
long names and reduced motion alongside the screenshots.
For a closed bank compare the banner, post-mortem, save list, accessible
action names, default save name and current download date with the month
of closure. For an active bank keep the upcoming month. Check that the
compatibility message remains readable beside a long name. At double text
size keep keyboard-focused list actions visible and let title buttons wrap
the full name (P75.10.12–15).

Playwright visual-regression snapshots for every screen in both themes and three densities;
a manual checklist per release against §1.7 and §10.
