# Stage 35, parts A to D: review 2, the use of it

**FAIL: four BLOCKING findings, all of them words that are wrong or missing at the moments a business goes badly** (stopped, closed, refused, waiting for its money). Each is small to mend. The rest is of a high standard: launch, withdrawal, bulk edit, partnerships, performance and health played without a fault in their figures.

Played in Chrome on a production build of side/review-ad-2 with the invariants on (own servers on ports 5311 to 5313): the real data from founding (seed REVIEW-2, default bank, Etowah County) to January 2029, and 11 of the 13 games of `test/business-games.ts` (not `group` and `proposing`) on the browser's data, plus a bank with eleven businesses, a failed bank and a $60M bank made here. Screenshots: scratchpad/review-ad-2/shots. My scripts are taken out of the copy again.

## Checklist rows
| Row | Result | How known |
|---|---|---|
| 0.1 guidance | PASS | what, affects, effect, peers, risks shown on catalog launch, terms, bulk edit, business orders, renewal, bid |
| 0.2 figures from config | PASS by reading | no judgment figure typed in the nine new ui files but three advised sizes (25,000 accounts; $250M and $500M). I changed no figure |
| 0.3 words, dollars, dates | PASS | every text of businesses and business-orders read, the rest read as met on screen and searched for figures and banned marks; none on the pages played |
| 0.4 why refused | **FAIL** | order refusals are good; a refused proposal and a closed line are not (B2, B3) |
| 0.5 draft, applied, undone | PASS | signed: bulk edit, terms, launch, payment, closing, handover, renewal, bid. Withdrawn and signed again: a payment |
| 0.6 reserved acts | PASS | delegated bank: launch, payment, closing and renewal were still mine |
| 0.7 themes, keys, sizes | PASS with N1, N8 | both themes, 1280 and 1440, 200% text, touch, reduced motion; Tab, arrows, Space, Enter, Escape |
| 0.8, 0.9 | not mine | reviewer 1 and GitHub |
| A1.1 section and tabs | PASS | 153 links of the six tabs, all 60 lines and all 57 steps followed: none leads nowhere |
| A1.2 names | PASS with N3 | 60 names; two other screens use other names for them |
| A1.3 business page | **FAIL** | B1 |
| A2.1, A2.2 | PASS | changes, Home and refusals in words |
| A2.3 projection | PASS | 12 months, five years, line's own result, what is granted, a closure of the bank told, retry after a stopped worker, no stale figure while slow |
| A2.4 speed, A2.5 saves | not timed; saves PASS | all 13 made here by the engine, 11 opened and used |
| B1.1 catalog | **FAIL** | reasons good but for a line once had, proposed or refused (B2, B3) |
| B1.2 break-even | PASS | by way, bad year, "at no size it can reach" explained |
| B2.1 launch | PASS with N2, N4 | five steps, real data and others, bounds, dates; approved in the month told |
| B2.2 withdrawal | PASS | a payment withdrawn by double click and signed again; dialogs of a closing and a handover read and escaped, focus back. A launch was not withdrawn by me |
| B3.1 active | **FAIL** | bulk edit with refusals per row is excellent; closing and first payment say wrong or too little (B2, B4) |
| C1.1 add-ons | PASS but for B2 | 57 steps, needs, cost, months |
| C2.1 partnerships | PASS | renewal, bid, withdrawal of a provider with its month, offers |
| D1.1, D1.2 performance | PASS | six kinds of row, four sets of books, five periods: each says it ties; one month's rows added by hand; processor $15,861.84 + $28,271.56 = $44,133.40 |
| D2.1 health | PASS | contribution, trend, volume and price, distance, both ways of overhead |

## Blocking
**B1. A stopped business says that what stopped it is cleared when it is not, and sends the player to the page they are on.** Units A1 (`apps/web/src/screens/businesses/words.ts:116`; held by `test/businesses.test.tsx:135`) and B3 (`packages/sim/src/businesses/lifecycle.ts:78`).
By the screens alone: `atWork`, start Syndications with an agreement of 12 months, renew, pay, play to June 2029. Its page says "Allowed: No. What stopped it is cleared. It waits to be restarted", beside "Its agreement ran out, May 2029" and "Start it again: What stopped it still stands, or would stop it again at once. Its page says what." Nothing there says that the agreement is renewed under Partnerships, and no link leads there; after renewing, the restart opens a month later. The same false sentence in `providerDown` (April 2029, the clearing firm down until May), in `suspended`, and for a sponsor bank the board will not restart. "Cleared" may be said only where the restart is open; else name what stands and link to where it is mended.

