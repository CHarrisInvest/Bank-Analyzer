// Run with node --import tsx /path/to/mbs-repro.mts in denovo/.
import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
const { bankConfig } = await import(resolve('packages/config/src/index.ts'));
const { createEngine, money, checkBank } = await import(resolve('packages/sim/src/index.ts'));
const { incomeAssets } = await import(resolve('packages/sim/bin/income-assets.ts'));
const { banksFileSchema, bankSeedsMetaSchema, creditUnionsFileSchema, decodeColumns, depositModelsFileSchema, depositTamMetaSchema, geoIndexSchema, geoStatesSchema, loanFeeTamMetaSchema, loanFootprintMetaSchema, macroInitialStateSchema, regionalMetaSchema } = await import(resolve('packages/data-schema/src/index.ts'));
function supplied() {
  const root = resolve('apps/web/public/data');
  if (!existsSync(`${root}/current.json`)) throw Error(`No supplied data under ${root}`);
  const { dataVersion } = JSON.parse(readFileSync(`${root}/current.json`, 'utf8')) as { dataVersion: string };
  const bytes = (path: string) => readFileSync(`${root}/${path}`);
  const read = (path: string): unknown => JSON.parse(bytes(path).toString('utf8'));
  const of = (path: string) => read(`${dataVersion}/${path}`), table = (path: string) => decodeColumns(bytes(`${dataVersion}/${path}`));
  const deposits = depositTamMetaSchema.parse(of('markets/deposit-tam.json')), loans = loanFeeTamMetaSchema.parse(of('markets/loan-fee-tam.json')), footprint = loanFootprintMetaSchema.parse(of('institutions/loan-footprint.json'));
  const regional = regionalMetaSchema.parse(of('markets/regional.json')), seeds = bankSeedsMetaSchema.parse(of('institutions/seeds.json'));
  return {
    dataVersion,
    macro: macroInitialStateSchema.parse(of('macro/initial-state.json')),
    regional: { meta: regional, table: table(`markets/${regional.file}`) },
    industry: { banks: banksFileSchema.parse(of('institutions/banks.json')), seeds: { meta: seeds, table: table(`institutions/${seeds.file}`) } },
    markets: {
      geo: geoIndexSchema.parse(of('geo/geo-index.json')), states: geoStatesSchema.parse(of('geo/states.json')), branches: table('institutions/branches.bin'),
      depositModels: depositModelsFileSchema.parse(of('institutions/deposit-models.json')), creditUnions: creditUnionsFileSchema.parse(of('institutions/credit-unions.json')),
      depositTam: { meta: deposits, table: table(`markets/${deposits.file}`) }, loanTam: { meta: loans, table: table(`markets/${loans.file}`) }, loanFootprint: { meta: footprint, table: table(`institutions/${footprint.file}`) },
      ...incomeAssets(read, bytes, dataVersion),
    },
  };
}
const assets=supplied();
const engine=createEngine(bankConfig,{checkInvariants:false,assets});
const homeCounty=assets.markets.geo.counties.findIndex(entry=>entry.fips==='06037');
const setup={bankName:'Ladder Bank',seed:'DE-NOVO',style:'handsOn',homeState:'CA',homeCounty,countyName:assets.markets.geo.counties[homeCounty].name,countyDeposits:assets.markets.depositTam.table.columns.tamDeposits[homeCounty],commonStock:money.fromDollars(3000000),surplus:money.fromDollars(27000000),preOpeningCosts:money.fromDollars(1500000),businessModel:'consumer',charter:'stateNonmember',volatility:'historical'};
const c=engine.catalog;
const mbs=c.securities.findIndex(s=>s.id==='agency_mbs_30');
const start=engine.newGame(setup);
console.log('setup',setup,assets.dataVersion,mbs);
const buy=(amount)=>({kind:'buy',classIndex:mbs,designation:'afs',amount:money.fromDollars(amount),maturityMonths:360});
const hold=(share)=>({kind:'transfer',to:'htm',classIndex:mbs,share});
const run=(g,order)=>{const result=engine.submitDecisions(g,{orders:[order]});if(!result.ok)throw Error(JSON.stringify(result));engine.advanceMonth(g);console.log('month',g.meta.monthIndex,engine.securities(g).lots.map(l=>[l.classId,l.par,l.designation]))};
run(start,buy(18_030_000));
run(start,hold(1));
console.log('check',checkBank(c,start.bank));
const bytes=engine.save(start);
console.log('save size',bytes.length);
try{engine.load(bytes);console.log('loaded')}catch(e){console.log('load failed',e.message)}
try{engine.loadForecast(engine.forecastPacket(start));console.log('forecast OK')}catch(e){console.log('forecast failed',e.message)}
