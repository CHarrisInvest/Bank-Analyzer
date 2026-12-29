# Unit E3: sponsor programs and correspondent banking (paths under denovo/)
Built. No month, saved field, `SAVE_VERSION`, pin, saved sentence or digested file changed.

## Built
- **Sponsor bank, prepaid and payroll cards, health savings custody**: who asks and until when; each program with its state, accounts, deposits, part of the whole, what is not insured, fee, end; the two compliance programs that watch outside companies beside the least they must reach; figures (concentration, brokered, oversight, spending online), trend, break-even, how it works.
- **Correspondent banking**: each client bank with what it keeps here, what is placed there, what it has borrowed and may, until when; the most at risk with one and with all beside what capital allows; rates; figures.
- Launch: the plain form carries every term of these lines, so `FAMILY_TERMS` has no entry.
- Words in `packages/config/data/ui/families/sponsor.json`. The answers to a program use the guidance of C2.

| Order | Control | Refused when | Held by |
|---|---|---|---|
| program bid, decline | C2's form, on the page too | nobody asks, an order is signed, closing | sim, web; browser: bid |
| program renew | C2's form | not the month it ends | sim, web |
| program verify | Check a program's records: balance and accounts of the last close, filled in | its records agree | sim |
| program terminate | End a program | ending already | sim, browser |
| program transfer | Hand a program to another bank | not winding down, held | sim, browser |
| digital | What is spent to find customers online, $0 to $1 million | closing | web, browser |
| interbank recall | Call back what is placed | nothing placed, or called already | sim, browser |
| interbank discharge | Release draws of banks that failed: bank, month and sum filled in | none failed with a draw waiting | sim |
| interbank successor | Hand its client banks over | not winding down, none left | sim, browser |

## The owner's answer 3
- Not offered: `discrepancy`, `failure` and `withdrawal` of a program, and every notice of a client bank but `discharge`. They state what the last close does not show.
- **What follows, for the owner**: what a failed client bank owed can come back only by a `receipt` notice, so on these screens nothing ever comes back. The page says so ("this game shows no payment from what is left of it"). Recommendation: leave it; a payment drawn by the game itself would be a change of the engine, after Stage 35.

## Changed in shared code
- `Partnerships.tsx`: `export` before `ProgramForm`. `ui/businesses.json`: the words of a signed `program` order, "give an order for one of its programs" (was "answer an outside program", untrue of ending one).
- `family/rows.ts` (new): the rows of a desk's figures, cut out of my `cards-words.ts`.
- None of the files you asked me to keep out of was touched.

## Engine (reads only)
- `sponsor-view.ts`, `correspondent-view.ts`; `familyView` answers for the four lines. No key changed in a read model of the base commit.
- Reasons: `programBar`, `conflictBar` (`baas.ts`), `noticeBar` (`correspondent.ts`), `programWhy`, `banksWhy` (`service.ts`). 468 random orders over nine months of play, 234 to a sponsor desk and 234 to client banks, by this engine and the base's: same answers, codes and hashes, and a reason for each refusal.
- Each page's costs add up to the line's direct costs in the accounts, to within two cents, for all four lines (test).

## Choices by default (the other course)
- What owners hold here besides is stated as nothing known, as C2's bid does (let the player type it).
- One order a month for a desk's programs, and one for its client banks, since the game takes no more: the page says so.
- Handing over costs nothing here, since these orders carry no price (add one: a change of the engine).

## Existing tests changed
None in what they assert. `business-games.ts` gains `clientBanks`, with a row.

## Checks
- Vitest: family-sponsor 11, web sponsor 8, baas, correspondent, interbank, programs, business-refusals, partnerships, withdraw, withdraw-kept, withdraw-lines, business-games, add-ons, config: pass.
- Playwright: sponsor (2 new) and partnerships: pass. Types of config, sim, web and eslint: clean.
- Looked at: programs dark at 1440, light at 1280 and at 200% text; client banks light at 1280, dark at 1440.
- Not run: whole suites, `pnpm verify`, save and economy-game, visual, deliberate errors, long random play.
- Not opened in the browser: prepaid and payroll cards, health savings, a held program, a failed client bank, a renewal from this page. Unit tests hold them.

## Records needed
OWNER_DECISIONS rows for the choices; the design log. Committed screenshots: none beyond A1's.
Left: nothing of the unit.
