/** An engine of the tree given, on the shipped data. Nothing here holds a path of its own. */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
export async function shipped(tree: string, change: (config: any) => any = (c) => c, options: any = {}) {
  const at = (p: string) => resolve(tree, 'packages', p);
  const sim = await import(at('sim/src/index.ts')), { bankConfig } = await import(at('config/src/index.ts')), d = await import(at('data-schema/src/index.ts')), { incomeAssets } = await import(at('sim/bin/income-assets.ts'));
  const root = resolve(tree, 'apps/web/public/data'), bytes = (f: string) => readFileSync(resolve(root, f)), read = (f: string) => JSON.parse(bytes(f).toString('utf8'));
  const v = read('current.json').dataVersion, j = (f: string) => read(`${v}/${f}`), t = (f: string) => d.decodeColumns(bytes(`${v}/${f}`));
  const seeds = d.bankSeedsMetaSchema.parse(j('institutions/seeds.json')), regional = d.regionalMetaSchema.parse(j('markets/regional.json')), dep = d.depositTamMetaSchema.parse(j('markets/deposit-tam.json')), loan = d.loanFeeTamMetaSchema.parse(j('markets/loan-fee-tam.json')), foot = d.loanFootprintMetaSchema.parse(j('institutions/loan-footprint.json'));
  const assets = {
    macro: d.macroInitialStateSchema.parse(j('macro/initial-state.json')),
    industry: { banks: d.banksFileSchema.parse(j('institutions/banks.json')), seeds: { meta: seeds, table: t(`institutions/${seeds.file}`) } },
    regional: { meta: regional, table: t(`markets/${regional.file}`) },
    markets: { geo: d.geoIndexSchema.parse(j('geo/geo-index.json')), states: d.geoStatesSchema.parse(j('geo/states.json')), branches: t('institutions/branches.bin'), depositModels: d.depositModelsFileSchema.parse(j('institutions/deposit-models.json')), creditUnions: d.creditUnionsFileSchema.parse(j('institutions/credit-unions.json')),
      depositTam: { meta: dep, table: t(`markets/${dep.file}`) }, loanTam: { meta: loan, table: t(`markets/${loan.file}`) }, loanFootprint: { meta: foot, table: t(`institutions/${foot.file}`) }, ...incomeAssets(read, bytes, v) },
  };
  const config = change(bankConfig), engine = sim.createEngine(config, { checkInvariants: true, assets, ...options });
  const idle = (seed: string) => {
    const money = sim.money, s = engine.newGame({ seed, bankName: 'Failure Check Bank', homeState: 'CA', countyDeposits: 2_000_000_000, commonStock: money.fromDollars(3_000_000), surplus: money.fromDollars(27_000_000), preOpeningCosts: money.fromDollars(1_500_000), style: 'chair' });
    engine.submitDecisions(s, { loanOffered: Object.fromEntries(engine.catalog.loans.map((p: any) => [p.id, false])) });
    return s;
  };
  return { sim, engine, config, assets, idle };
}
export const switched = (on: boolean) => (c: any) => (c.industryBusinesses ? { ...c, industryBusinesses: { ...c.industryBusinesses, on } } : c);
