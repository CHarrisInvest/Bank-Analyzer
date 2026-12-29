# Stage 34, part 1: four repairs of losses and capital. Handoff

Branch `claude/phase-9-stage-34-repairs`. Measured from 0965846 (code of 5913ccd). Steps, each a commit of its own, for the long games:

| | Commit | What |
|---|---|---|
| base | 5913ccd | |
| +1 reserve | 43e35a5 | |
| +2 interest | 5dc45a7 | a3538e3 makes the same pass quicker: the games below end on the same hashes |
| +3 construction | 2a86ae1 | |
| +4 capital | 9e28188 | |
| tests, probes | later ones | no rule in them |

## Corrections after the early review (one batch, 25 December 2026)
| Finding | Done |
|---|---|
| B1. Investors in guaranteed loans paid one or two months | `caughtUp` in `businesses/sba.ts`. A loan kept by itself: its own record's sum. The pool: what its cohort paid (`guaranteedPaid`, within the month only), each position by what it had behind. The fee is for the same months. Test: ten cases, 30, 60 and 90 days, one to five months, both kinds beside each other |
| B2. Reserve tests | A 30-year home loan, a second-lien home loan and a card worked by hand; an unknown product now stops the test. A title three months old with a third of it one payment behind, against the same title all paying |
| 1. Months of a named loan in a save | Taken out again in the second round, below |
| 2. Rules no test held | A test and an error for each. The month's opening of missed interest is now the last month's close, so the monthly check sees a quarter's roll too |
| 3. Said plainly | Below, defaults 4 |

`errors.json` has 45 errors, all caught (the nine new ones run by themselves). Random play: seeds 1, 2, 4 to 8, 48 months, 0 bad. The pinned games end on the hashes of the table below. The older tests are not set again in this commit.

### Second round: a check that refused good saves
- **The fault.** The check of a named loan's `arrears.months` reckoned what it had missed from its cohort's rate today. A rate cut for one named loan lowers the cohort's rate, and the save of another that stayed behind was refused.
- **Mended.** The check is gone, with its test and its error. No rule of the game moves: the pinned games end on the same four hashes.
- **What a load no longer tells.** A named loan's `arrears.months` raised by one still loads, if it stays below the months the bank has held the loan. A cohort's rate moves with the market, with loans that join it and with rate cuts, so the interest does not say how many months it covers. All it can move is the servicing fee taken from the holders of a part, for the months altered, when the loan catches up. What the borrower pays is `arrears.interest`, held as before.
- **Test.** `interest-holders.test.ts`, "stays behind through every save…": two business loans of one cohort in a default game miss a payment, the larger goes on each of four programs, and six months save and load. With the check put back the rate reduction fails (`errors.json`, still 45: this one replaces the old).
- **The same mistake elsewhere.** Read, for a bound on the past reckoned from a rate or balance of today:
  - The rest of `savedArrearsProblem`: only the last half month is held to today's rate, and nothing changes a rate or balance between that accrual and the month's end. The upper bound is 100% a year, far above any rate, on a balance that gives up interest in step as it falls.
  - `commitmentsProblem`: a loan's balance against its own commitment, which shrink by the same share; its parts drawn against its age. No rate.
  - Companies' debts (`corporate/validation.ts`, `entity-validation.ts`): each past close is read from that close's ledger, and no company leaves the list or changes owner.
  - Cures of led, followed and retained parts: against what the month's opening recorded.
  None other found.
- **Random play.** `late.mts` now orders every program on named loans, then plays 12 months in which many loans miss a payment and the larger of each pair is given a rate cut. Seeds 1, 2, 4 and 5: 0 bad; 47 times a named loan stayed behind as its cohort's rate fell.

