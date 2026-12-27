# H1.1: what each journey is played by
Browser tests are in `denovo/apps/web/e2e/` (B), component and word tests in `apps/web/test/` (W), the engine's in `packages/sim/test/` (S). Each test named in quotes was read; of files named without a test (`withdraw-*`, `business-refusals`, `business-words`, `insurer-stress`, `exits-all-lines`) their names and a part. What a test does **not** do is said. **New** = written by H1 (`journeys.spec.ts`, `interrupted.spec.ts`).

## Kinds of route
| Route | In the browser | In the engine |
|---|---|---|
| Outside company | B `active-businesses`: "takes a line from its launch to its opening by the screens alone" (launch, approval, payment, funded). **New** "a business from the catalog to its first month, to work, to its end…" (also at work, closing, over) | S `launch-ahead`: "opens where the game does when the same orders are signed" (abl, swapOffice) |
| Build | B `launch`: "starts a business by its steps, takes the order back, signs it again and plays on to its approval" (stops at approval). B `active-businesses`: "forms a company on the capital its owner pays in, and sets it up…" (opening). **New** "builds a business itself, from its launch to its first people at work" (a desk of the bank’s) | S `launch-ahead`, the same (syndications, agency, processing) |
| Hire away a team | **New** "hires a team away for a business, from its launch to its first month at work" (until its people are there) | S `abl`: "uses the %s route without a second advance or fee" |
| Purchase | B `launch`: "takes a purchase from its launch to its approval, says that nothing is bought…"; "says at the projection and before signing that a purchase is never completed…" | S `business-authority`: "requires a public acquisition vote and never settles the purchase". W `purchase-words` |

## Refusal
| Case | Test |
|---|---|
| A launch, at its approvals, beside its projection and as it is signed | B `launch`: "says why a launch would be refused at its approvals…" |
| A change of who decides, beside the projection and as it is signed | B `businesses`: "says why a draft would be refused beside its projection, and again when it is signed" |
| An order that would undo another signed the same month, by that one’s name | **New** "the group’s money…" (terms that would undo capital signed under Corporate); B `insurer`: "pays capital into the title agency…" |
| A figure outside what is usual, at the field | B `launch`: "signs for no less than is usual…"; B `active-businesses`: "takes no handover for less than is usual…" |
| An order not open, with the reason | B `active-businesses`: "withdraws a proposal before it opens, and closes a business…", "starts a stopped business again once…" |
| A family's order that another signed order bars | B `insurer`: "pays capital into the title agency, is told that order by name…" |
| Every reason in words | S `business-refusals` (whole file); W `business-words` |

## Who decides, several at once, taking back
| Case | Test |
|---|---|
| Manual on one business, in force | B `active-businesses`: "changes who decides on one business alone…" (not played on) |
| Policy, Manual and Delegated from Delegation, a month played, staffing changing hands | B `home-delegation`: "gives each business a mode of its own under staffing…" |
| What each mode has in force is what the month runs on | S `desk-terms`: "takes each order said to be open, and its terms run as they are told" (every kind of desk) |
| Several businesses changed at once, those that cannot named | B `active-businesses`: "changes the terms of several businesses at once…" (applied, not played) |
| The same taken back | **New** "takes back a change made to several businesses at once: each has the terms it had" |
| A draft discarded | B `businesses`: "says why a draft would be refused…" |
| A signed order withdrawn; two that stand on each other; after a reload; on its own page; a handover | B `businesses`: the four from "takes back an order signed for the month to come…" to "leads from a handover withdrawn…" |
| The game is then as if never signed | S `withdraw`, `withdraw-lines`, `withdraw-kept`, `withdraw-hosts`, `withdraw-random` |
| A proposal withdrawn after its month, with the filing not given back | B `active-businesses`: "withdraws a proposal before it opens…"; S `business-authority`: "preserves overlapping application IDs…" |

