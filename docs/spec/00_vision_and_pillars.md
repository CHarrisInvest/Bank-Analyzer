# 00 — Vision and Pillars

## 1. The pitch

You are the founding CEO of a newly chartered U.S. bank. Your organizers have raised the capital,
the regulators have approved the charter and deposit insurance, and on July 1, 2026 the doors open
in a county you chose. From there, every month you set prices, credit standards, marketing,
staffing, investments, and strategy. The economy moves on its own; 4,200+ competitor banks pursue
their own goals; credit unions and non-banks take their share. Grow into a regional powerhouse,
stay a profitable hometown bank, specialize in a niche, or buy your way across the country.

## 2. Inspirations and how we differ

| Inspiration | What we borrow | Where we differ |
|---|---|---|
| Football Manager | Left-rail navigation of deep management screens; continue-button turn flow; inbox; data-dense tables with custom columns; long-horizon career | Banking domain; one entity (your org) rather than a squad; far more financial modeling |
| Wall Street Raider | A living economy; corporate structures (holding companies owning subsidiaries); M&A, capital markets, valuation as strategy | Modern UI; real geography and real starting data; regulatory realism |
| Capitalism Lab | Allocation of new production (here: new loan volume) across quality tiers; vertical expansion | Credit risk with delayed consequences (CECL, vintages) |

The look must be clearly better than all three: modern, legible, distinctive (see `19_ui_ux_spec.md`).

## 3. Pillars

1. **Realism first.** Mechanics mirror how U.S. banks actually work: call report line items,
   CECL, capital rules, deposit betas, FDIC assessments, exam ratings, interstate rules, tax.
   When realism and simplicity conflict, prefer realism and solve complexity with UI (defaults,
   presets, guidance, automation) rather than by removing the mechanic.
2. **Transparent, not a black box.** Every decision shows what it affects, a projected impact, and
   typical peer ranges. Every KPI can be traced to its drivers ("Why?").
3. **Delayed consequences.** Credit decisions bite quarters later; deposit pricing creates
   sticky cost structures; under-investment in integration shows up as attrition. The forecast
   helps but cannot see shocks.
4. **Many valid strategies.** Relationship commercial bank, low-cost consumer deposit franchise,
   ag lender, mortgage banker with servicing hedge, wealth-led private bank, BaaS sponsor,
   serial acquirer, failed-bank buyer, niche national lender. Each has a different risk profile.
5. **Scale has texture.** Fixed costs, regulatory step-ups ($10B Durbin/CFPB, $100B Category IV,
   etc.), brand, density in a market, and cross-sell all make size matter in specific ways rather
   than through a single "level".
6. **A world that lives without you.** AI banks grow, fail, merge, and enter. Markets grow and
   shrink with the economy. Cycles vary in timing and severity.
7. **Depth on demand.** Every area has a simple mode (sliders/presets) and an advanced mode
   (full parameter control), and every area can be run manually, by policy, or delegated
   (`26_automation_and_delegation.md`). Players can play at the strategy level or micro-manage.

## 4. Player fantasy and goals

- Build something durable: a franchise with sticky low-cost deposits, sound credit, and
  diversified fee income.
- Make big calls under uncertainty: when to grow, when to hoard capital, when to buy a failed
  competitor, when to issue stock, when to sell.
- Outsmart the consensus: the economic outlook is good near-term and poor at turning points.

There is no single win condition. The game is open-ended with end states (see
`21_new_game_and_onboarding.md` §8): failure (receivership), removal by the board, retirement, or
sale of the bank. A legacy summary scores shareholder return, franchise value, safety record,
community impact, and longevity.

## 5. Scope

### In scope (v1)

- Monthly turns from July 2026, open-ended.
- All 50 states, DC, and territories where the SOD shows bank offices; county and MSA granularity.
- Player starts with one de novo bank, no holding company; can form a BHC, elect FHC status,
  own multiple banks and nonbank subsidiaries.
- All AI banks fully simulated with balance sheets, P&L, decisions, and geography.
- Credit unions as lightweight competitors; non-bank competitors as aggregate shares.
- Full product, business-line, and M&A catalog in `12_business_lines.md` and
  `16_mergers_and_acquisitions.md`.
- PC browser first; responsive foundations for a later mobile build.
- Local save files (IndexedDB) with export/import.

### Out of scope (v1, design leaves room)

- Accounts, cloud saves, multiplayer, editor UI (config is already data-driven to allow these).
- Foreign operations and foreign branches (international activity limited to trade finance and
  correspondent services as products).
- Individual employee/talent management (comp scales with size and complexity; see
  `13_costs_staffing_operations.md`).
- Mutual charter start, S-corporation election (excluded by design decision).

## 6. Tone and fiction

- Real geography, real regulators (FDIC, OCC, Federal Reserve, CFPB, state banking departments),
  real laws. Fictional institution names everywhere, including AI banks, credit unions, new
  entrants, the rating agency, stock exchanges, indices, and the economic consensus survey.
- The game never names real companies or real people.
- Voice in UI text: plain, precise, sentence case, banker's vocabulary explained on hover.
