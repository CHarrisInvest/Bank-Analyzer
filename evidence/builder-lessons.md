# Lessons for every builder (from the reviews so far)

Before you hand over, do these yourself; a reviewer will.
1. Orders in pairs. For every order your line accepts, give it and then each other order the same case or entity can take in the same month
   (runoff, conversion, restart, renewal, funding, advance, distribution), and save, load, make the forecast packet and continue identically.
2. Random play. A few hundred bank-months on invented banks with random orders, every invariant on, a save and reload each month,
   without steering around any sequence that fails.
3. Mutations. Break about twenty key lines one at a time in a scratch copy (limits, dates, rounding, signs, guards at settlement, the last
   unit of a balance) and show that a test fails for each.
4. New accounts reach every reader: statements, tax-equivalent income and margin (game/reporting.ts, 20 §2.1), earning assets, RWA, CBLR,
   liquidity, rate positions, EVE, HC reports, profit attribution, entity validation.
5. Saved fields. Whatever a saved record holds is checked against what the rest of the save can prove. Alter each field and load.
6. New accounts go before 2377 in coa.json: an inherited test holds 2377 and 7187 as the chart's last.
7. A hard gate the spec's table does not name is the owner's to add (CLAUDE §2.9). Follow the table's words.
8. Every judgment figure has its reason in the config's source text, study points and small conventions included.
9. Do not change inherited lines beyond what your unit needs. Report faults found there.
