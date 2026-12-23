# Correction round 1 (of 2 for the whole stage) — unit A

Fix, with tests that fail without the fix:
- F1. Re-checking a saved underwriting order must not trip over the same case's own later pending instruction. One test for each pair
  the report names (takes, policy, renew × runoff, conversion; policy and renew × restart of a suspended desk; and sell where the
  engine accepts it), both entities: save, load, forecast packet, identical continuation. The validator must still refuse an order that
  was not acceptable when given, and any altered order. Check each other order that can be pending for the desk in the same month (funding, distribution, advance).
- F2. Tax-equivalent income and earning assets (game/reporting.ts) include the dealer's exempt coupons (4227) and inventory (1350; taxable
  coupons 4228 count as ordinary interest). Hand example to the cent. With no desk every existing report figure stays identical.
  Add one dated line to docs/spec/20 §2.1 naming the accounts: it extends the list to the new accounts and changes no rule.
- N1. Tests that kill all 11 surviving mutations listed in rA-report.md (list each mutation and the test that now kills it).
- N2. Bound every saved offer by the config's flow (sizes with their variation, spread with noise and widening, term, security, months) and tie
  the other loosely checked fields the report names (evidence.cash, busy, physical, queue, hire, policy, prices of old closes) as far as
  the saved evidence allows; list what cannot be tied and why.
- N4. freeCash treats the liquidity floor as the other desks do (settle.ts, securitization.ts), or keep it with a reason if a rule asks for it.
- N5. The line tells the player that a lift-out brings no clients, as syndications does.
- N6. Reasons in the config text for the denomination, maturities and study points. No figure changes value.
Log only (put the sentence in the handoff for the decision table): N3. Leave to C: N8, cash left after runoff. Integration: N9.
- N7. Reproduce or disprove only, on `customerSwaps` in an invented fixture. Do NOT change swaps.ts, an inherited line; report the exact sequence.
Do not touch anything else, and do not re-pin.
