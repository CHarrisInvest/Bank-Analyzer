# De Novo (game workspace)

The De Novo banking simulation. Design spec: `../docs/spec/` (start with `README.md`); build
rules: `../CLAUDE.md`. This folder is a self-contained pnpm workspace and shares nothing with the
BankSift site at the repo root.

```
pnpm install
pnpm check        # lint, typecheck, unit tests
pnpm data:check   # compare ../data/raw against the required-file inventory
pnpm data:build   # raw-file gate, then every implemented stage; writes ../data/processed/
```

Raw data lives in `../data/raw/` and is never committed.

Stages built so far: geography (`../data/processed/geo/`), institutions (`../data/processed/institutions/`), county features (`../data/processed/markets/`), the deposit market with credit unions (both folders), the loan and fee markets (`../data/processed/markets/loan-fee-tam.*`) the bank seeds (`../data/processed/institutions/seeds.*`, `loan-footprint.*`, `hc-seeds.*`) and the macro history and initial state (`../data/processed/macro/`). Each stage writes a validation report
to `../data/processed/reports/`; open `geography.html` for the map, `institutions.html` for names, remaps and structure checks, `county-features.html` for source coverage, estimated values and the figures that rest on config assumptions, and `deposits.html` for how each bank's deposits were moved, the banks not treated as branch banks, and the credit union joins, and `loan-fee-tam.html` for the size of every loan market and fee pool, how each is spread over counties, and the config figures they rest on, and `bank-seeds.html` for tie-out, loan books, where the loans are, the revealed parameters and the holding companies, and `macro.html` for where every national series stands at the start, the stage of the business cycle, and the series estimated past the end of their source.
`../data/processed/private/` and `reports/` contain real institution names and are never shipped.

`pnpm data:snapshot-listing` refreshes `../data/raw/market/public_banks_listing.csv` (which holding companies are public, and on which exchange) from the BankSift screener data. It is run by hand, once; the build only reads the snapshot.
