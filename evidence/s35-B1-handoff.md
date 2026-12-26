# Unit B1: the catalog (paths under /home/user/Bank-Analyzer/denovo)
B1.1 and B1.2 are built. No result of a game moves: no month, saved field, pin, `SAVE_VERSION` or digested file changed. "Start this business" is shown nowhere.

## Built
- **Screen** (`apps/web/src/screens/businesses/`): `Catalog.tsx` (list, filters by family, owner and "open now", the bank's eight existing books with links), `LineDetail.tsx` (the line chosen, beside the list; over it on a narrow screen or at 200% text), `catalog-words.ts`. The address `?line=` names the line chosen. Enter on a name moves the focus to the detail; "Back to the list" returns it to the row.
- **Reasons**: `stopOf(code)` in `business-words.ts` gives what stops a launch, the way to mend it and a link. In `ui/businesses.json`, `bars` and `refusals` may now carry `mend` and `to`. `reviewName(line, kind)` in `words.ts` names a license by what it allows; the business page uses it too.
- **Config**: `ui/business-catalog.json` (advice on size, why a way is not offered, licenses, what volumes are counted in, books) and `ui/launch-terms.json` (reference terms). Figures a config file holds are named by path, not typed (`figureAt` in `guidance.ts`). `companyKey` and `companyName`: "Card issuer 2" and `cardIssuer2`.

## The one function for the terms (B2 proposes from it)
`proposedTerms(catalog, state, profile, mode)` in `packages/sim/src/businesses/proposed-terms.ts`, exported by `@denovo/sim`: `{ terms, lacks } | null`.
- Null where the line has no such way. `terms` is a complete `BusinessTerms`. `lacks` is a word of `bars` where nobody can sign it yet (credit cover with no loan to tie it to).
- It reads the month (agreements run 60 months; a title license its state's life), the day's prices (processing), the home state and the bank's loans. Draw it up again each month. Companies are always number 1.
- **No screen reaches it yet**: the web app imports only types, so B2 adds an `EngineApi` and host method.
- Proved: all 60 lines and every way pass `businessCommandSchema`; on a strong bank `submitDecisions` takes each launch exactly where the catalog says open; one launch a line, played a month, is filed with the reviews and months shown. Not proved: funding and opening on these terms.

## Read models (new engine methods, also on `EngineApi`)
- `engine.businessCatalog(state)` (`line-catalog.ts`): month, assets, approval, and by line open, bars and ways (setup, share, team, capital, reviews, build, months, renewal). Open means the launch on the proposed terms would be taken now: it is tried on a copy.
- `engine.businessStudies(state, line)` (`line-studies.ts`): by way `usual` and `adverse`, each with `breakEven`, `most`, `here`; `measure`; `common` (a part of the bank's common costs is in it).
- **New keys in `engine.businesses`: none.** Its `profiles`, and the studies called as before, give the same hashes as the base commit (`b1/same.mts` in the scratchpad).
- The studies of swaps, syndications, securitization, underwriting, the insurer and the title company take an optional `share`: a partner's part, as the desk's month divides it. `moduleStudy` reads one treasury service out of the desk's study. `templateQuote` takes a trust department's services.

## Time (this machine, Node, median)
- `engine.businesses`: 37.6 / 37.1 / 52.5 ms (no business, one insurer, nine lines), against A2's 37 / 37 / 52. The catalog adds 7 to 9 ms.
- One line's studies: 1.8 ms. Slowest at first asking: securitization 580 ms, then kept; the detail says "Being worked out" and the list does not wait.
- In the browser, from Home to a full catalog: 201 ms the first time, then 37 to 54 ms.

## What a reader should know
- Many lines "cover their costs at no size they can reach": the proposed team is the smallest the line allows. That is the studies' own answer. B2 may want to say that a larger team can.
- Own costs only, but for mortgage, servicing and guaranteed lending, whose studies hold a part of the common costs. The screen says which.
- A trust service is told with its department, since apart from it there are no clients. Treasury services are told by fees alone, as the study's base is.
- The insurer is not told where the market data gives no rate of changing insurer (the browser's invented data); the screen says so.

## Default choices (the other course)
- Terms are made in the engine from config (a config-only function, which could not name the bank's loans).
- Smallest team proposed (one large enough to pay). A purchase is never "open" (count it as a way in).
- No payback months (the families reckon them on different paths, so they cannot stand beside each other).
- Figures with no study behind them are first judgments, with reasons in the `source` of `launch-terms.json`.

## Existing test changed
- `e2e/businesses.spec.ts`, one line of A1's: "Hire away a team" is looked for in the Broker-dealer's detail, since the list's column of ways moved there.

## Checks run
- Typecheck of config, sim, web; eslint on every changed and new file: clean.
- Vitest: `apps/web/test` and `packages/config/test` 723 of 723; 20 sim files (`line-catalog`, the studies' own tests, business-*, trust*, save with its pin) 499 of 499.
- Playwright: businesses, game, interface 31 of 31. Looked at: both themes at 1440, light at 1280, light at 200% text.
- Not run: `pnpm verify`, the whole suite, `economy-game.test.ts`, the examples, the other browser files, visual.

## Records needed
- OWNER_DECISIONS rows for the choices; the design log. Committed screenshots: none beyond A1's (no visual test of the catalog).
## Left
- Nothing of B1. Screenshots: `/tmp/claude-0/s/549235183359/scratchpad/s35/B1-look/`.