**B2. Closing a line for good is not told, and afterwards the catalog gives a false reason and impossible advice.** Units B3 (`packages/config/data/ui/business-orders.json:12`, `closing`) and B1 and C1 (`lifecycle.ts:184` shown by `LineDetail.tsx:67`, `StartBusiness.tsx:601`, `add-on-words.ts:51`).
By `startsAgain` (`lifecycle.ts:245`) treasury and its add-ons, cards, trust, wealth, broker-dealer, sponsor lines, home loans, servicing and guaranteed lending can never be started twice. The closing form says only that taking nobody new "cannot be undone". Real data, and `desks`: close Treasury management. Once closed, and 14 months later, the catalog says "Closed to the bank now. This must be mended first. The bank already has this business or has proposed it, or was refused it too lately to ask again", and its add-ons (ACH origination looked at) say "Start that line first, and wait until it is at work", which can never be done. Partnerships and the launch of cards do tell the limit, so the words exist. Answer 10 asks these units to tell it, from the engine.

**B3. A proposal the regulator refuses is a dead end.** Units A1 (`businesses.json:108`, `BusinessPage.tsx` Waits), B1.
Real data: Agent card program refused in October 2026 and again in June 2027. Its page: "It was refused and will not open under this proposal", "Next date: None", "Nothing: it is over". It names neither who refused, nor what was spent, nor that it may be asked again and when; one line of Home says who, for one month. The catalog gives the three-way sentence of B2 with no date, though the rule is six months (`reapplyMonths`) and the review's date and answer are in `cases[].reviews`. Each cause needs a sentence of its own: the bank has it, it is proposed, it was refused and may be asked again from a month named, it was closed for good.

**B4. The first payment warns of a deadline that does not exist.** Unit B3 (`packages/config/data/ui/guidance.json:1358`).
"Approval does not wait for ever: the board's lasts eight months" stands where an approved business waits for its money. `desks`: Asset-based lending, approved, not paid for: a year later the page and the order are the same, it is paid 12 months on and opens. The eight months end with the approval to open. A player pays in haste for a rule the game has not.

## Non-blocking
- **N1** (B3, `ActiveBusinesses.tsx`). In the table names and the stage are cut at 1280 and 1440 ("Approved, not…", "Registered adviser of the…"; in touch the headings too: "Where it sta…"). What it lacks, next date and owner are off the right edge with no word that there is more; Health and Performance say so. The whole name is in a tooltip and on the page, hence not blocking.
- **N2** (B2b). The launch says a review "may be refused" and never the odds. Risk > Applications shows 82% for the same kind of review on the same bank; the two refusals above cost $50,000 and a year.
- **N3** (A1, known; E13 could take it). Lending and Deposits lead by other names: "Banking as a service" to Sponsor bank, "Lending to financial firms" to Fund finance, "Wealth management" to Investment program, "Credit cards" to Own card issuing.
- **N4** (B2b). A purchase can be signed by a $60M bank and costs $25,000 to file. That none is completed is said at steps 1 and 3, not at "Review and sign"; step 4 blames the board ("an order it needs would be refused… capital, cash"), as if more capital would complete it.
- **N5** (B1). "Opens in 5 months, January 2027" in the catalog is the month of approval: money goes in the month after and work starts in the next (the launch's own projection says February, then March).
- **N6** (A1). A desk just paid for shows "Staffed: No. Nobody works there" for two months beside "Working: Yes. It serves its customers". Say that its people are on their way. "Yes, it serves its customers" also stands with no customers.
- **N7** (B2b). One figure in three forms: 15 bps (terms), 0.15% (catalog), "15 hundredths of a percent" (review; `launch-words.ts:34`). 19 §7 asks for bps.
- **N8** (A1, B2b, B3). A link to a business's page or into the launch leaves the focus on the document, and so does "Renew the approval"; the other orders move it to what they say. Tab goes on from the section's tabs.
- **N9** (B3). "Withdraw the proposal: It has opened already" on a business whose page says "Approved, not set up". Withdrawing a payment says "the board's approval of it goes too", which reads as the business's approval.
- **N10** (B2b). Back in the browser from step 3 leaves the launch and drops what was changed without a word.
- **N11** (C2). A supplier that works shows "Stopped now: Syndications", which stopped for its agreement.
- **N12** (G2). Home and Changes show "Aug 2026 Business (Consent). Within mandate" after each launch.

## Not run
The suites, lint, types; timings; no axe is in the project; Edge and the committed images; the compact density; 1440 in every state; the withdrawal of a launch; a struck county (F2).