## What was built
1. **Reserve.** A loan one payment behind goes through the lifetime pass with the loans that pay (`credit/allowance.ts`). Both callers follow: the bank, and titles it holds. The other late stages keep their odds.
2. **Interest, the exact way.** `bank/arrears.ts`: by cohort and stage, whole cents, what each late loan would have earned; half a month at each end, at that month's rate, beside the accrual. It moves with its loans (`credit/delinquency.ts`, `loan-kernels.ts`). A cure pays all of it. Charge-off, new terms, foreclosure and a sale give it up. A named loan keeps its own months and sum on its record, unrounded, and pays the nearest cent. The cure event carries that sum: led credits, sold parts and titles are paid their share of it. Titles an outside servicer collects keep the months missed by stage (`matched-credit.ts`).
   It rolls forward by product every month: owed + missed − paid − given up. That is checked each tick.
3. **Construction.** `bank/commitments.ts`: the record holds what is lent (`balance`) and the commitment that stands (`committed`). Each such loan draws a twelfth of its own commitment while it pays, the last draw taking what is left. The pool draws on the rest of the cohort's commitment, and the cohort's share drawn is worked out again from both. A cohort with no such loan, and any product not drawn in steps, takes the old path.
4. **Capital.** `companyDebts` (`businesses/books.ts`), read from the companies' ledgers: what they owe others plus the allowance on their loans, less an advance of the bank's own. It joins the bank's other assets, and the average assets of the leverage ratio close by close. The group takes off what the bank adds. `leastOther` is gone and the load check is plain: no row below nothing.

## Each change apart
Invented games, `handoff/probes/steps.mts`; dollars; each column is the change from the step before. On the base the first two games have exactly the pinned hashes of `save.test.ts` and `economy-game.test.ts`.

| | base | +1 | +2 | +3 | +4 |
|---|---|---|---|---|---|
| **Fixed economy, 24 months**, hash | 845a033c7f1eeedd | d671ed81295b2f6e | 9cdc2ded67b7ba17 | same | same |
| allowance | 334,252.73 | +4,828.60 | 0 | 0 | 0 |
| net income, all months | −3,256,811.73 | −4,816.75 | +2,680.59 | 0 | 0 |
| **120 months**, hash | 4feb01eb8ba3b910 | c1d0e40571c83991 | cdb91a8395d08767 | same | same |
| allowance | 1,387,089.31 | +17,698.68 | +199.55 | 0 | 0 |
| paid on catching up, all months | 335,708.62 | −15.40 | +295,596.39 | 0 | 0 |
| net income, all months | −4,487,719.90 | +63,623.38 | +88,630.33 | 0 | 0 |
| quarter to month 36 | −306,161.17 | −694.14 | +2,721.00 | 0 | 0 |
| **Moving economy, 24 months**, hash | 885125328318501d | 8103c46bd4c89c1c | a4f2a65d990f12ad | same | same |
| allowance | 282,500.01 | +8,157.47 | +1.56 | 0 | 0 |
| net income, all months | −2,992,960.63 | −8,135.98 | +2,866.34 | 0 | 0 |
| **120 months**, hash | 9a2acb4835fd29df | 2dc275c08164cd4b | fdd02e3623f9990f | same | same |
| allowance | 2,200,868.98 | +19,307.37 | −43.26 | 0 | 0 |
| paid on catching up | 287,695.70 | +0.11 | +163,661.33 | 0 | 0 |
| net income, all months | −7,131,590.42 | −17,551.70 | +177,944.08 | 0 | 0 |
| quarter to month 36 | −105,277.66 | +4,926.40 | +7,602.94 | 0 | 0 |
| **Three counties, 60 months**: allowance | 2,213,259.73 | +122,282.40 | +114.40 | 0 | 0 |
| paid on catching up | 113,306.66 | +2,077.89 | +86,432.90 | 0 | 0 |
| net income, all months | −4,231,939.70 | +238,964.54 | +87,074.61 | 0 | 0 |
| **Home construction, 36 months** (checks off): loans | 39,402,918.14 | +0.78 | −0.78 | +224,844.73 | 0 |
| late loans | 1,829,321.45 | 0 | +0.01 | −1,251,342.59 | 0 |
| charge-offs | 44,695.70 | 0 | 0 | +602.39 | 0 |
| cash | 4,927,792.41 | +1,912.29 | +6,320.11 | −215,301.94 | 0 |
| **Bank with a community company, 40 months**: net income | −2,677,789.17 | −11,445.18 | +14,345.70 | 0 | 0 |

