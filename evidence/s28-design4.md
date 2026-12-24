# Stage 28 design — Capital markets (IDs 32–33)

One desk engine, `businesses/capital-markets.ts`, for both lines. A desk works *mandates*; each mandate has a `kind`
(`underwriting` | `placement` | `advice`). Unit A builds `underwriting` of municipal issues and the seams; unit B adds
ID 32 (its line, two kinds, corporate and equity securities, FHC gate); unit C the cycle, loss, overload, exit and study.

## Lines and authority (`businesses/authority.json`, `powers.schedule`)
| Profile | Entity | Power | Reviews | Unit |
|---|---|---|---|---|
| `muniDealer` | bank (separately identifiable department) | registered | plan review as any new line; municipal registration (`license`, 3 months, filing cost) | A |
| `muniDealerCompany` | bhc_sub | registered | plan, 2-month notice, municipal registration (`license`, 3 months, filing cost), as 12 §3 row 33 has it: no FINRA, no statutory net capital | A |
| `investmentBank` | fhc_sub | registered (the authority schema now allows `agency` or `registered` for an fhc_sub) | plan, 2-month notice, license (3) and FINRA membership (6 months, $5,000) as ID 27 has them, read from `dealer.json` | B |
Reviews overlap; launch lead (6 new, 3 partner) starts after the last. A profile grants only its own line's securities
and kinds (`permits(line, kind, security, well)`), so no line lends powers to another. No size locks: $5B/$10B is advice.

## Terms, orders, state
- `BusinessTerms.underwriter` (config `capital-markets.ts`): clearing agent, municipal principal, MSRB rules, accepted, approved, expires.
- `DecisionPatch.underwriting` = one of: `policy`, `takes` (exact mandates, signed), `sell` (inventory cleared now), `renew`.
- `entityBooks.underwriters: Desk[]`: `{id, line, paid, expires, seats, hire?, exit?, completed?, policy, pending?, plan?, book, offers, history}`.
  `book` = positions `{issuer, security, qualified, coupon, due, par, value, opened}`. `offers` = mandates on offer for the coming month.
- Bank desks also publish `bank.underwriting` `{positions, exempt, opening}` for capital, tax, rate risk and the ledger tie.
- Each close keeps lock evidence, signed deals, refusals, order-book draws, rates and results; validation replays it.

## Month order
1. **Lock** (prior close only): renew, hire, suspend on findings or expiry; sign firm commitments out of last month's `offers`:
   the player's signed takes first, then the policy's inside the player's bounds. Checks: line's power, security, house shares of the
   capital of the entity that signs (the bank's total capital, the subsidiary's own equity, both of the last close), cash for the whole purchase, slots, `safe` (pre-action pro forma).
   The coupon is fixed at last month's market yield.
2. **Clearing**: the month's rates are known; investors' orders for each signed issue are drawn. Nothing is booked.
3. **Opex**: fixed team, platform, monitoring (a subsidiary pays from its own cash; the rest is owed).
4. **Corporate, 11a**: a subsidiary's desk settles before the month's entity orders, so a distribution or an advance has only what its closings leave;
   the bank's settles after them and after the month's loan trades. Coupons on opening inventory, sales from it, purchase of signed issues, sales to investors, marks,
   execution and payout. Funded pro forma: cash, and the bank's ratios on a copy or, for a subsidiary, unsold bonds within half
   of the equity it has left; if it fails or cash is short, everything unsold is cleared at a deeper concession. A signed issue is settled even if authority was lost after signing. New offers for the next month are drawn last.
5. Tax, close, capital and failure as for every line.

## Deals and valuation
- Invented national flow: monthly draws from the credit stream with their own entities (order book 18, mandates 19), each arriving with
  a chance moved by the market (`climate`: growth, change in the ten-year yield, credit stress). ID 32 has its own flow, see below.
  Issuers are "Municipal issuer 1201" (month and number), unique across desks. Forecasts and driven economies draw none and
  take expected orders; a forecast may still sign the offers already on the table within the player's bounds.
- An issue is priced off the shipped municipal classes (`muni_go_bq`, `muni_go`, `muni_revenue`), so inventory and the bank's own
  municipal bonds share one market. Fair value = `bulletPrice(coupon, yield, months left)` less a bid concession. Marked once a month.
- The spread is earned once, at closing, on the whole allotment. Investors pay at most par; under par they pay the market.
- Partner route = several account led by the partner: the bank takes its share of the *issue* (fee, risk, inventory) and pays the lead a
  share of the spread. No second fee.
- E5/Volcker: positions arise only in the purchase of a signed client issue; there is no buy order; positions over the age limit are cleared.
- E7: the desk trades no loans.

