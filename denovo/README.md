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

Stages built so far: geography (`../data/processed/geo/`). Each stage writes a validation report
to `../data/processed/reports/`; open `geography.html` in a browser to see the map and counts.
