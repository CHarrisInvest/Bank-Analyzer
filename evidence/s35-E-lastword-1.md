# Part E, last word (reviewer 4, copy `side/chk-4`, put back as it was): **FAIL**
My own mind first (diff, checklist, inventory, then play); the handoffs, corrections and the three reviews after. Production build with the invariants on, port 5203, the invented counties with clients. Driver, texts and scripts: `scratchpad/rev4/`.

## BLOCKING
**W1. New. The municipal dealer of the holding company, started on the first capital the form proposes, can never take on one issue, and the launch says the opposite** (E10; `ui/launch-terms.json` `capital.muniDealerCompany` = $2,000,000, proposed for a bank of any size; `ui/families/capital-markets.json:131`).
- One issue may take 25% of the company's equity: $500,000 at the opening, less as it loses. The smallest issue the game ever draws is $1.5M ($3M varied by half). With a partner the bank's 40% of $1.5M is $600,000, still over.
- What the launch says: "What this bank could bring it today: 24 and $240M", "The most it can carry: 36 and $360M", "Covers its costs at 28 and $280M". Its one hint, "a larger first capital lets a company take on larger issues", does not say that this capital lets it take none.
- Played on the proposed terms: 152 clients in 30 months, smallest $1.54M, none takeable; $118K a month; stopped, equity gone. Its page meanwhile: "Room for more: Yes. It can take on more business", every offer "Left. It is larger than your bounds allow for one issue", though the bound is the law's and no bound of the player's helps. The page has no way to add capital to a company that owes nothing (F1's), so the launch is the only place to get it right.
- Show: catalog, that line, "Build it", sign as proposed; or `launchProposal(s,'muniDealerCompany','build')`, then `familyView(...).offers` against `limits.issue`.
- To mend: on the terms and the projection, set the largest issue this first capital carries beside the sizes clients bring ($1.5M to $45M, from config), and say so where it carries none; and beside the offers name the company's equity and not "your bounds". No rule changes. On this bank even the most the board allows (about $8M) reaches $2M an issue.
- The investment bank has a milder form: $8M proposed gives $2M an issue, its smallest is $5M, so it can underwrite nothing. Placements and sales of companies stay open to it.

**W2. Confirmed by my own play: reviewer 3's finding 1, what is left.** `ria` formed on $600,000 and closed in debt. The sums the page draws up (`pay-in.ts` `closing()`: owes less holds) were paid for 26 months: always one month behind, about $55,000 each time, never over, "does not do it". Paying all it owes in the first two months left nothing more to pay in from the third on. The page strands the player and calls the way out useless.

**W3. Confirmed: reviewer 2's N1.** With a sponsor bank signed in the same month, `launchReview` of prepaid cards answers open, no bars, and the engine takes it. Whichever is set up second never opens. `accountsTaken` (`settle.ts`) sees only desks already set up.

Reviewer 2's N2 ("fewer than it needs" of leasing that winds down) and N3 (a failed swap dealer "Works" under Partnerships) I read and did not play. Nothing I saw speaks against them.

## The engine difference: PASS
Read whole. New files only read. Each `submit...` keeps its old checks in the old order and only gains a reason; I compared every rewritten condition with the old one, the two abl and warehouse cases where the new text looks stricter included (the schemas already ask for `failedAt`). `idleReason` (syndications) and `undoneOrder` (title) are the old conditions moved. No config outside `ui/`, no saved field, no `SAVE_VERSION`. `save` and `economy-game`: 34 of 34, untouched. Five games: every new read asked before every month for 4 months, same save hash as the same game unread.

## Six lines taken from the catalog to their end on the screens
Launch forms and signing in the browser; approval, money and opening then in the engine; orders, months, closing and what follows in the browser again.
| Line | Verdict | |
|---|---|---|
| Processing (holding company) | PASS, note 1 | contract signed, $116,680 told; closed; $3,838,940.70 sent home, paid, page then "nothing is left" |
| Asset-based lending | PASS | nobody ever asked, and the page says "no borrowers yet"; closed in one month |
| Trust (outside clients) | PASS, note 2 | clients and assets roll; closed; 105 handed over for $31,500 as told |
| Customer swaps | PASS | no loan can carry one, said; closed |
| Community corporation of the bank | PASS, note 3 | a $500K loan signed, on the books the month after; closed |
| Municipal dealer (holding company) | FAIL, W1 | closed; $964,000 left, form to send it home |

## What the round of corrections added
Closing bills (game `owing`): $96,000 and $856,232.39 paid as proposed; the second company says the group's money is signed for already; both over in the month told, July and August 2029. Not for a company that still serves clients (W2). Money home: to the cent. Cause of a stop: true in all I saw. The joints: two merchant companies side by side each show their own agreement and figures, and add up; Performance and the first panel agree; change list and news name what was signed, with its sum; a closing signed on a title agency shuts its other orders with the reason.

## Rows of the checklist
| Row | | How |
|---|---|---|
| E.1 | NOT met | W1 (launch terms), W2 (closing), W3 (launch); the rest of what I played yes |
| E.2 | met | orders of the lending and client bank desks open only on what the last close shows (read) |
| E9.1, E9.2 | met | reviewer 2's play; I read the code and did not play them again |
| E10.1 | met | figures come from config (read; the family's tests pass) |
| E11.1 | met | pages of insurer and title read whole; the signed order named (`undoneOrder`, read) |
| E12.1 | met | contract, charge and closing played; "dropped by a closing" read |
| E13.1 | met | links and first explanation seen; credit table and CRA by reviewer 2's sums |
| 0.8 | met | above |

## Deliberate errors: 1 of 3 caught
A state license's fee shown at a hundredth: caught (`family-insurer`). **Not caught:** the regulator's hold taken from fund finance in `holds.ts` (four test files, `business-frame` in the games `collateral`, `desks`, `swapping` alone); the largest issue shown at 50% of equity in place of 25% (`capital-markets-view.ts`; the family's sim and web tests). Both figures are right today: a test each.

## NON-BLOCKING
1. Processing, first two months: "Nobody has been hired for it yet", no date under "What waits", and below "2 more start in January 2029". `firstDue` in `standing.ts` does not read its `book.hires`.
2. Trust and broker-dealer, approved or under review: "It hires once it is set up", while an officer is hired and paid during the review, as the launch form says.
3. Community corporation while it finds its feet: "Room for more: No" beside "Can take on 1 more in the coming month". Its launch counts its size "in dollars paid in to tax credit funds", which only the bank's own desk may buy, and says it covers its costs at $23.3M where the terms say it does not (study of part B).
4. The month after bills are paid in: "Its owner is to pay in the $96,000 it owes" beside "nothing more needs to be paid in" (seen on both companies; reviewer 3 has it too).
5. Active businesses lists a closed company as "nothing is owed" and not that $964,000 waits in it.
6. Of a closing or closed business: "Why it took no new business: It is winding down"; "takes nothing new until it is paid"; "no amount of lending covers its costs of $22.3K a month" with its people gone.
7. Municipal dealer's study: it covers its costs at 28 issues, and in a bad year at 21 (part B).

Not run: whole suites, the project's browser tests, visual, 200% text, keyboard walks (reviewers 2 and 3 did), the timed game.