## Books
| Leaf (just before 2377 and 7187, which stay last) | Line | Use |
|---|---|---|
| 1350 Underwriting inventory at fair value | RC/HC 5 | A, B |
| 4227 Interest on underwriting inventory, exempt | RI/HI 1.e | A |
| 4228 Interest on underwriting inventory, taxable | RI/HI 1.e | B |
| 7188 Investment banking, advisory and underwriting fees | RI/HI 5.d.(2) | A, B |
| 7189 Gains and losses on underwriting inventory | RI/HI 5.c | A, B |
Payroll and payout 8110; platform, monitoring and execution 8390.

- RWA: 20% GO, 50% revenue (from the security classes). HC-R lists a subsidiary's inventory by class (new `underwriting` items) instead of 100% other.
- CBLR trading test: 1350 joins 1340 and 1345. Liquidity: not a liquid asset, no pledge (as trust notes, 9.24); other assets for stable funding.
- Rate positions: fixed, exempt, in the securities row; EVE replaces the carried value by the shocked price.
- Tax (17): coupons leave the federal base, not the state's; TEFRA carry 20% bank-qualified GO, 100% the rest, on the bank. A subsidiary has no interest
  expense, so no carry. Spread, marks and sales are ordinary.
- ID 33's subsidiary is an ordinary BHC subsidiary: formed with its setup at least, economic capital is the target on its risk-weighted bonds plus the operational share,
  and it may take a covered advance and pay out retained earnings while effective. 9.17.4's ban does not apply: it protects a broker-dealer's net capital and segregation, which row 33 does not ask for.
  Paid-in capital stays; in a runoff it takes no order, like any other; a suspended one may be capitalized only while it owes operating costs.
- Net capital (ID 32 only): the subsidiary's equity less 7% of its bonds and 15% of its shares, held and signed for, ≥ $250k (`dealer.minimum`). Tested at signature (after the month's costs and
  closing costs), at settlement (else everything unsold is cleared, in a month that signs nothing too) and at every close (`bankerBars`: suspended until capitalized and restarted by the player).
  It takes no advance and pays nothing out (9.17.4, by `isDealer`: ID 27 and 32), and is formed with its minimum and its setup.

## ID 32 on the same engine (unit B)
- Pure arithmetic in `businesses/investment-bank.ts`; `capital-markets-book.ts` calls it by kind and security. A municipal desk has none of the added fields, and its game is the same to the bit.
- **Kinds.** `underwriting` of `corporate` or `equity`; `placement` of `corporate`; `advice` on a `company`. An order names the kind. Four flows in config, each with its own number a month, sizes with
  their fee, terms, closing costs and answer to the ten-year yield, credit stress, the output gap and share prices (the index's year against the economy's own trend). `busy` is their weighted mean.
- **Shares.** A close of this line keeps `rates.equity`, the economy's index (1 where no economy runs). An issue is priced at the last close's index; a share is worth 1 + 1.2 × the index's change since,
  nothing at worst. No coupon, no term (`months` 0), 300% weight.
- **Placement.** Signed at lock, placed at 11a: investors take 85% and what chance and stress say; under half, nothing. A fee on what is placed. No purchase, no position, no loan.
- **Advice.** An *engagement* `{issuer, par, spread, signed, due, index}` in the close, carried from month to month. In its due month it closes with a chance (60%, less with stress and with a fall in share
  prices since the mandate) for the fee, or falls through for nothing. It holds one of the team's six places until then. Costs are paid at signature. A lost authority or a runoff does not end it.
- **Limits.** House shares, cash for the purchase and net capital bind commitments; placements and advice need only a place, their costs and net capital after them.
- **Bounds.** `equity` and `services` (placements and advice) join the policy, both shut at opening.
- **Draws.** Credit stream, entities 20 (orders and closings) and 21 (clients): the municipal desk hears the same clients with or without this one.

## Loss, cycle, exit and study (unit C)
- **Issuer failure.** Each issue held as a month opens may fail that month: a yearly chance in config (`failure`) over twelve, times the credit market's stress. No coupon, and the whole position goes that month for the
  recovery: 60% of par on municipal bonds, 40% on corporate bonds, nothing on shares. The draw is a generator of its own (credit stream, entity 22), one figure a position (`luck`, kept in the close and bounded in a save).
  Forecasts and driven economies draw none (`luck` 1). A signed issue not yet bought does not fail. The study leaves failures out: 0.5% a year on a tenth of an issue for a quarter is under a tenth of a basis point of par.
