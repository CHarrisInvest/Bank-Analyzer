# The last word on Stage 35, parts A to D (tree abe31b3b): FAIL
Three faults block: two new, both false words on screens a player reaches (L1, L2), and recheck 2's R1, which I reproduced by the engine. All are small. No game moves, and the rest holds.
Copy `side/ad2-3`, put back (compared file by file with `side/ad2-1`). Scripts, texts and shots: `scratchpad/review-ad-3/`. Played in Chrome on a production build with the invariants on, the browser's own data.

## Rows
| Row | | How I know |
|---|---|---|
| 0.8, 2.5 no game moves | PASS | Every changed line of `packages/sim/src` read: refusals gained reasons, conditions kept their order and sense, the rest are read models or arguments the month never passes. `cross.mts`: base and new side by side on 13 of the 15 games of `business-games.ts` (not `atWork`, `windingDown`), 1,304 random orders, 216 months, 80 forecasts: same answers, codes, states, hashes. Reading every view moves no hash. The base opens this build's saves |
| 0.4, A2.2 reasons | PASS | no refusal of the 1,304 without one |
| 0.9 types only | PASS | the web app's two worker files alone import values of the engine |
| 0.3, 0.7, A1.1 | PASS as far as looked | about 20 pages read in full; one in light at 1440; no page error |
| A1.3 business page | **FAIL** | L1 |
| A2.3 projection | **FAIL** | L2 |
| B1, B2.1 catalog to closing | PASS | `joints.mts`: 17 lines and ways of 15 families paid for as soon as they may be: the month they open is the same in catalog, projection and game. 23 told to close, 20 of them played to their end: where the page says the line may come again the game takes it, and refuses the rest (both card lines and guaranteed lending still wound down after 40 months). Processing by the screens from catalog to its first payment |
| B2.2, answer 8 | PASS | `wd.mts`: 163 withdrawals through a save, 25 months emptied order by order: each equals the bare month but for the board's refused minutes. In the browser after a reload: named order first, both gone, focus kept |
| B3.1 active | **FAIL** | R1; the rest PASS |
| C1.1 add-ons | FAIL by L1 | else PASS |
| C2.1 partnerships | PASS | renewals: page and row show the same new month |
| D1, D2 | PASS as far as looked: pages of one bank read, their figures not reckoned again | the reviewers' own runs are far wider |
| Closed, removed and unopened bank | PASS | `odd.mts`: every view answers, no line and no order open |

## BLOCKING
**L1. An approved purchase is told as something of the bank's that is up for sale.** A1 (`packages/config/data/ui/businesses.json:113`, `stages.marketplace`), C1 (`packages/sim/src/businesses/addon-trees.ts:277`), B1 and B2b (`LineDetail.tsx:86`, `StartBusiness.tsx:556`).
The launch offers "Buy a company"; signed and granted, the case stands as `marketplace`, which only a purchase can. Its page then says "Stage: For sale. It is offered for sale. It stays on the books until a buyer closes", and again under Allowed; "Funded: Not yet. Setting it up costs $3,200,000, which has not been paid", "Staffed: It hires once it is set up". Catalog and start page: "The bank has this business. It is offered for sale." Add-ons (a broker-dealer): "Stopped. The business has been stopped or is winding down. It cost to start $3,200,000". The bank owns nothing of it, paid no more than its filing, and sells nothing. Home alone is right: "The purchase is approved as a proposal. No purchase is closed in this game."
The player also is not told that this proposal keeps the line closed to every other way until it is withdrawn.
Show it: game `desks`, propose processing by purchase, play to its approval, open its page (`shots/e-purchase.png`; saves `purchase.denovo`, `purchaseDealer.denovo`). No test reads the screens' words for that stage.

**L2. The launch's projection says it counts no unsigned order, right under the ones it counts.** A2 and B2b (`businesses.json`, `projection`; `apps/web/src/components/BusinessEffect.tsx`, "What is not in these figures").
Beside every launch: "It counts what you have yet to sign: in November 2030 the bank pays $10,000 to set it up", then "... and no order is counted that you have yet to sign". The sentence is true of other drafts and false of a launch, whose whole projection rests on such orders. A2.3 asks for just this: what is conditional.

**R1 (recheck 2), confirmed.** B3. `payin.mts`, `desks`, settlement company stopped: paying what the page asks, month after month, it asks for $16,580, $30,900, $28,640, $12,060, while the company holds what was paid the month before; the restart opens after four payments, $88,180 in all. No test holds the sum: with `owedBefore` asked for another month (`restart.ts`) `restart` and `restart-words` still pass.

## NON-BLOCKING
- **L3** (B3, `Opening.tsx`, `launch-ahead.ts` `openingMoney`). The form for a first capital opens on a sum the game refuses: processing, $9,000,000, "The board says it is too large". What the board would take, $8,365,542, was told at the launch and is in `mostAtOnce`, not on this page. The launch also says a second capital payment follows; once formed, the page offers only the setup. A smaller sum opens the company all the same. Propose what the board takes; the second payment is F1's, so say so.
- **L4** (A1, `words.ts:178`; `unopened`). For a company "Its owner is to pay $2,000,000 to set it up", where the panel beside it says "The company pays".
- **L5** (B2b, `aheadText`). With the setup payment drafted, the projection counts a year of the business and ends "Processing for other banks is not open yet."
- **L6** (tests). Not caught by the files I ran: the renewed date on a business's page (`standing.ts`, `runsOut`, against `business-standing` and `partnerships`; the code is right), and the later of two companies that are down (`restart.ts`). The nine others were caught.
- Recheck 1's three and recheck 2's R2 to R6 stand; I found nothing against them.

## The tests
Read, whole or in good part: restart, service-lane, launch-ahead, line-history, business-health, terms-in-force, withdraw-random, performance, restart-words, guidance, and the first tests of active-businesses in the browser. They play the game and compare, and could not pass with the feature broken but where said above. `line-history` lists `marketplace` as a proposal, which is right; only the screens' words are not. 12 deliberate errors: 9 caught, 3 not (R1's sum, and L6's two).

## The earlier reviews
All findings of AD-review-1 and -2 were answered. Finding 1, 2, 3, B1 to B4 and N1, N2, N4, N5, N9 read true where I met them; R1 is what the answer to B1 brought with it.

## Not run
Whole suites, lint, types, examples, calibrations (GitHub). The real data. 200% text, touch, reduced motion, a second theme but for two pages. Hired teams' studies, and D1 and D2 beyond one bank.
