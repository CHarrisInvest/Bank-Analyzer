# Source notes (historical inputs)

These are the designer's original notes that this specification was built from:

- `original_design_notes.txt` — feature list, activity/income and expense mappings, cost
  modeling (Part 5), customer satisfaction mechanics, marketing (Part 6 and appendix), balance
  sheet/risk/geography/architecture (Part 7), calibration and agent seeding (Part 8).
- `business_line_sim_notes.txt` — staffing/comp framework, business-line economics, and a
  Python prototype of static and dynamic business-line engines (reference only).

Rules for using them:
1. The numbered spec files govern. Where a note conflicts with the spec (for example, quarterly
   ticks, AOCI treatment, interstate charter friction, Durbin figures), follow the spec and see
   `24_design_decisions_and_realism_notes.md`.
2. The notes are useful for intent, nuance, and default values that the spec cites as
   "from the original notes" (e.g., Part 6 marketing appendix details, staffing templates).
3. The Python prototype is not to be ported directly; the engine is TypeScript and structured
   per `01_architecture.md`.