- **Group retest (N8).** Before a subsidiary keeps unsold securities the group is closed on copies with the closing on the subsidiary's books (`groupStands` in `settle.ts`): consolidated minimum capital, or the debt and plan tests of a small
  holding company. If it fails, everything unsold is cleared, as for net capital and the house limit.
- **Exit.** Runoff as built by A and B. Once the desk is discharged (`completed` before this month, or never committed), a `distribute` order sends home all cash over the tax owed: earnings kept first, then capital paid in (`homeward`).
  Registration, contract dates and FHC standing are not asked again; the board's vote, `safe` and the funded pro forma are. 9.17.4 has nothing left to protect. Other lines are unchanged.
- **What it might fetch.** `underwritingValuation`: the common indication (sales and earnings multiple, growth, quality, cycle discount) on the line's last twelve closes. Quality is the share of work ended that came to a close. A partner's
  account is compared by the pay it saves and the share of each mandate at which it leaves as much. No buyer, no proceeds, no transfer of securities.
- **Study** (`businesses/capital-markets-economics.ts`). A mandate goes through the desk's own `close` in a market that stands still until nothing is left; its monthly flows, less pay, platform, review and shared costs, give the year at every
  pace, every change of sign (one team, and hiring as the pace grows), and a 120-month path with a year's ramp. Adverse: spreads doubled for good, clients as few as `climate` says, and a fall of 2 points of yield and a quarter of share
  prices taken once as the ramp ends. `bin/capital-markets-study.ts` works the same from figures typed by hand and stops on a difference of a dollar or of any count.
- **FHC standing** is read in the reports phase after the regulatory calendar's own report step (`standingSteps`), so an action raised by a finding past due counts the same month.

## Issuer boundaries (B4)
A mandate never names the group. `issuer` is a number of the invented flow; nothing in the desk calls corporate, instruments, register or
acquisitions. A take that names the bank (1), its holding company (2) or a subsidiary's ID is refused (`inGroup`). Over a year of client deals every one of those states, and the whole bank, is
  identical to a twin's that signed nothing. Inventory never moves between entities: there is no order for it.

## Who decides
| Act | Manual | Policy | Delegated | Always the player |
|---|---|---|---|---|
| Take a mandate | signed only | every one inside the bounds, best fee first | same, at the house pace and spread floor, none in stressed markets | launch, exit, sale, conversion, partner, renewal, restart, funding |
| Sell inventory | orderly, or signed clearance | same | same | the bounds: largest commitment, most inventory, least spread, revenue issues or not |
Bounds open at zero: until the player sets them no automation signs anything. A signed take is accepted in every mode.

## Versions, forecast
SAVE 111, RULE 54, once for the stage. Five empty leaves move the pins; `beforeUnderwriting` removes them by their place. Forecast packets keep the last closes, offers and bounds.

## Checklist map
| ID | Files | Test | Unit |
|---|---|---|---|
| A1, A3 | authority.json, powers, lifecycle | capital-markets-authority | A (A3 with 32: B) |
| A2, D6[A] | capital-markets (`permits`, `choose`) | capital-markets, -authority | A |
| A4, D2[A], D3[A] | capital-markets, -book, settle | capital-markets, -authority | A |
| A5 | coa, tax, reporting lines | capital-markets-books | A |
| B1, A3, B3 [runner] | powers, lifecycle, settle, dealer, validation | investment-bank-authority | B |
| B2, B3 | capital-markets-book, investment-bank | investment-bank | B |
| B4, B5, D1, D2, D8 [B] | capital-markets, books, profit | investment-bank-guards | B |
| C1, C2, C3 | capital-markets-book, capital-markets, settle | capital-markets-cycle | C |
| C4 | capital-markets-economics, bin/capital-markets-study | capital-markets-study | C |
| D4 | settle (`homeward`), selectors, economics | capital-markets-exit | C |
| D5, D7 | selectors, health, reporting | capital-markets-views | C |
| FHC standing | month/organization, month/index | fhc-standing | C |
| C2 | capital, tax, rate-positions, rate-risk | capital-markets-books (single position), cycle | A then C |
| D1, D8 | save, identity, validation, run.ts | capital-markets, save | A, B, C |
| E2 | previous-books `beforeUnderwriting` | capital-markets-books, save | A |
| E5–E7 | capital, orders schema | capital-markets-books | A |

