
### 2026-12-26 — Phase 9 Stage 35, parts A to D — Dedicated screens: the Businesses section

Row 35 of 9.P1, the first of three commits (9.35.7), in the [Phase 9 run](STATUS.md#phase-9-run-stages-2636). Built in ten units, one after another, by the
[frozen inventory](STAGE_35_INVENTORY.md). [Decisions 9.35.1–34](OWNER_DECISIONS.md#phase-9-stage-35--dedicated-screens).
[Evidence](../../denovo/README.md#dedicated-screens). Texts, proposed terms and the figures of the screens are in `config/data/ui/`, which no save digests.

**Built.** A section Businesses with six tabs, and a page for each business.
- **Catalog.** All 60 lines: open or closed with each reason and the way to mend it, who approves, months, costs, ways to start, and the size at which each covers its
  costs, by the families' own studies.
- **Launch in five steps**, on terms the game proposes. The projection signs what is still to be signed on its own copy, shows the line's own result over one or five
  years, and lists all it takes for granted. The form takes nothing better than usual.
- **Withdrawal.** Any order for a business, the group's money or the sharing of overhead signed this month is taken back until Continue, and the game is as if it had
  never been signed. What an order replaces is kept as a row of `state.changes` until the lock.
- **Active businesses**, with one change for several; each business's page with its orders, first payments, terms set beside terms in force, and what became of it.
- **Add-ons** (57 steps in seven trees), **Partnerships** (every agreement in one shape, offers, companies relied on), **Performance** (six cuts, five periods, any
  company's books, equal to the income statement or not shown) and **Business health** (volume, price, distance to break-even, both ways of sharing overhead).
- **Shared pieces.** Guidance filled from config; one describer of business news; a reason for every refusal but the families' own orders; browser games with
  businesses at work, made once by the engine.

**In the engine**, read models but for four things. The withdrawal and its kept rows. A refusal's reason; what is refused is the same. What is taken out within the group
stands in a row of its own in every cut of the management accounts. A forecast may be followed month by month by a caller. No month, forecast, pin, saved field or
`SAVE_VERSION` moved.

**What stays out.** The families' own forms, KPIs and orders (part E); Corporate, Risk, Plan (F); Reports, Home, Delegation (G); whole journeys and the last look (H).
Between this stage and Stage 36: renewals and second starts for lines that have neither (9.35.10).

**Said plainly.**
- Cards, trust, wealth and the broker-dealer can neither renew their agreement nor start again: each has one life of at most 120 months. The screens say so.
- Many lines cover their costs at no size their proposed team can carry. That is the studies' answer.
- Four lines follow loan pricing or mortgage sales and have no mode of their own (item 128).

**Reviews.** The withdrawal was reviewed early and failed on two: an earlier proposal taken back while a later one stood left a game that could not be played or
opened, and the page of a business went with its proposal. Mended with the kept rows and passed. The full review by two fresh reviewers, on tree 704e5bcb, failed on nine
findings, eight of them apart: what stopped a business was called cleared when it was not; closing for good was not told, and was then explained by a false reason; a
refused proposal was a dead end; a payment warned of a deadline the game has not; a price named while taking a business by hand was dropped; who decides, signed in
the month staffing is taken by hand, was told and lost; two card terms far over the usual were taken; three rules had no test. Round 1 mended all; its
recheck passed the figures and orders, and failed on the form it had added for a company that owes money, which asked for too little each month. A fresh last
reviewer failed that form too, and two false sentences: an approved purchase told as something of the bank's that is for sale, and a projection that said it
counts no unsigned order under the ones it counts. Round 2 mended them. @@VERDICT@@

| Measure | Result |
|---|---|
| Against the base commit | Reviewer 1: 43 games of 13 months, 151 launches of 20 months and 59 saves opened both ways, identical; 3,240 random orders, and 14,534 of the builder's, answered alike. 42 launch projections equal to the game then played, to the cent. Some 110,000 figures equal to the income statements |
| Withdrawal | 2,347 asked in random play over 16 openings: 2,068 exact by hash and field by field, 279 refused for cause |
| `engine.businesses`, median | 88 → 38 ms with no business, 87 → 37 ms with one insurer, 104 → 53 ms with nine lines (item 46) |
| W13, alone on the machine | Mean month 1,171 → 1,054 ms, slowest quarter-end 1,802 → 1,632, forecast 214 → 195, preview 272 → 226: no slower. The forecast is over the strict 150 ms on both |
| Standard game | `a6683bd91722f854` / `51a5881f26086403` at 24 and 120 months, as before |
| On GitHub | @@FINAL@@ |
