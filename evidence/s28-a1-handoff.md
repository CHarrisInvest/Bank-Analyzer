# Unit A handoff — municipal dealer (ID 33), Stage 28

Status: scope done. Not re-pinned, nothing committed. Design: `design.md` (whole stage, defaults 9.28.1–16 proposed).

## Built
- Config `packages/config/src/capital-markets.ts`, `data/businesses/capital-markets.json` (all ID 33 judgment figures and their reasons, bands and study
  points included, written before any run and not changed since), `BankConfig.capitalMarkets`, two authority profiles, `terms.underwriter`, five leaves
  appended last: 1350, 4227, 4228 (for unit B), 7188, 7189.
- `businesses/capital-markets-book.ts`: pure arithmetic (`permits`, `choose`, `demand`, `close`, `netCapital`, `activity`, `solicit`, `worth`).
- `businesses/capital-markets.ts`: desk, submit, lock, clear, cost, settle, journal, validation, net capital view, group inventory.
- Wired: lifecycle, powers (registration, FINRA), settle, books, both validations, discharge, catalog (`registerUnderwriters`), profit, health, selectors, month
  steps (credit-stream entities 18, 19), capital (items, CBLR test), tax (exempt coupons, TEFRA carry, subsidiary return), rate positions, EVE, HC-R items by class,
  loop (`previewUnderwriting`, mode change), patch key `underwriting`, save 111, rule 54, `pnpm sim:run --capital-markets-example`.

## Interfaces for B
- Add `'placement'|'advice'` to `Kind`, the line to `underwriterLines` (`municipalLines` stays 33 only) and its branch to `permits` (now false for every other line).
  Never add to `eligible`: its schema refuses conduit, corporate and equity on purpose.
- `Mandate`, `choose`, `close` and `invalidOffers` assume an underwriting: fees with no purchase need their branch in all four. `invalidOffers` also checks `flow.issues`.
- `classOf` throws for corporate and equity: extend it (and `riskWeight`, `worth`, `marketYield`) with their prices. `settleBooks` posts every coupon to 4227 and
  `exemptCoupons`/`exemptPar` treat every position as exempt: split taxable ones to 4228. `invalidUnderwriting` ties 1350, 7188, 7189 and 4227 only: add 4228.
- `netCapital` deducts inventory and commitments and is tested at the cent. `authoritySchema` refuses an `fhc_sub` whose power is not `agency`.
- Subsidiary handling keys on `terms.underwriter` with a non-bank entity; `STATUTORY` in profit.ts lists the lines with statutory capital.
- Issuer numbers are (month × 1000 + place), unique across desks within a month. Labels in `selectors.ts` and the change list say "Municipal issuer".

## Interfaces for C
- Each `Close` keeps rates, order-book draws, `busy`, `offers`, refusals with reasons, `queue`, `stock` (twelve months' volume, which a sale offer needs above zero).
- `study` and `bands` are frozen and not used yet. No issuer default is modeled: a position ends by sale, clearance, the age limit or maturity, never by a write-down to zero (C2).
- A runoff clears the book in its first month, pays severance the next and completes the month after. A subsidiary's leftover cash cannot be distributed (the dealer rule of 9.17.4): residual claims are for C.
- `climate` has no equity price yet; growth, the year's change in the ten-year yield and credit stress are in.

## Decisions and assumptions
Defaults 9.28.1–16 in `design.md`. The ones to look at: FINRA and net capital for the nonbank subsidiary (12 §3 row 33 names only the municipal registration; read as what
that registration is for a nonbank, but the owner may see it as a changed gate, CLAUDE §2.9); general obligations for an adequately capitalized bank; law stated from general knowledge.

## Hand calculations (in tests, not with the engine's functions)
- $3,000,000 GO, 60 bp: coupon .74×4.47%+10 bp = 3.4078%; after +50 bp, 3.7778%; price by summing 120 discounted payments; fee $18,000, execution $9,000, payout $3,600; every
  account and the 1350 balance to the cent; the next month's coupon, a third sold, the mark at 119 months on the interpolated curve.
- Partner 40%: $1,200,000, fee $9,600 less a fifth. Shortfall: $150,000 cleared at 99 = $148,500. Net capital $530,000 − 7% of $4,000,000 − $250,000 = 0; one cent less refuses.
- EVE at +200 bp, TEFRA carry, 20%/50% weights, CBLR at 5.0% and one cent over.

## Tests and exits
- New: config 5, `capital-markets` 17, `-authority` 9, `-books` 7. All pass. eslint on every changed file 0; typecheck config, sim, data-schema 0.
- Every sim test file, all config, ui, tools and data-schema tests ran once on this code (logs `a-n1..3.log`, `a-r0..2.log`). FOUR inherited cases fail and I changed none of them:
  1. `save.test.ts` golden hashes and 2. `economy-game.test.ts` golden hashes: expected, for the re-pin. They need `beforeUnderwriting` inside every chain, not only a new snapshot.
  3. `syndication-reconciliation.test.ts:377` asserts `SAVE_VERSION` is 110 (and refuses 109 on the next lines).
  4. `syndications.test.ts:62` asserts that the chart ENDS with 2377, 7187. It cannot hold with accounts appended last.
  3 and 4 are outside the one expected edit (E4): the coordinator must decide.
- `treasury-policies.test.ts:136` edited to 111, as allowed.
- E2: `hash-bridge.mts` plays both pinned invented games. Without the five empty leaves (`beforeUnderwriting`) all four pins return: 0276bf8ed27ce625, 577a22e89655d60d,
  fc170f0174f421b5, cd4a03b81043b99f. New hashes: c62f3c57eb6ef05e, a6519f3edd973694, babd537e526ea01c, 53a984cba11f6664. The two pins of the supplied data were NOT checked (no supplied-data game allowed).
- E3: 38 examples exit 0. 33 are byte for byte; abl, brokerage, correspondent, ndfi and warehouse gain only rows of the new accounts and lines, all zero (`cli-diff.py`).

## Fixes made on the way
- Haircut rounding: 7% of $4,000,000 came to one cent too much by floating point; now exact at whole cents.
- The first draft weighted group inventory by a division (0.19999…); now listed by class.

## Shortcuts and limits
- "Authority lost after signing" and "cash lost after signing" are tested by calling the desk's own month steps, not by an event of the runner: nothing in the runner produced them.
- The subsidiary's funded pro forma is its cash and net capital; the group's capital is tested before signing, not again after.
- Clearing shortfalls assumes the bonds find a buyer at the stated concession in any market.
- A suspended desk still hears from clients but cannot sign. After a failed closing a restart is refused for one month.
- In the 24-month invented example the department loses money before any tuning, as its costs of about $1.4M a year imply at that size. Kept; C's study explains it.
- About 10 ms a month for a whole invented game with the desk running. No timing against the base was taken.

## Not done (integration or later units)
Re-pin; README, STATUS, log and OWNER_DECISIONS entries; study, cycle, overload, sale and conversion valuation (C); ID 32 (B).
Conversion to a partner, the partner desk's relaunch and both runoffs were only probed (`probe5.mts`: reload hashes equal), and have no permanent test except the bank's runoff.
