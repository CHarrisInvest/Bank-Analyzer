/** debts.mts TREE OUT [GAME...]: groups with companies in debt on the supplied data, saved to be opened in the browser; the time the engine takes to follow the owner (Corporate > Structure) and to judge the bills that wait (Home). */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
const [tree = '', out = '', ...want] = process.argv.slice(2);
const at = (path: string) => import(resolve(tree, path));
const [d, { incomeAssets }, games, { ownerGame }] = await Promise.all([at('packages/data-schema/src/index.ts'), at('packages/sim/bin/income-assets.ts'), at('apps/web/test/business-games.ts'), at('apps/web/test/owner-game.ts')]);
const root = resolve(tree, 'apps/web/public/data'), bytes = (file: string) => readFileSync(resolve(root, file)), read = (file: string) => JSON.parse(bytes(file).toString('utf8'));
const version = d.currentDataSchema.parse(read('current.json')).dataVersion as string, json = (file: string) => read(`${version}/${file}`), table = (file: string) => d.decodeColumns(bytes(`${version}/${file}`));
const meta = d.regionalMetaSchema.parse(json('markets/regional.json')), seeds = d.bankSeedsMetaSchema.parse(json('institutions/seeds.json')), tam = d.depositTamMetaSchema.parse(json('markets/deposit-tam.json')), loans = d.loanFeeTamMetaSchema.parse(json('markets/loan-fee-tam.json')), foot = d.loanFootprintMetaSchema.parse(json('institutions/loan-footprint.json'));
const assets = { dataVersion: version, markets: { geo: d.geoIndexSchema.parse(json('geo/geo-index.json')), states: d.geoStatesSchema.parse(json('geo/states.json')), branches: table('institutions/branches.bin'), depositModels: d.depositModelsFileSchema.parse(json('institutions/deposit-models.json')), creditUnions: d.creditUnionsFileSchema.parse(json('institutions/credit-unions.json')), depositTam: { meta: tam, table: table(`markets/${tam.file}`) }, loanTam: { meta: loans, table: table(`markets/${loans.file}`) }, loanFootprint: { meta: foot, table: table(`institutions/${foot.file}`) }, ...incomeAssets(read, bytes, version) }, industry: { banks: d.banksFileSchema.parse(json('institutions/banks.json')), seeds: { meta: seeds, table: table(`institutions/${seeds.file}`) } }, macro: d.macroInitialStateSchema.parse(json('macro/initial-state.json')), regional: { meta, table: table(`markets/${meta.file}`) } };
const { companyBench, lineOf, need } = await at('packages/sim/bin/company-lines.ts'), { bankConfig } = await at('packages/config/src/index.ts'), { exposure } = await at('packages/sim/src/businesses/powers.ts');
/** Companies of one group each formed on the least there is: three of them have bills that wait two months on. */
function several(a: typeof assets) {
  const b = companyBench(bankConfig, true, a), s = b.opening(), ids: number[] = b.authorize(s, ...['muniDealerCompany', 'processing', 'ria', 'leasingCompany', 'merchantCompany'].map(lineOf));
  for (const id of ids) { b.form(s, id, exposure(b.caseOf(s, id).terms.route)); b.open(s, id); }
  b.play(s, 2);
  const waits = b.engine.businesses(s).cases.filter((one: any) => one.entity?.asked?.what === 'pay').length;
  if (waits < 2) throw new Error(`only ${String(waits)} wait`);
  return { engine: b.engine, game: s };
}
const all: Record<string, (a: typeof assets) => any> = { ownerOwes: games.BUSINESS_GAMES.ownerOwes, owner: ownerGame, owing: games.BUSINESS_GAMES.owing, several };
mkdirSync(out, { recursive: true });
let bad = 0;
for (const name of want.length ? want : Object.keys(all)) {
  try {
    const t0 = performance.now(), { engine, game } = need(all[name])(assets), made = performance.now() - t0;
    const wait = engine.businesses(game).cases.filter((one: any) => one.entity?.asked?.what === 'pay').map((one: any) => one.id), group: number[] = [], owing: number[] = [];
    for (let i = 0; i < 7; i++) { let t = performance.now(); engine.groupMoney(game); group.push(performance.now() - t); t = performance.now(); if (wait.length) engine.owing(game, wait); owing.push(performance.now() - t); }
    const mid = (xs: number[]) => `${xs.map(Math.round).join(' ')} (median ${String(Math.round([...xs].sort((a, b) => a - b)[3] ?? 0))})`, file = engine.save(game, '2026-12-28T00:00:00.000Z');
    writeFileSync(resolve(out, `${name}.denovo`), file);
    console.log(`PLAY ${name}: month ${String(game.meta.monthIndex)}, made in ${String(Math.round(made / 1000))} s, bills wait at ${String(wait.length)}; Structure ms ${mid(group)}; Home ms ${mid(owing)}; save ${String(file.length)} bytes`);
  } catch (error) { bad++; console.log(`BAD ${name}: ${String(error instanceof Error ? error.stack : error).slice(0, 500)}`); }
}
process.exit(bad ? 1 : 0);
