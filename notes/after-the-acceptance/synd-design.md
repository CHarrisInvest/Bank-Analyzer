# Item 155, way A: design

Written before the code, 29 December 2026. Base 7782041e.

## The rule, in one place each

1. **Worth (`loan-bids.ts`, `loanQuote`).** A piece taken as the loan is made is worth 1 + (note rate − what the bank asks) × life − caution for losses over the ordinary.
   The discount for resale and the agent's 0.25% are left out. The bank's posture and the caution stay. Every other caller (parts and whole loans bought later, sell-downs of a led credit, the player's titles) is untouched: the new reading is an argument that only `subscribeLoan` gives.
2. **Clearing (`loan-subscriptions.ts`).** A bank takes a piece where its worth is at least 1 less the arrangement fee's rate. The dearest bid still goes first.
   Face stands: each bank must have the cash, room and limit for its whole piece at face, and the whole placement must be covered or nothing binds.
   What a bank is short of face, to the nearest cent, is paid to it out of the fee.
   Never more than the fee on its own piece (whole cents, rounded down), nor in all more than the fee of the loan.
3. **The bank's own check (`lending.ts`, `approve`).** The kept piece passes where half of it has closed, after what the month already lent of that product. The same half as `formLoans` asks of any loan, on the lenders of both readings (prior and current).
   Money, limits and the growth gate stay as they were, each on the whole piece.

## Who pays the 0.25%, and how it shows

- The **borrower** pays it, on the part placed and on nothing else: the note's rate to the bank and to the others, and 0.25% a year more on what the others hold.
- On a loan with four fifths placed it costs the borrower 0.20 points over the whole loan. The bank's own piece and its cohort keep the note's rate, so interest, prepayment, late interest and the interest-rate figures of the bank do not move.
- **Demand does not move.** A request is known to be too large only when the loan is made, after the borrower has come at the bank's price. (Default. The other course: turn some of these borrowers away for the dearer rate; it needs a sensitivity of its own and so a new figure.)
- In the books: collected from the borrower = principal + note interest on their parts + 0.25%. Remitted = principal + note interest. Kept in 7160 = 0.25%. Custody 2377 ends at nothing. A borrower who catches up pays the missed interest and the missed 0.25%.
- **Parts sold later** out of the piece kept keep the old rule: their price counted the 0.25% out of the rate, so it comes out of their interest. Each group of holders is reckoned by its own contract.
- The **invented panel** (a game with no other banks) takes at face as before and its borrower pays the 0.25% on top too. One contract, one rule. (Default. The other course: leave the panel's figures; the page would then say of one game what is untrue of the other.)

## How the fee makes up what is short of face

| | Agent | Bank that takes a piece |
|---|---|---|
| At closing | Fee on what is placed, 7187 credit, as before. What is passed on, 7187 debit, cash credit (`syndications.passed`). Only what is left is income | Pays face and gets the part of the fee back: its price is what it paid net, under face |
| After | Nothing | The difference is a discount on its loan and comes back as interest as the principal is repaid; what is left goes with a loss or a disposal, as with any loan bought under face |
| Partner | Shares what is left of the fee, not what was passed on | |

- Not a day-one gain for the taker: it is what 9.27.1 already keeps for each buyer ("its own price paid"), so no new field on a title.
- **Tax**: the agent is taxed on the fee it keeps, through 7187. The other banks' tax follows their income as it does now.
- **Allowance**: on the principal, on both sides, as now. **Capital**: the taker carries face less discount; its limits, room and exposure count face. The agent's income is lower by what it passed on.
- The agent's net fee is taken at once, as 9.26.4 has it. (Default. The other course: put off a share of the fee over the loan's life for the piece the agent keeps, since the others now earn a little more than it does; at most 0.5% of the piece kept. 9.26.4's reason, "the same terms as the participants", no longer holds to the cent and is rewritten.)
- Each piece's top-up is held to the fee on that piece. (Default. The other course: pool the fee, so that one dear bank may take what a cheap one leaves.)

## What the player sees

The desk's page: a line "Paid to the other banks" under the fee when there is any; its result less it. The log says the fee kept and what was passed on. "How it works", the fee's guidance and the launch say who pays what and that others may still refuse.

## Later events

| Event | What happens |
|---|---|
| Payoff | Rest of the discount becomes the holder's interest. The bank gives nothing back and gets no fee back |
| Default | Losses by principal, as now. The discount lowers the holder's loss. No interest and no 0.25% while late |
| Catching up | All missed interest and the 0.25% of those months |
| Forecast | Leads nothing. Services what there is by the same rule |
| Sale of a kept piece | As now: worth with the resale discount and the 0.25%, no second fee, the agent's tenth kept |
| A holder fails | Its successor takes the part with its discount |
| Load | Price and discount are in the title; the month is worked out again and compared, with the new rule |

## Versions

- `RULE_VERSION` 61 → 62: what a led loan pays its holders and when it is led changed outside the config (appendix A §3).
- `SAVE_VERSION` 119 → 120: a close keeps what was passed on, there only when it is above nothing; a primary share may stand under face. An older save is refused as made by an earlier build. No migration.
- No figure of config moves.
