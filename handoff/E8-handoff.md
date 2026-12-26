# Unit E8: broker-dealer and insurance agencies (paths under denovo/)
Lines brokerDealer, protection, localAgency, limitedAgency, agency. Built. No month, saved field, `SAVE_VERSION`, pin, saved sentence or digested file changed.

## Built
- **Broker-dealer's page**, beside what E7 shows of any adviser: net capital from its equity to what is left over what it must keep, in red when short, and what follows; clients' money and securities apart, at the clearing firm; margin, sweeps and what of them is not insured; its membership review.
- **An agency's page**: what it sells with policies, premium, insurers' rate and its part of new business; its insurers and until when each appoints it; what moved its premium (six lines that add up); its months in an agency's own words (policies, commission); the license, pay for volume, commission given back, customers' view of it. Credit insurance: the loans it may cover. The small-place agency: the people of the place against the limit. How it works.
- **Launch**: `AgencyTerms`: what it sells, a second insurer and its share, and what the people cost and can do. `WealthTerms` says what net capital a dealer has to keep.
- Words in `ui/families/{agency,wealth,clients}.json`, figures by path; the product books in `ui/families/agency-books.json`.

| Order | Control | Refused or left when | Held by |
|---|---|---|---|
| service (price, growth, people) | `DeskPolicy` | B3's | B3's |
| service `brokerage`, `linkedDeposits` | as in E7 | as in E7 | E7's |
| service `delivery` | Bring accounts over from the outside broker | no program with such accounts, other prices, services that cannot move, busy, no room; and in the month, trades not settled: `monthAhead` tells it before signing | sim, web, browser |
| `relicense` | File for a new license | it still runs, is being decided, was refused lately, no insurer, busy, or the engine's gates | sim, web, browser |
| `agencyTransfer` | Hand its clients to a successor | `handoverBar`; and at the lock (license run out, people, systems, cash), told by `monthAhead` | sim, web; refusal in browser |
| launch, close, start again, money | B2b's, B3's panels | theirs | browser: launch terms, closing, restart |

## New in the engine (reads only)
`agency-view.ts`, `delivery-view.ts`, `DealerView.delivery` in `wealth-view.ts`; the five lines in `family-views.ts`. Whether a license can be filed for is asked of the engine's own order on a copy. 2,880 random orders on four desks over 480 months, by this engine and the base's: same answers, codes and hashes, a reason for every refusal.

## Shared files changed
`launch-fields` (`agency.book`, `agency.alternate`, in E7's commit); `clients.tsx` and `clients-words.ts` (mine, E7): an agency's own words for its months. Nothing of lane A's or the coordinator's.

## Choices by default (the other course)
- **How many accounts come over** is a fact, from the worked example of the spec: 50% agree, 80% of those can move, 25% are held back (let the player claim more, which costs nothing).
- **Ordering accounts over** is open while trades are unsettled, and says that nobody would come: the order stops new trades, so that the next one works (hide it, and it could never be had).
- **A new license** runs 60 months, for the old one's kinds of cover: a fact.
- **What an agency sells** is one of four books (home and business; life; health and benefits; all), each split evenly; credit insurance has three. Free shares by product would be more fields than they are worth.
- **Handing policies on** costs $15 each, the study's cost of winning one afresh. The game takes $0.

## What a reader should know
- A license cannot be renewed ahead: every agency stops for some months when it runs out. An agency that is closed without one cannot hand its policies on. Both are the game's rules, told on the page.
- An agency of one person loses money at any size it can reach on the proposed terms, as the launch's study says. For Phase 12.
- **Left out**: `receipt`, what is recovered of a margin loss: the last close shows the loss and nothing to recover (the owner's answer 3). Annuities through the group's agency: some 0.04% of what clients bring in a year (about $1,900 on $5M), for a form that has to name an agency at work, its insurers and its life license. The launch says instead that such an agency takes no part. The order that appoints the group's own insurer is E11's.

## Afterwards ("E8, look")
The reasons at the head of a stopped agency's page, and under "Not open now", link to "File for a new license", which takes the focus: `restart-words.ts` (one line, for agencies alone), `words.ts` (`licenseLink`, one line of `placeOf`), `use-chosen.ts` (the key `order`).

## Existing tests changed
`business-games.ts` gains `brokers` and `licensed`, each with a row. None else.

## Checks
- Vitest: family-dealer-agency 12 and dealer-agency 7 (new); family-trust-wealth 22, trust-wealth 20, business-games 21, start-business 863, launch-terms-form 593, agency 29, dealer 13, business-words 263, config 207: all pass.
- Playwright: dealer-agency 4 (new), trust-wealth 5, launch 15: all pass.
- Types and eslint of the changed files: clean. Looked at: dark at 1440, light at 1280, 200% text.
- Not run: whole suites, `pnpm verify`, visual.

## Records needed
OWNER_DECISIONS rows for the choices; the design log. Committed screenshots: none beyond A1's.