- **3 and 4 leave every game that has no such loan and no such debt the same**: every ledger close and the hash of the whole state.
- Traced, where +1 looks odd:
  - Fixed economy, 120 months. The allowance costs about $9,000 to month 92. Then a department head's yearly test for lean staffing falls in another month (salaries, months 93 to 97), and the release of the tax reserve moves (income tax, months 101 to 107).
  - Three counties. The bank's capital, and so its limit on one loan, is a few hundred dollars less from month 8, so its large loans are of slightly other sizes. From month 44 their fates part: one charge of $318,000 in month 48 does not happen. That is luck, not the rule.
- Repair 4 on the cases of 9.30.50. Twenty people, four months of bills: other assets 90,349,071 cents, as worked out for Stage 30; total ratio 160.4% where the debts taken off make it 182.8% (160.3% there, before repairs 1 and 2). One person, one month: 90,496,950 against 90,496,954; the ratio 0.11 of a point lower, as there.
- **The standard game on the shipped data was not played here.** It and the fixed checks are yours.

## Which kinds of holding collect all they missed (A4)
| Holding | Now | Evidence |
|---|---|---|
| Pool, by stage | all | `interest-owed.test.ts` |
| Named, led, titled, SBA (the investors' part since the review), bought | all, once, holders the same months | `interest-holders.test.ts`; `loan-market-closing.test.ts`, unchanged |
| Loans sold whole, collected by others | all their months, at the rate of the month they catch up | `interest-holders.test.ts`, last |
| Broker's securities line | all; failed calls never cure | pool; `eachPooled` in `arrears.ts` |
| Own cards | already did: 1, 2 or 3 whole months | `delinquency.ts`, `if (card)`. Left alone |
| Leases | already do: a late slice keeps its whole fee | `lease-book.ts` `take`, `join`. By reading |
| Home loans serviced for others | the investors' own. The bank earns no fee for the months missed | `servicing-economics.ts` `collect`. Part 2, with the desks |
| Community loans | never cure | `community-book.ts` 95–107 |
| Asset-based, fund and bank-to-bank lending | all up to three months late. **From nonaccrual: not** | `abl.ts`, `ndfi.ts` (`f.arrears = 0`), `correspondent.ts` 353. By reading |
| Warehouse parcels | **no**: a late parcel earns nothing and pays nothing on its cure | `warehouse.ts`, `if (!past)`. By reading |
| Securitized pools | **no**: interest on what pays alone | `trust-pool.ts` `collections`. By reading |

Those marked **no** or **not** are left as they are: see open point 1.

## What reads the bank's ratio, and now sees the debts
By reading, all of these read the stored position, so all follow: prompt corrective action, the buffer and payout share, the de novo 8%, the community bank ratio, growth room and lending gates (`capitalRoom`), dividend trials (`payout.ts`, `settlement.ts`), the need for the parent's support, exam ratings, the desks' own capital tests, Treasury's row, the capital screen. Total assets and the tangible ratio do not move. Capital can: the allowance counts in Tier 2 up to 1.25% of risk-weighted assets, so where that limit binds total capital rises by 1.25% of the debts added (the community example's investment limit goes from $3,638,504.73 to $3,638,550.37). Tested: buffer, payout, room by target, leverage, group (`owned-company-capital.test.ts`).

