### Break-even studies (draft for `denovo/README.md`, section "Capital markets", unit C)

`pnpm sim:run --capital-markets-example` (about 20 seconds) prints each of the three desks: a signed deal by hand figures, two years of months, the last twelve months in the management accounts, what the business might fetch, three ordinary years beside a recession the game draws itself, a loss, the exit, and for the department and the investment bank the study.

The study's points and its two bands for each line were frozen in `capital-markets.json` and `investment-bank.json` before any result. `src/businesses/capital-markets-economics.ts` follows a mandate through the desk's own month in a market that stands still. `bin/capital-markets-study.ts` works every case again from figures typed by hand and stops on a difference of a dollar or of any count. All 2,916 cases agree (486 for each line, on the desk's own costs and with $15,000 and $40,000 a month of shared costs). A desk opened in the month runner earns the same flows to the cent on a municipal issue, and to two cents on bonds, shares and a placement worked separately.

| Desk's own costs | Municipal issues | Investment banking |
|---|---|---|
| Fixed cost a year, one banker | $1,410,000 | $2,400,000 |
| Base case | $10M at 70 bp, 15% unsold: leaves $36,954 an issue | nine mandates of the flow's mix: $284,793 each |
| Break-even, base | 39 issues, and one team closes 36: none, short by $80,000 a year | nine mandates, $4.50M of fees |
| Paid back, base | never | never in ten years: $163,000 a year against a ramp of over $2M |
| Cases that break even within one team's reach | 246 of 486 (volume within $200M–600M in 132, above in 114) | 486 of 486 (fees within $3M–8M in 288, above in 198) |
| Cases paid back within ten years | 77 (24–84 months in 16, sooner in 60, later in 1) | 108 (within in 54, sooner in 54) |
| Adverse cases paid back | 0 of 243 | 0 of 243 |

Every miss has one of these reasons:
- **Issue size.** Closing an issue costs $7,500 whatever its size: $3M issues never pay ($4,550 left at 70 bp), $30M issues are paid back in 6 to 107 months where they pay at all, most of them inside two years.
- **Second and third bankers.** They cost $1.1M each and hear of one more client a month (six tenths more at the investment bank): the break-even passes the band's top while the volume does not follow. Hiring as work grows undoes the first profit: at $10M and 90 bp the year turns at 27, 37 and 48 issues.
- **Payback sooner than 24 months** is a steady desk's: where it covers its fixed cost by a wide margin the setup and the ramp are small beside the year. Where the margin is thin it is never paid back. Little lies between.
- **Adverse.** A fifth of the municipal clients come, and about a sixth of the investment bank's mandates, at a quarter more a deal.

The advised sizes lock nothing: the same desk breaks even at the same volume at $1B or $3B as at $15B or $30B. What a smaller bank lacks is room: at $1B the house limit, half its capital, holds a desk of $30M issues to about 24 a year, so 13 of its 81 ordinary cases are paid back against 32 at $5B. Just under $1B a $30M issue passes a quarter of its capital and cannot be signed.
One kind alone at the investment bank: 35 bond issues, 5 share issues, 12 placements or 6 sales a year cover one team; its clients ask for about 3, 1.2, 2.4 and 2.4, and one team can see to seven sales a year.
