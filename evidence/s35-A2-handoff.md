# Unit A2: guidance, words, refusals, projection, kept studies, saves with businesses (paths under denovo/)
All seven parts are built. No result of a game moves: no month, saved field, pin, saved sentence or digested file changed.

## Built, and how later units use it
1. **Guidance from config** (`packages/config/src/guidance.ts`). In `ui/guidance.json` write `{months:authority.newMonths}`: a way (percent, dollars, cents, months, count, multiple) and a path in `bankConfig`. An unknown path stops the parse. `guidanceFrom(config)` for the "changed figure" test. New optional `peers` ("Other banks" in the panel). 16 shared topics: `businessLaunch, Route, Price, Growth, Posture, Renew, Restart, Cancel, Close, Convert, Offer, Capital, Commit, Advance, Distribute, Allocation`. What depends on the game (E11's first payment) goes in the family's panel, not in the topic. The strings of selectors.ts and community-view.ts are not moved (E10 to E12).
2. **Words** (`apps/web/src/business-words.ts`): `eventText`, `businessChange`, `refusalReason`, `plain`, `monthOfGame`; used by `alertText`, `changeLine`, `refusalText`, Home, the alerts and the change list. Fixed sentences: `events` in `ui/businesses.json`. Sentences with figures: a row of `RULES`. Tests read the engine's code (`test/business-words.test.ts`): a new sentence or control with no example in `test/business-sentences.ts` fails.
3. **Refusals** (`packages/sim/src/businesses/refusals.ts`): `refused(control, reason)`, `firstOf([[check, reason], ...])`. Pattern for E: replace the bare reject at each check by its reason, checks in the same order; a plain sentence, or a code with its words in `refusals`/`bars` of `ui/businesses.json`. Done: business, service, entityOrders (`whyNot` in settle.ts), titleCompany's "undoes". Not done: the 16 family orders.
4. **Projection**: `previewImpact(patch, years?: 1 | 5)` answers `{ issues, impact, businesses }`. `useDecision(patch, reset, { fiveYears: true })` offers five years. DecisionPage shows a refused draft's reason, the lines' own results (`BusinessEffect`), what is conditional, and what is left out (`projection`, no other banks).
5. **Item 46**: `businesses/kept.ts` keeps a study by the facts it reads, outside the game: the insurer's outlook, and the sponsor programs' break-even (the slowest). The host keeps the view until the revision changes. `engine.businesses`, median ms, base / now, alternated twice: no business 88 / 37, one insurer 87 / 37, nine lines 104 / 52. The insurer's study was only a few ms of it: the 60 lines' break-evens are the rest.
6. **Saves**: `openBusinesses(page, name)`, `businessGame(name)`, `goToBusiness(page, game, line)` in `e2e/business-saves.ts`; games in `test/business-games.ts`: `atWork`, `group`, `suspended`, `restarting`, `windingDown`. About 1.2 s each, once a worker. `companyBench` takes assets.
7. **Dated orders**: `useSigned()` / `signedIn(month, orders)` in `state/signed.ts`.

## For B1 and B2
- **A launch alone shows no result in any projection, at five years either**: nobody has signed the money that opens it, so the forecast holds it approved and closed; with a license the board's approval (8 months) can also run out first. The panel says so. To show a launch's result B2 must project with the later capital and first payment, or use the line's own study.
- No screen offers five years yet: the switch was looked at on Staffing with a temporary edit, since put back. Its browser proof (A2.3) is B2's or B3's.

## Default choices (the other course)
- Reasons are written in the engine, codes translated on the screen (codes everywhere).
- Of several bars the refusal names the first; the page lists all (one issue for each).
- A refused draft can still be signed, and is refused by the game (disable the button): the projection's copy has no other banks and could be wrong.
- A business's change is a sentence under its name in the change list, From and To empty (the To column, which ran out of the window).
- Lines moved by under $500 are not named; five are listed (`effect` in `ui/businesses.json`).

## Sentences that cannot be told in full
- Orders for files (`abl.files`, `ndfi.files`): the number of files only. Offers left by a desk: how many and why, not which. Clients and funds keep their number ("municipal issuer 12003"), which is their name.
- Agency's changes do not say which agency signed them. Alerts carry no business's number: unprefixed ones are named by kind.

## Existing test changed
- `apps/web/test/host.test.ts`, ten calls of `previewImpact`: the answer is now an object, so they read `.impact`; the two that held null for a refused patch hold its issues instead.

## Checks run
- Typecheck of config, sim, web; eslint on the changed files: clean.
- Vitest: all of `apps/web/test` and `packages/config/test` 625 of 625; 43 sim files (save and economy-game pins, business, exits, insurer, capital-markets, guards) 756 of 756; 59 more sim files (every test that signs service or company-money orders) 1,165 of 1,165.
- 1,950 random orders by this engine and the base's on the same 12 saves: accepted alike, same control and code; every refusal has a reason (`a2/same-refusals.mts` in the scratchpad).
- Playwright: businesses, forecast, game, interface, operations 36 of 36; corporate, recovery, risk, treasury 24 of 24. Looked at: Home, changes, refused draft, projection at 12 months and five years, both themes, 1440 wide.
- Not run: `pnpm verify`, save-list, opening and visual browser files; 200% text and 1280 wide of the new panels.

## Records needed
- OWNER_DECISIONS rows for the choices; STATUS item 46 closed with the figures above; the design log. Committed screenshots that differ: none beyond A1's (these panels show only with a business or a refusal).
## Left
- Nothing of the unit but what is named above. Screenshots: `/tmp/claude-0/s/549235183359/scratchpad/s35/A2-look/`.