## Approval
| Case | Test |
|---|---|
| Granted | B `launch`: "starts a business by its steps…" |
| Refused | S `business-authority`: "keeps a refused plan out of coverage through the reapplication wait" (played). **New** "a review refused in the month its answer falls due…" (the engine’s own draw; read before and after on Applications, its page, Home, Active businesses, Partnerships, Delegation, Forecast, the catalog and the launch). B `active-businesses`: "says of a line refused who refused it…" |
| Run out, then renewed | B `launch`: "renews an approval that ran out on the way…" |
| A license run out, filed for again, granted, started again | B `dealer-agency`: "files for a new license of a stopped agency…" |
| An agreement run out, renewed, started again | B `active-businesses`: "starts a line again that its agreement stopped…" |

## Exit
| Case | Test |
|---|---|
| Closed, to its end | **New**, the first journey (a desk). B `active-businesses`: "pays what a company owes that winds down, and sees it finish" (two companies), "ends a dealer that closed in debt with clients still served…" |
| Its customers handed over as it closes | **New**, the first journey (treasury). B `cards`: "hands the cards of a closing agent program to their issuer…"; `clients` (two), `lending` (servicing), `sponsor` (two), `files`, `trust-wealth`, `pools` |
| Handed to an outside company | B `active-businesses`: "hands a business to an outside company…" (signed). **New** "hands a business to an outside company and plays it: one closes, the other opens in its place" |
| A price asked | B `active-businesses`: "asks a price for a business with customers…" (signed). **New** "asks a price and plays the month…". Not a client or a cent moves: S `business-service`: "quotes half the last book without moving a single client…" |
| Taken over by its state | **New** "a company its state takes over…" (storms drawn by the engine from its seed, to its end). W `seized-frame`; S `insurer-stress` |
| Money sent home | **New** "the group’s money…" (from Corporate > Structure). B `active-businesses`: "brings home the money of a company that is over"; S `closing-money`: "sends all of it home on an order the game takes" (every company), `exits-all-lines` |
| Stopped by an unpaid bill, paid, started again | B `active-businesses`: "starts a company again that could not pay its bills…" |

## Interrupted
| Case | Test |
|---|---|
| The engine stops as an order is signed: before it has it; with it done and the answer lost | **New** "the engine stops as a closing is signed, …" (two) |
| The engine stops as a month is played | B `save-list`: "a stopped live worker reports an interrupted turn and reload opens the committed revision" (no business) |
| The save cannot be written | **New** "a closing whose save cannot be written stands in the game…"; B `recovery`: "a failed checkpoint stops a load…" (a deposit rate) |
| An answer that comes late | **New** "an answer that comes late changes nothing…"; W `forecast-client`, `recovery` |
| A projection that fails, asked for again | **New** "a projection of an order that fails is asked for again…"; B `forecast`: "a stopped forecast worker can retry…" |
| Reloaded, exported, imported, or by the engine alone: the same hash after four months | **New** "a game with businesses goes on alike…" |

## One figure wherever it stands
**A line’s result.** **New**, the first journey, in the month it is paid for, two months on and while it closes; "the group’s money…" for a settlement company. To the cent against the engine: Performance's and Reports' files. In dollars: Active businesses and its page. As shown: Home, Business health, Partnerships. Forecast, Delegation and Applications have no such figure: read for where it stands, Forecast at the end too. Risk > Limits: treasury has no limit of its own there; B `risk-lines` plays those that have.

**The group’s money.** **New** "the group’s money…": capital for two businesses in one signing, on Structure and on each page; withdrawn, with the hash of the game that never signed; paid, on Structure, in Reports by each company’s own books, and on Home; a loan of the bank’s, owed and paid back, on Structure and in Reports; money home, on Structure, the company’s page, Home, and in the holding company’s books. Home and Performance show results and no capital. B `group-money` plays the form, the bills of the holding company and the small dealer.

## Left open
Whether auto-advance stops for a business that needs an answer: another session hands that in. Until then no test here plays it (G2: the game stops for alerts alone).