## Defaults proposed (other course)
1. 9.28.1 One desk engine with a mandate `kind` (a copy per line).
2. 9.28.2 `muniDealer` at the bank, `muniDealerCompany` at the BHC; no bank operating subsidiary (add one).
3. 9.28.3 GO always; revenue issues only while the bank is well capitalized at its last close (12 USC 24(Seventh)), for the subsidiary too (12 CFR 225.28(b)(8)); conduit, corporate and equity never. Assumption from memory of the law, no source fetched (revenue barred outright).
4. 9.28.4 Department and nonbank subsidiary alike need municipal securities dealer registration alone, as 12 §3 row 33 is written, so the subsidiary may borrow and pay out like any BHC subsidiary (the stricter reading: a nonbank dealer is a broker-dealer in law, with FINRA membership of six months, statutory net capital and 9.17.4's ban. A new hard gate, CLAUDE §2.9: the owner's choice).
5. 9.28.5 Firm commitments are signed at lock and settled at 11a the same month even if authority is then lost (sign at settlement).
6. 9.28.6 Five leaves, placed just before the syndication desk's two: fees 5.d.(2), marks 5.c, interest 1.e, inventory RC 5 (appended last; marks inside 5.d.(2); one income leaf).
7. 9.28.7 Whole purchase funded in cash at signing; shortfalls clear inventory at a deeper concession (a dealer loan).
8. 9.28.8 Partner = share of the issue in a several account less a lead fee (a fee split with all risk at the bank).
9. 9.28.9 Bounds open at zero (a style or mode change keeps them), automation signs only inside them (house bounds at opening).
10. 9.28.10 Inventory is priced off the shipped municipal classes less a bid concession; not liquid, not pledged (level-2B liquidity).
11. 9.28.11 Net capital, for ID 32 alone: 7% haircut on bonds and 15% on shares, held or committed, $250k floor (15c3-1's maturity grid, or 30% on unlisted offerings).
12. 9.28.12 Capital house limits: 25% for one issue, 50% for commitments and inventory, of the bank's total capital or the subsidiary's own equity (no limit, as the law allows; the group's capital for a subsidiary).
13. 9.28.13 Forecasts draw no mandates but may sign those on the table (drop them).
14. 9.28.14 An adequately capitalized bank may still sign general obligations if a pro forma keeps it adequate; the inherited `safe` applies while it is well capitalized (well capitalized for everything, as the other desks).
15. 9.28.15 Exit pays staffing's three months' severance once, the month after the book is cleared (one month, as the swaps desk).
16. 9.28.16 W8 figures of ID 33 in `capital-markets.json`, frozen before any result.
17. 9.28.17 (B) ID 32 registers like ID 27: license and FINRA together, from `dealer.json`; municipal issues stay with ID 33 (let the broker-dealer underwrite them; a second set of figures).
18. 9.28.18 (B) No advance to it and no distribution from it, as 9.17.4 (allow both down to an early-warning level).
19. 9.28.19 (B) Under its minimum it is suspended at that close and only the player restarts it; unsold securities are cleared first (a grace period; cure by itself).
20. 9.28.20 (B) A placement is best efforts, all or nothing under half (paid on whatever is placed; a second month to sell).
21. 9.28.21 (B) A sale of a company closes or falls through in its due month, on one draw (a hazard each month; a retainer).
22. 9.28.22 (B) Sales in hand are seen out through a suspension and a runoff, which may last up to twelve months with the team paid (hand them back unpaid).
23. 9.28.23 (B) Shares follow the economy's index at 1.2 times, with no risk of their own (a draw for each issuer).
24. 9.28.24 (B) 300% on all shares (100% while holdings are small, 12 CFR 217.52).
25. 9.28.25 (B) A policy ranks mandates by fee, whatever their length (by expected fee a month).
26. 9.28.26 (B) W8 figures of ID 32 in `investment-bank.json`, frozen before any result; the bonds' haircut stays in `capital-markets.json`.
27. 9.28.27 (C) A held issue's issuer can fail: 2 in 10,000 a year for a general obligation, 1 in 1,000 for a revenue bond, 5 in 1,000 for a company, times credit stress; 60, 40 and no cents on the dollar; sold off that month (no failures, since most bonds leave within months; or keep the defaulted bond and work it out).
28. 9.28.28 (C) A capital markets subsidiary that has wound down sends home all it has left, paid-in capital included, by a voted order (it stays, as for every other line; or a merger into the parent without an order).
29. 9.28.29 (C) That order passes the ordinary board vote and `safe`: while the bank is short of capital the money waits (let it go up then, since it is the parent's to support the bank with).
30. 9.28.30 (C) The group's capital is tested again before a subsidiary keeps what it could not sell (only before it signs).
31. 9.28.31 (C) The adverse study is a market that stays bad, with one fall in it (a fall every year; stress in one year alone).
32. 9.28.32 (C) FHC standing is read once a month, after the regulatory calendar's reports (let an action of that step count from the next month).
