# Stage 30 correction round 1, unit b
No figure or band changed. No records, README or pin file touched.
| Point | Done | Test |
|---|---|---|
| F1 / B1 | Each desk bears what its own funds brought: `shareCredits` in `bank/tax-credits.ts`, kept in `tax.credits.desks` and beside each close as `desks: [id, cents]`, read by `profit.ts` in `capture` and in the load check. A year's use net of taking back is shared by what of that year each desk's funds brought and kept; what is recognized by what each has waiting; what losses saved by the year's losses. The shares are the return's own figure to the cent | `tax-credits` "whose funds brought what" (three); `community-tax` "two desks of the bank": conversion, valuations of both, then a fund at each |
| B2 | Driver by hand, with and without holdings, with the level set at 2, and at its cap | `community-shares` "lifts satisfaction through the community driver ..." |
| p2's 1 | Write-off added back in a played game; losses to come off the outlook at each review | `community-tax` "gives credits back as tax ...", "takes the losses its funds have still to pass through ..." |
| `cra.ts` guard | Holdings with no Tier 1 capital: the highest level | `community-shares` "stands at the highest level ..." |
| I1 | Rule, written before the run: the twelve closes from the first on the player's bounds to the last before the runoff is signed; the example stops if one is of a desk not at work | The example itself |
| I2 | The view takes off the option charge as the study does: $133.8 million | `community-study` "tells the player the same break-even ..." |
| I3, I4, 7 | Usage line; two comments say seven accounts; reasons for `unit` and the bad papers' income | none needed |
| I5, N3 | Guidance: renewable credits not on offer; approval that may be needed past 5%, as recalled, which the game does not ask for; a level holdings already pay for lifts the service test at no cost | none |
| N5 | The config refuses funds watched as long as credits are carried, so a lapsed credit cannot be taken back; comment at `takeBack` | config `tax-credits` |
**A relaunch beside a desk running off cannot happen:** the same line is refused until the old desk is discharged. Conversion is the one order that leaves a bank with two desks, so the test asked for "relaunch" is the conversion one. Once a desk has closed for good, what is still carried of its credits stays with the bank's tax row, as before.
**In unit a's files:** `community.ts` `creditFlows` (flows by desk), `community-validation.ts` `invalidCredits` (replays the shares), and the guidance and margin of `community-view.ts`.

## Figures for the records
Shared costs a month: **$48,029.84** by revenue, **$52,076.27** by risk weight (were $40,278.00 and $44,686.91).
| $3 billion bank, own desk, middle prices | None | By revenue | By risk weight |
|---|---|---|---|
| Break-even paid in | $18.7M | $59.0M | $62.4M |
| Can hold (its tax) | $54.8M | $54.8M | $54.8M |
| A year at that | +$376,454 | −$44,288 | −$79,734 |
| Payback | month 80 | never | never |
| Bad case: break-even against $27.4M | $24.2M, month 136 | $76.3M, never | $80.7M, never |
| Partner's desk: break-even | $8.2M, month 74 | $50.8M, not within 240 months | $54.4M, not within 240 months |
| Of 108 cases can break even / pay back | 84 / 84 | 32 / 25 | 28 / 25 |
| Ordinary, of 54 | 48 / 48 | 22 / 16 | 18 / 16 |
| Bad, of 54 | 36 / 36 | 10 / 9 | 10 / 9 |
| By bank $1B, $3B, $10B (break even) | 15, 33, 36 | 0, 9, 23 | 0, 8, 20 |
| Paid in: below, within, above the band | 9, 81, 18 | 0, 0, 108 | 0, 0, 108 |
| Months: within, above, none | 66, 18, 24 | 17, 8, 83 | 16, 9, 83 |
| A second team undoes a profit | 0 | 4 | 2 |
New markets yield: 4.90%, 72 of 108 cases under the band, on each basis.
Sentences: "With the costs the accounts share out, no own desk at a $3 billion bank covers itself at middle prices: it would need $59.0 or $62.4 million paid in and has tax for $54.8 million." "After a conversion each desk shows the credits of the funds it holds." "Loans alone would need $133.8 million, as the screen's guidance now says too."
`--community-example` changes: the two shared figures, their study cases, and `desks` in the credits. Pins: no change expected (no pinned game holds a fund).

## Checks (Node 24, from `denovo/`)
| Command | Exit |
|---|---|
| 16 files: community (but `book` and `funds`), tax credits, CRA, business profit, common stock, reporting, the two version tests, config community and tax credits | 0, 262 passed |
| Typecheck config, data-schema, sim; `eslint` on config, data-schema, bank, businesses, game, bin and this stage's tests | 0 |
| `sim:run --community-example` twice | 0, same bytes |
| Deliberate errors: 12, on the last version of the tests | 12 caught. Among them the credits put on the last desk again, which the two-desk test catches by itself |
`probes/errors.json` now 83: ten new, two of the old ones follow lines that moved. Not run: full suite, pins, other examples.