## Defaults taken, with the other course
1. A sale of a late loan gives up its missed interest. *Other:* the buyer pays for it.
2. A card table untouched, at the cure month's rate. *Other:* month by month.
3. Forgiven debt and a part sold shrink what is still to be drawn by the same share, as the grid always did.
4. **Against A5:** two of every three home construction loans never reach their whole commitment (82 of 120 in the reviewer's games). Those made in a quarter's second or third month come due with their quarter, a draw or two short. *Other:* a term by the month. Inherited; only the first month's loans reach twelve draws.
5. The bank still sets aside cash for the whole commitment when it makes a loan (`spare`). *Other:* the first draw alone. Changing it would break the reconciliation of the month's formation (`primary-loans.ts`).
6. The allowance on a company's loans is not added to the bank's Tier 2. The owner's words cover the assets.
7. A financial subsidiary worth less than nothing: what it lacks is added back, so nothing of it is weighed.
8. Titles collected by others pay missed months at this month's rate, not each month's own.

## Inherited tests changed, and why
| Test | Rule overturned |
|---|---|
| `credit.test.ts`, "holds, for a loan already behind…" | A missed payment carries nothing |
| `shocks-once.test.ts` | Added by hand what missed payments did not carry |
| `shocks-credit.test.ts`, "catch up paying…" | One month's interest however long behind |
| `led-agent`, `led-loans`, `led-settlement`, `retained-positions`, `retained-service`, `syndications` | One line each: a cure event says its interest, not a monthly rate. No expected figure moved |
| `owned-company-bills.test.ts`; `desk-orders.test.ts`, the swaps office of ten years (set again later, below) | A row may stand below nothing |
| `shocks-parts.test.ts`, "one kept by itself…" | No rule: it moves a loan's stage by hand and must move what it has missed too. **Please confirm** |

### Older results set again (the owner's word in chat, 25 Dec 2026)
In a commit of their own. 34 of the 37 failures of run 51844556366; each has a dated comment with the old figure and the figure with repair 1 alone. The old tests were run on the base, at +1, at +2 and at 9434e605, every assertion of them: all pass on the base; the figures at +2 and at 9434e605 are the same to the last digit, so repairs 3 and 4 and the corrections move none (but the ten-year swaps office, repair 4). No input or tolerance moves, but in the two tests named below.

| Largest | Cause |
|---|---|
| `warehouse-corrections`, replacement true, competing false: loss +$8,016 | At the staffing review of month 48 the last twelve months read +$5,626 where they read -$20,297. The bank does not run lean for one quarter, and the desk carries its share of the staff |
| `warehouse-corrections`, cash +$5,073 | Interest borrowers behind now pay when they catch up; a little less tax on a larger provision |
| `trading`, net of the sale -$3,011 | The bank is valued 0.02% lower, so investors ask for 943 fewer shares at the same offer |
| `customer-derivatives`, net -$619 | $934 more provision, $308 more interest, the rest small. The office itself is unmoved |

- `syndication-reconciliation`: the second credit asks 4.99 times the limit, not 5, in whole cents. No expected figure moves.
- `desk-orders`, the swaps office of ten years: counted months below nothing. It now holds that no row is below nothing in any month while in more than 48 months Treasury's weight less what the office owes would be; that less than nothing is refused in any row; and that Treasury has a return above nothing, where it had none.

Every figure set, cents where money. What the old test does not name is told by its place in the file; lists run in their own order.

| Test file | Case | Figure | Old | +1 | +2 | Final |
|---|---|---|---|---|---|---|
| agency | independently reconciles every quote and the actual cohort acq… | closingCash | -815455 | -815448 | -815473 | -815473 |
| agency | independently reconciles every quote and the actual cohort acq… | closingCost | 2074540 | 2074533 | 2074558 | 2074558 |
| agency | independently reconciles every quote and the actual cohort acq… | closingProfit | -815455 | -815448 | -815473 | -815473 |
| agency | independently reconciles every quote and the actual cohort acq… | paid25 | 20729 | 20727 | 20733 | 20733 |
| agency | independently reconciles every quote and the actual cohort acq… | perPolicy | 172051 | 172051 | 172072 | 172072 |
| agency | independently reconciles every quote and the actual cohort acq… |  | -1049479 | -1049473 | -1049493 | -1049493 |
| agency | independently reconciles every quote and the actual cohort acq… |  | -1452638 | -1452631 | -1452656 | -1452656 |
| agency | independently reconciles every quote and the actual cohort acq… |  | -1049155 | -1049150 | -1049170 | -1049170 |
| agency | independently reconciles every quote and the actual cohort acq… |  | -1452233 | -1452227 | -1452252 | -1452252 |
| agency | independently reconciles every quote and the actual cohort acq… |  | -1048890 | -1048885 | -1048905 | -1048905 |
| agency | independently reconciles every quote and the actual cohort acq… |  | -1451903 | -1451896 | -1451921 | -1451921 |
| customer-derivatives | consolidates the funded office once through holding-company |  | -18049375 | -18142695 | -18111270 | -18111270 |
| customer-derivatives | consolidates the funded office once through holding-company |  | -18470610 | -18563930 | -18532505 | -18532505 |
| dealer-corrections | preserves both stressed lien pools through recovery, reload a | liquidated | 25216957 | 25217123 | 25216854 | 25216854 |
| dealer-corrections | preserves both stressed lien pools through recovery, reload a | paid | 25216957 | 25217123 | 25216854 | 25216854 |
| dealer-corrections | preserves both stressed lien pools through recovery, reload a |  | 2521695 | 2521712 | 2521685 | 2521685 |
| dealer-corrections | reserves the worse current file once and carries only the bas |  | 3287012 | 3287008 | 3287019 | 3287019 |
| dealer-corrections | reserves the worse current file once and carries only the bas |  | 5589147 | 5589145 | 5589150 | 5589150 |
| equipment | reconciles Batch A through runoff, an unfunded obligation and… | unpaid | 25176231 | 25175896 | 25177894 | 25177894 |
| equipment | reconciles Batch A through runoff, an unfunded obligation and… |  | 26224882 | 26224888 | 26225622 | 26225622 |
| equipment | reconciles Batch A through runoff, an unfunded obligation and… |  | 25176231 | 25175896 | 25177894 | 25177894 |
| issuing | caps payables-only checking, earnings credit, billing and rela… |  | 1.48985203175 | 1.4898521194300889 | 1.489852066620654 | 1.489852066620654 |
| issuing | caps payables-only checking, earnings credit, billing and rela… |  | 2.56383145147 | 2.563811446289546 | 2.563828125868551 | 2.563828125868551 |
| issuing | caps payables-only checking, earnings credit, billing and rela… | basis | 173373848 | 173373858 | 173373852 | 173373852 |
| issuing | caps payables-only checking, earnings credit, billing and rela… | eligible | 156036463 | 156036472 | 156036467 | 156036467 |
| issuing | caps payables-only checking, earnings credit, billing and rela… | retained | 173373848 | 173373858 | 173373852 | 173373852 |
| issuing | keeps non-card ACH attachment and weights only the delivered c… |  | 298352656 | 298350327 | 298352267 | 298352267 |
| issuing | keeps non-card ACH attachment and weights only the delivered c… |  | 369659 | 369656 | 369658 | 369658 |
| issuing | keeps non-card ACH attachment and weights only the delivered c… |  | 0.004917313799426234 | 0.00491728278082262 | 0.00491730663952286 | 0.00491730663952286 |
| issuing | rejects erased, shifted or overstated grace in either product… |  | 7540857 | 7540860 | 7540859 | 7540859 |
| merchant | holds the full failed settlement until an exact reconciliation… |  | 322270861 | 322270527 | 322270630 | 322270630 |
| merchant | retains obligations during simultaneous interruption, runoff a… |  | 15260217 | 15260209 | 15260223 | 15260223 |
| merchant | settles an adjudicated charge after transfer, receives the est… |  | 98453009 | 98452960 | 98453052 | 98453052 |
| merchant | settles an adjudicated charge after transfer, receives the est… |  | 15260217 | 15260209 | 15260223 | 15260223 |
| merchant | settles an adjudicated charge after transfer, receives the est… |  | 3052043 | 3052042 | 3052045 | 3052045 |
| securitization | posts actual sale, ACL, retained, next secured and overlapping… |  | 218703 | 222085 | 222085 | 222085 |
| securitization | reserves competing cash at 11a and cannot use hoped-for procee… | cash | 130936931 | 130947070 | 130995836 | 130995836 |
| securitization | reserves competing cash at 11a and cannot use hoped-for procee… | gap | 69702438 | 69693534 | 69643672 | 69643672 |
| securitization | reserves competing cash at 11a and cannot use hoped-for procee… | reserved | 100638972 | 100640207 | 100639111 | 100639111 |
| title-company-study | agrees with a worksheet of its own on every case, keeps its | revenue | 3276730 | 3276600 | 3275945 | 3275945 |
| title-company-study | agrees with a worksheet of its own on every case, keeps its | rwa | 3027753 | 3027635 | 3027801 | 3027801 |
| title-company-study | agrees with a worksheet of its own on every case, keeps its | revenue | 7475169 | 7474908 | 7474451 | 7474451 |
| title-company-study | agrees with a worksheet of its own on every case, keeps its | rwa | 7226191 | 7225944 | 7226308 | 7226308 |
| title-company-study | agrees with a worksheet of its own on every case, keeps its | revenue | 3115950 | 3115791 | 3115626 | 3115626 |
| title-company-study | agrees with a worksheet of its own on every case, keeps its | rwa | 3009530 | 3009376 | 3009571 | 3009571 |
| title-company-study | agrees with a worksheet of its own on every case, keeps its | revenue | 7275463 | 7275140 | 7275196 | 7275196 |
| title-company-study | agrees with a worksheet of its own on every case, keeps its | rwa | 7169042 | 7168725 | 7169141 | 7169141 |
| trust | carries invested collective interests through an outage, recov… |  | 898590090 | 898590132 | 898590107 | 898590107 |
| trust | delivers every service once, separates collective interests, a… | collective | 1306537601 | 1306537843 | 1306537330 | 1306537330 |
| trust | delivers every service once, separates collective interests, a… | total | 4443169178 | 4443169625 | 4443168427 | 4443168427 |
| trust | delivers every service once, separates collective interests, a… |  | 146.0369155578192 | 146.03694943566578 | 146.03688308199875 | 146.03688308199875 |
| trust | delivers every service once, separates collective interests, a… | aum | 5035690749 | 5035691248 | 5035689902 | 5035689902 |
| trust | delivers every service once, separates collective interests, a… | billed | 3779696 | 3779697 | 3779694 | 3779694 |
| trust | delivers every service once, separates collective interests, a… | collective | 1481219891 | 1481220165 | 1481219582 | 1481219582 |
| trust | delivers every service once, separates collective interests, a… | income | 3778915 | 3778916 | 3778913 | 3778913 |
| trust | delivers every service once, separates collective interests, a… | pretax | -11779259 | -11779145 | -11779608 | -11779608 |
| warehouse-corrections | rejects changed lock and capacity even with a refreshed in |  | 739526311 | 739636607 | 740033613 | 740033613 |
| warehouse-corrections | ties actual installation, replacement false, competing fal |  | 51555981 | 51555694 | 51555710 | 51555710 |
| warehouse-corrections | ties actual installation, replacement false, competing fal |  | 134830931 | 134828963 | 134829038 | 134829038 |
| warehouse-corrections | ties actual installation, replacement false, competing fal |  | 1320664230 | 1320664103 | 1320664219 | 1320664219 |
| warehouse-corrections | ties actual installation, replacement false, competing fal |  | 135291412 | 135290268 | 135283881 | 135283881 |
| warehouse-corrections | ties actual installation, replacement false, competing fal |  | 138249825 | 138248679 | 138249664 | 138249664 |
| warehouse-corrections | ties actual installation, replacement true, competing fals |  | 1219644026 | 1219643757 | 1219645101 | 1219645101 |
| warehouse-corrections | ties actual installation, replacement true, competing fals |  | 139903930 | 139900952 | 140705545 | 140705545 |
| warehouse-corrections | ties actual installation, replacement true, competing fals |  | 142573188 | 142570588 | 143358356 | 143358356 |
| warehouse-corrections | ties actual installation, replacement true, competing true |  | 1219123723 | 1219123637 | 1219124458 | 1219124458 |
| warehouse-corrections | ties actual installation, replacement true, competing true |  | 113558954 | 113559474 | 113559315 | 113559315 |
| warehouse-corrections | ties actual installation, replacement true, competing true |  | 116378052 | 116378674 | 116384880 | 116384880 |
| warehouse | rebuilds day weights and matches actual principal, deferred fe… | pretax | -13561010 | -13560907 | -13560443 | -13560443 |
| wealth-corrections | denominates six portable clients in households with large dol |  | 21.42427337 | 21.424259970299406 | 21.424219438928915 | 21.424219438928915 |
| wealth-corrections | denominates six portable clients in households with large dol |  | 0.02827078 | 0.02826952309532395 | 0.02826955221492291 | 0.02826955221492291 |
| wealth-corrections | denominates six portable clients in households with large dol |  | 21.42427337 | 21.42425997029941 | 21.42421943892892 | 21.42421943892892 |
| wealth-corrections | denominates six portable clients in households with large dol |  | 0.02827078 | 0.028269523095323955 | 0.028269552214922916 | 0.028269552214922916 |
| trading | settles and discovers… (three) | net | 1595894664 | 1595560462 | 1595593658 | 1595593658 |
| trading | the same, and "locks prior quarterly estimates…" | shares | 14999670 | 14998623 | 14998727 | 14998727 |

`issuing`, 0.0049173…: the figure is a constant of the test times a share; the constant goes from 0.006220099590103659 to 0.006220090533266 (0.006220045407530 at +1).

- Left for the coordinator: `save.test`, `economy-game.test` (hashes) and `insurer-catastrophe.test` (Stage 33's, by the coordinator's word; not looked into here).

### As handed in first: results that failed (20 tests)
Nothing was re-pinned. All pass on the base and fail from repair 1 on; the figures shown did not move with repairs 3 and 4. Only the first pin of each is shown: others may follow it. The coordinator's full suite may find more of the kind.

| Test | Pinned | +1 | +2, +3, +4 |
|---|---|---|---|
| `save.test`, `economy-game.test` | hashes above | | |
| `agency.test`, closing cost | 2,074,540 | 2,074,533 | 2,074,558 |
| `customer-derivatives.test`, net | −18,049,375 | −18,142,695 | −18,111,270 |
| `equipment.test`, unpaid | 25,176,231 | 25,175,896 | 25,177,894 |
| `issuing.test`, three: clients; basis; payments | 1.48985203; 298,352,656; 7,540,857 | 1.48985212; 298,350,327; 7,540,860 | 1.48985207; 298,352,266; 7,540,859 |
| `merchant.test`, three | 322,270,861; 98,453,009; 15,260,217 | 322,270,527; 98,452,960; 15,260,209 | 322,270,630; 98,453,052; 15,260,223 |
| `securitization.test`, two: provision; cash | 218,703; 130,936,931 | 222,085; 130,947,070 | 222,085; 130,995,836 |
| `wealth-corrections.test`, three: referrals won | 21.42427337 | 21.42425997 | 21.42421944 |
| `syndication-reconciliation.test`, four | a third credit led in month 26 | not led | not led |

The last is a knife edge, not a loss. The test asks for five times the legal limit, of which the desk keeps half a limit: exactly the tenth an agent must keep. The limit was an even number of cents, 372,160,682. It is now odd, 372,105,469, half of it rounds down, and the desk is a cent short of a tenth. Asking a little less than five times (`lead(s, 5)`, line 61) would restore the scene; I have not touched it.

## Saves
New state: `LoanGrid.arrears`, `LoanBook.arrears` (four rows by product), `MaterialLoan.arrears`, `MaterialLoan.committed`, `bank.companyDebts`, `capital.companyDebts`, `begin.arrears` in a led month's record. A save of the base is refused by its layout; **`SAVE_VERSION` needs raising**. A load holds each to the rest of the save: missed interest is at least the half month just accrued, exactly that for loans that fell behind this month, and rolls forward; a construction loan has drawn whole twelfths, no more than its months, and agrees with its cohort; debts are worked out again from the companies' ledgers. What a load cannot tell: missed interest raised together with the month's own record of it, below 100% a year.

## Checks and results
- 103 test files near the repairs, 1,327 tests (loans, credit, storms, syndications, the group): 7 fail, all in the list above. Four in `workouts.test.ts` failed in that run on a fault of my quicker pass; mended, and that file passes since. The files of repair 4 (companies, capital, swaps, merchant, securitization): the rest of the list, nothing else.
- Types and eslint on `packages/sim/src` and the new tests: clean.
- Deliberate errors (`errors.json`, 36): all caught. Four survived the first run and four tests were sharpened.
- Random play (`late.mts`): seeds 1 to 3, 48 months, 0 bad, with sales, workouts, storms and 1,002 construction records seen. `owned-saves.mts`: all five lines, 60 months each, 0 bad.
- Not run here: the whole suite, the standard game, both backtests, the severe recession, any browser test. The other banks' own code (`industry/credit.ts`, `month.ts`) is untouched, so the replays should not move: by reading.

## Speed
This machine, alone, turn about, three runs each, an invented bank in three counties at month 60, with every check on:

| | Base | Now |
|---|---|---|
| A month, median of 96, before the quicker pass | 20.3–22.1 ms | 21.8–23.7 ms |
| Forecast of 24 months, fastest of 60 | 84.0, 84.7, 85.6 ms | 91.4, 86.1, 91.4 ms |
| Same, median | 92, 110, 126 ms | 108, 95, 115 ms |
| Save | 437,434 bytes | 439,711 bytes |

About 6% on a forecast by its fastest runs. The machine is noisy: single medians differ by up to a third either way. Please time the standard game (W13).

## What the records need
STATUS: the four items closed (reserve, interest, 82, 66 with 9.28.40), `SAVE_VERSION`, the 20 tests above. Log: this table, the defaults, open point 1. OWNER_DECISIONS: the owner's four, and defaults 1 to 8. 24 §7 lines 3232–3241 say a cure pays what it missed: true now. The words of `shocks.json` ("catch up with their interest") are true now too. No figure of config moved. CLAUDE.md could say: whatever moves `late` moves `arrears`; whatever changes a construction cohort runs between `openDraws` and `closeDraws`.

Shared files, edits small: `save.ts`, `loan-records.ts`, `books.ts`, `profit.ts`, `entity-validation.ts`, `corporate/capital.ts`, `corporate/validation.ts`, `loan-kernels.ts`, `loan-grid.ts`, `bank.ts`.

## Open points
1. **Answered by the owner, 25 December 2026, in this session's chat ("Handle as recommended"): these desks are mended in part 2, not here.** Three kinds of desk still lose missed interest when a borrower catches up: warehouse parcels, securitized pools, and asset-based, fund and bank lending once a loan has stopped accruing. The owner's words were "in every game"; the checklist asked for a table. I recommend mending them in part 2 with the other faults of the group's desks: each has its own books and saves, and none is in the standard game.
2. The `shocks-parts` harness line above.
3. The tangible equity ratio still divides by the bank's own total assets. The owner named the leverage ratio only.
