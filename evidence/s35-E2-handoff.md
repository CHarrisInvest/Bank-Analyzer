# Unit E2: cards and merchant services (paths under denovo/)
Built. No month, saved field, `SAVE_VERSION`, pin, saved sentence or digested file changed.

## Built
- **Agent cards, own cards**: agreement, figures (cards out and in use, applications, cost of a customer won, spending, income by kind, costs, losses, balances, behind), trend, break-even, how it works. Own cards also: credit terms in force beside what a rule ran the last month on, and lines given by credit tier.
- **Merchant services** (three lines): kind of agreement, merchants' money held and when it is settled, sales with what is passed on apart from what is left, losses.
- **Launch of own cards** (`FAMILY_TERMS`): a partner's name on the card, and taking over the agent program. The add-on tree's links to both now lead into the launch.
- Words in `packages/config/data/ui/families/cards.json`.

| Order | Control | Refused when | Held by |
|---|---|---|---|
| service issuing | Set its credit terms, the launch form's own fields and bounds | winding down; interest over the usual; a partner's card without a reward | sim, web, browser |
| cardTransfer | Hand its cards to their issuer | not winding down, cardholders still owe, none left, bills unpaid | sim, browser (agent) |
| merchant reconcile | Settle the processor's statement: the last close's sum, filled in | nothing is held | sim |
| merchant transfer | Hand its merchants to another processor | not winding down, statement held, none left | sim |
| merchant renew | the link to Partnerships (C2) | theirs | sim |
| launch with `upgradeFrom` | Raise its agreement to the next step, with who has to agree, by when, odds, cost | what bars a launch; terms better than usual | sim, web, browser |
| price, growth, people; launch, close, money | `DeskPolicy`, B2b, B3 | theirs | theirs; browser: closing |

## Your points
- **Answer 9 on a running card desk**: the form takes its fields from `fieldsOf` and signs nothing `beyondUsual` names under `issuing.policy.`. The yearly fee has no field, as at the launch.
- **The sales-agent step** has its form on the business's page, since the bank has the line already. The step's own share (45%, or all) is held at the game's figure. A new business still begins as a referral (C1's choice).

## Changed in shared code
- `config/src/launch-fields.ts`, `ui/launch-fields.json`: a field may be `optional` (two do); `takeoverKey`.
- `TermFields.tsx`, `drawUp`: finds an optional field; takes the terms in force as a fourth argument. `launch-words.ts`, `readable`: one line.
- `FamilyFigures.tsx`: `FiguresPanel` added; `HandoverForm.tsx` new. E1's screen uses both. Nothing existing in them changed.
- None of the files you asked me to keep out of was touched, `StartBusiness.tsx` included.

## Engine (reads only)
- `cards-view.ts`; `familyView` answers for the five lines. No key added to or taken from a read model of the base commit.
- Merchant orders are refused with their own reason (`merchantBar`). 792 random orders, 264 on each of the three kinds of agreement, by this engine and the base's: same answers, codes and hashes, and every refusal has its reason.
- Each page's costs add up to the line's direct costs in the accounts, to within two cents, for all five kinds (test).

## Choices by default (the other course)
- Moving a card costs at least $10 and a merchant $250: first judgments in the family's file; the game takes less.
- "Cost of a customer won" is what was spent over customers who would not have come by themselves, as the engine counts them; "Nobody yet" where it counts none.

## Existing tests changed
None in what they assert. `business-games.ts` gains `issuing`, with a row. `treasury.test.tsx` (mine) reads `readSum` from its new file.

## Checks
- Vitest: family-cards 9, web cards 13, launch-terms-form and business-games 614, start-business, add-ons and treasury 900, refusals, config: all pass.
- Playwright: cards (4 new) and launch 19 of 19; add-ons, treasury-desk, partnerships, active-businesses all pass. Types of web and eslint: clean.
- Looked at: own cards dark at 1440, merchant light at 1280. Not at 200% text: these pages use the parts seen there in E1 and E10.
- Not run: whole suites, `pnpm verify`, save and economy-game, withdraw files, visual, deliberate errors, long random play.
- The browser's invented data has cardholders and no merchants: merchants' figures, a held statement and their handover are shown by unit tests only. `merchantSub` and `merchantCompany` were not opened in the browser.

## Records needed
OWNER_DECISIONS rows for the choices; the design log. Committed screenshots: none beyond A1's.
Left: nothing of the unit.
