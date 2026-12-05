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

Stages built so far: geography (`../data/processed/geo/`), institutions (`../data/processed/institutions/`) and county features (`../data/processed/markets/`). Each stage writes a validation report
to `../data/processed/reports/`; open `geography.html` for the map, `institutions.html` for names, remaps and structure checks, and `county-features.html` for source coverage, estimated values and the figures that rest on config assumptions.
`../data/processed/private/` and `reports/` contain real institution names and are never shipped.

`pnpm data:snapshot-listing` refreshes `../data/raw/market/public_banks_listing.csv` (which holding companies are public, and on which exchange) from the BankSift screener data. It is run by hand, once; the build only reads the snapshot.
