/** One bank of Guam on the supplied data, with an office in each of the five Pacific territories the table of foreclosures lacks, home loans to sell and leases: TREE [MONTHS]. */
import { readFileSync } from 'node:fs';
const [T, length = '18'] = process.argv.slice(2), R = T + '/packages/sim/', D = T + '/apps/web/public/data/';
const S: any = await import(R + 'src/index.ts'), { bankConfig } = await import(T + '/packages/config/src/index.ts'), X: any = await import(T + '/packages/data-schema/src/index.ts'), { incomeAssets } = await import(R + 'bin/income-assets.ts');
const bytes = (f: string) => readFileSync(D + f), read = (f: string) => JSON.parse(bytes(f).toString('utf8')), v = read('current.json').dataVersion, r = (f: string) => read(v + '/' + f), table = (f: string) => X.decodeColumns(bytes(v + '/' + f));
const dep = r('markets/deposit-tam.json'), loan = r('markets/loan-fee-tam.json'), foot = r('institutions/loan-footprint.json'), seeds = r('institutions/seeds.json'), meta = r('markets/regional.json');
const assets = { dataVersion: v, markets: { geo: r('geo/geo-index.json'), states: r('geo/states.json'), branches: table('institutions/branches.bin'), depositModels: r('institutions/deposit-models.json'), creditUnions: r('institutions/credit-unions.json'), depositTam: { meta: dep, table: table('markets/' + dep.file) }, loanTam: { meta: loan, table: table('markets/' + loan.file) }, loanFootprint: { meta: foot, table: table('institutions/' + foot.file) }, ...incomeAssets(read, bytes, v) },
  industry: { banks: r('institutions/banks.json'), seeds: { meta: seeds, table: table('institutions/' + seeds.file) } }, macro: r('macro/initial-state.json'), regional: { meta, table: table('markets/' + meta.file) } };
const engine = S.createEngine(bankConfig, { checkInvariants: true, assets }), $ = S.money.fromDollars, states = assets.markets.states.states, geo = assets.markets.geo.counties, tam = assets.markets.depositTam.table.columns.tamDeposits;
const names = ['MP', 'AS', 'FM', 'MH', 'PW'], best = (abbr: string) => geo.map((_: any, k: number) => k).filter((k: number) => states[geo[k].state].abbr === abbr).sort((a: number, b: number) => tam[b] - tam[a])[0], home = best('GU');
const s = engine.newGame({ seed: 'PACIFIC-1', bankName: 'Test Bank', homeState: 'GU', homeCounty: home, countyName: geo[home].name, countyDeposits: tam[home], commonStock: $(20e6), surplus: $(180e6), preOpeningCosts: $(1.5e6) });
const seen = new Set<string>(); let refused = 0, lent = 0;
const send = (p: any) => { const ok = engine.submitDecisions(s, p).ok; if (!ok) refused++; return ok; };
try {
  for (let m = 0; m < Number(length); m++) {
    const place = names[m - 1];
    if (place) for (const kind of ['lpo', 'full']) if (send({ offices: [{ county: best(place), kind }] })) break;
    engine.advance(s, { target: { months: 1 }, stopOn: [] });
    const view = engine.network(s);
    for (const x of view.counties) { const abbr = x.label.split(', ').at(-1); if (names.includes(abbr) && (x.branches || x.limited || x.loanOffices)) { seen.add(abbr); lent = Math.max(lent, x.loans); } }
    engine.workouts(s); engine.creditQuality(s); engine.materialLoans(s); engine.rateRisk(s); engine.participations(s);
    if (m % 4 === 3) { if (engine.hash(engine.load(engine.save(s))) !== engine.hash(s)) throw Error('reload differs'); engine.forecast(engine.loadForecast(engine.forecastPacket(s)), { months: 2 }); }
  }
} catch (e: any) { console.log('BAD month', s.meta.monthIndex, String(e.stack).slice(0, 600)); process.exit(1); }
if (seen.size !== names.length || !lent) { console.log('BAD offices only in', [...seen].join(' '), 'most lent in one', lent); process.exit(1); }
console.log(`PLAY supplied data: ${s.meta.monthIndex} months, ${s.status}, offices in ${[...seen].join(' ')}, ${Math.round(lent)} lent in one of them, ${refused} orders refused`);
process.exit(0);
