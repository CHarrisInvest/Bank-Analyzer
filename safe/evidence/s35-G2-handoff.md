# Unit G2: Home, alerts, change list, digest, Delegation (paths under denovo/)
Screens, words and tests alone: nothing in packages/sim changed, no saved sentence reworded.

## Built
- **Home, Waits for you**: what of each business goes on only when the player signs, with a link to its page, and the five nearest dates ahead. Says so where nothing waits.
- **Home, Your businesses**: where each stands, what its line earned last month and over 12 months (the figures of Active businesses), its next date.
- **Alerts** say what they ask, in a word and not by color alone, the gravest first: Serious, Needs an answer, Notice, News. News of a business needs an answer while something of it waits for one, and then leads to its page.
- **The digest** (`Briefing.tsx`): the board's minutes, dividends, ratings, orders of shares and debt, all in sentences (item 129); no number, code or raw cents.
- **Change list**: a business's line stands under "Businesses" and not under Corporate.
- **Delegation, Each business under staffing**: own mode, link to its page, set-all, draft only. The four lines that follow another area say which one decides and how it stands, with a link (item 128). Where staffing is to change hands the rows say that they follow it.

Words: `config/data/ui/home.json`, `src/home-ui.ts`. Pure logic: `apps/web/src/home-words.ts`.

## Found and mended
- The servicing sentence with an impairment that comes back (below zero) reached the player whole, with raw cents. No example had it so; a real game did. Fixed in `business-words.ts`, with an example added to `business-sentences.ts`.

## Held by
- `test/home-words.test.tsx` (34): 13 games, four months each: alerts, digest, change list, waits and dates in plain words; every reason of the board and state of an order in the engine's code has words; each mode drafted is the one the game then has.
- `test/family-news.test.ts` (70): all 35 games. Every business told to close and played on six months, every sentence and change read; and nothing signed for five months, no business Home says waits stops waiting by itself.
- `e2e/home-delegation.spec.ts` (3). Also run and passing: corporate, businesses, game, interface, operations, touched-screens, recovery and forecast browser files; `business-words.test.ts`; types; lint.
- Seven errors put in on purpose (an answer shown as news, waits and dates swapped, the wrong mode, two orders of a kind joined, and so on): all fail.

## Existing tests changed
None weakened; one example added (above).

## By default (the other course)
- Home shows five dates; a business's page has all of its own.
- A business that follows staffing as it changes hands cannot be set by itself in the same step (two orders for one desk in one step).
- "Set all" of the areas and the styles draft areas only; the businesses follow through staffing.
- A company its state winds up is left out of what waits: it asks nothing.

## For the records
- STATUS items 128 and 129: done on screen. A mode of their own for the four lines would be a rule of the game.
- Auto-advance: not changed. The game stops for alerts, of which a stopped business is one; it has no condition for "a business needs an answer" (an approval, a set-up), and one would be a rule for the owner.
- A business of a kind with orders of its own takes one a month: its mode, once applied, cannot be changed again until next month. The row says so.
- Older marks left: "In force now — " on Delegation, not this unit's sentence.
- Committed screenshots that will differ: Home and Delegation with businesses, and any with the digest.
- Left: nothing.

## "G1, look" (a commit of its own)
- A table of Reports shows up to 24 rows whole, then scrolls (other screens keep ten): no month stands behind the total. "More columns across" stands over each table that is wider than its place.
- Where a player finds what G1 left out: orders of shares, Corporate > Capital actions ("Common orders"); dividends, Corporate > Dividends ("Distributions"); contracts of debt and preferred stock, Corporate > Debt & preferred ("Contracts", "Financing decisions").
- **The supervisory record was not in words anywhere**, only in a raw dump on Corporate > Structure: G1's reason was wrong there. It is back, in words, last under Regulatory schedules for the holding company, the group and the whole company: what is held back, an order and its date, money asked for the bank, the limits.
- `reports.test.ts` (28, a record in good standing and one in trouble), `reports.spec.ts` (3).
