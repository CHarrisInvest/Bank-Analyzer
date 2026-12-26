# Correction round 1, unit E11 (copy side/fix-e11, paths under denovo/)
Words and reads alone: no month, saved field, pin, `SAVE_VERSION`, digested file or refusal changed.

| Finding | Mend | Held by (`apps/web/test/insurer.test.tsx` unless named) |
|---|---|---|
| R3-15 | `estateText`: over zero it had more than it owed, under zero the fund bears the difference, nothing is said as nothing | the three sentences word for word; a $12M storm played to the hand-over |
| R3-16 | Once its state holds it: no plan asked for, no license, no order, every month until the fund has it. One winding down is asked for no plan either. The people are those of the last close, as the frame counts them, with when the underwriters get their notice and when they go | the page of each month searched for adding capital, starting again, plans and filings; its people equal `standing.close.people` |
| R3-17 | `InsurerView.held` and `ClosingView.held`: stopped, about to be, or hiring frozen gives no month and says which. Otherwise the month is the one they start in. The title company's closers had the same fault | six months stopped, a freeze, then started in the month told; closers the same |
| R3-20 | `insurerAhead`, `closingAhead` give "This would be refused" with the reason, in the form | unit for both; `insurer.spec.ts` on the page |
| R1-4 | `{months:insurer.study.horizon}` in `outlook.noMonths`, and in the engine's `outlookWords` | `family-insurer.test.ts`: 96 months in the config, 96 in the words |
| R1-5 C | Each row of the insurer's result and its claims ratios against its ledger, 30 months with two storms under cover and 12 of closing. The title agency's result, mistakes and the insurer's money in and out against its ledger and its entries, 20 months with 8 of closing | two tests of one block |
| Note | An insurer just set up says it waits for a team and for your bound, not that it takes on policies | same file |

**Errors put in, one at a time, 13 of 13 caught**: the estate swapped; a plan asked of a seized company; `held` off, each of the two; the refusal dropped, each of the two; the net claims ratio with cover's sign turned, and on gross premium; what is sent with a plus; reinsurers' part left out of the result; closers' pay with a plus; cents dropped from the money left; money told where none is.

## For the frame's builder (R3-18)
`import { SendHome } from './family/company-orders';`

`{business.standing.finished ? <SendHome business={business} now={props.now} /> : null}`

- For a company of any line. Props: a `Business` (it reads `id`, `entity`, `terms.line`) and the month. It asks the engine for the signed orders alone.
- It draws a panel, "The money left in it": the sum to the cent, whose it is (`payerOf`), the form with its projection, "Signed for ...". It draws nothing for a desk of the bank's own or where nothing may go (a seized insurer), and says so where the group's money is signed for already.
- `leftText(business)` is the sentence alone, null where nothing is left: use it so that "What became of it" no longer says "nothing is left of it" beside the panel.
- The words are in `ui/families/insurer.json`, `company.left`.
- Proved: a settlement company, an adviser and the bank's merchant company closed, all of it sent, nothing left. With the line above put into `BusinessPage.tsx` for one browser run (game `processing`: $525,000, signed by keyboard, played, the panel gone), then taken out: the file is as I got it.

## Not mine, still to do
R3-16, frame part: the stage, "Add capital, then restart it", the pay-in panel and "It is to be restarted, or wound down" of a seized insurer; "Add capital" of a closing one. My panels cannot take those away.

## Checks
- Vitest, final text: 2,710 of 2,710 in 92 files (all of web and config, my two engine files, the insurer's study and first months, standing, catalog, kept studies).
- Playwright: `insurer.spec.ts` 4 of 4. Types clean in all three packages, eslint clean on what I changed.
- Looked at: the refused draft and the insurer's first panel in both themes; the money left in the vault theme.
- Not run: the other browser files, `save` and `economy-game` pins, random orders beside the base (no engine rule was touched). A seized or stopped insurer was read in text, not in a browser.
