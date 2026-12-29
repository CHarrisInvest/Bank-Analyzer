import { bankConfig } from '@denovo/config';
import { createEngine, type DecisionPatch, type EngineAssets, type GameState } from '@denovo/sim';
import { beforeAll, describe, expect, it } from 'vitest';
import { createForecastHost, createHost } from '../src/engine/host';
import { refusalText } from '../src/labels';
import { BUSINESS_GAMES, marketAssets, WITH_CLIENTS, type BusinessGame, type Played } from './business-games';

let assets: EngineAssets, clientAssets: EngineAssets;
const assetsOf = (name: BusinessGame) => (WITH_CLIENTS.has(name) ? clientAssets : assets);
const played = new Map<BusinessGame, Played>();
const need = <T>(value: T | null | undefined): T => {
  if (value === null || value === undefined) throw new Error('missing');
  return value;
};
beforeAll(async () => {
  [assets, clientAssets] = await Promise.all([marketAssets(), marketAssets(true)]);
  for (const name of Object.keys(BUSINESS_GAMES) as BusinessGame[]) played.set(name, BUSINESS_GAMES[name](assetsOf(name)));
}, 120_000);
const saved = (name: BusinessGame): Uint8Array => {
  const { engine, game } = need(played.get(name));
  return engine.save(game);
};

describe('the games the browser tests open with businesses in them', () => {
  const where = (s: GameState) => s.businesses.cases.map((c) => `${c.terms.line} ${c.status}`);
  it.each<[BusinessGame, string[]]>([
    ['atWork', ['muniDealer effective', 'communityDesk building']],
    ['answering', ['trust review', 'equipment review', 'agentCards review', 'securitization review', 'ria review']],
    ['group', ['swapOffice effective', 'settlement effective', 'cdcCompany effective']],
    ['desks', ['ria effective', 'settlement effective', 'treasury effective', 'abl effective', 'swapOffice effective']],
    ['referring', ['merchant effective']],
    ['behind', ['ria effective', 'settlement suspended', 'treasury effective', 'abl suspended', 'swapOffice effective']],
    ['owing', ['muniDealerCompany runoff', 'processing runoff']],
    ['owingClients', ['brokerDealer runoff']],
    ['ended', ['syndications suspended']],
    ['refused', ['treasury runoff', 'trust refused']],
    ['partnered', ['networking effective', 'merchant effective', 'agentCards effective', 'syndications effective', 'muniDealer effective', 'baas_sponsor effective']],
    ['providerDown', ['muniDealer suspended', 'agentCards effective']],
    ['processing', ['processing effective', 'settlement runoff', 'agentCards effective']],
    ['suspended', ['swapOffice effective', 'settlement suspended', 'cdcCompany effective']],
    ['restarting', ['swapOffice effective', 'settlement suspended', 'cdcCompany effective']],
    ['mandates', ['muniDealer effective']],
    ['dealerCompany', ['muniDealerCompany effective']],
    ['bankers', ['investmentBank effective']],
    ['issuing', ['agentCards effective', 'ownCards effective']],
    ['lessor', ['equipment effective', 'securitization effective']],
    ['swapping', ['customerSwaps effective']],
    ['clientBanks', ['correspondent_banking effective']],
    ['collateral', ['fund_finance effective', 'abl effective', 'warehouse_lending effective']],
    ['served', ['treasury effective', 'merchantSub effective', 'merchantCompany effective', 'achOrigin effective', 'sweep effective']],
    ['payments', ['treasury effective', 'achOrigin effective', 'positivePay effective', 'remoteCapture effective', 'sweep building']],
    ['fiduciary', ['trust effective', 'networking effective', 'estate effective']],
    ['brokers', ['brokerDealer effective', 'networking effective']],
    ['licensed', ['agency suspended']],
    ['lenders', ['mortgage effective', 'servicing effective', 'sba effective']],
    ['office', ['mortgageOffice effective']],
    ['lendingToFunds', ['communityDesk effective']],
    ['development', ['communityDesk effective']],
    ['insured', ['insurer effective', 'title effective', 'agency effective']],
    ['windingDown', ['swapOffice effective', 'settlement runoff', 'cdcCompany effective']],
  ])('stand where they should, and play on in an engine built as the app builds its own: %s', (name, stands) => {
    const engine = createEngine(bankConfig, { checkInvariants: true, assets: assetsOf(name) });
    const game = engine.load(saved(name));
    expect(where(game)).toEqual(stands);
    const standing = (line: string) => need(engine.businesses(game).cases.find((c) => c.terms.line === line)).standing;
    if (name === 'windingDown') expect(standing('settlement').finished).toBe(false);
    if (name === 'group') expect([standing('swapOffice').opened, standing('settlement').opened, standing('cdcCompany').opened]).toEqual([true, true, false]);
    engine.advanceMonth(game);
    if (name === 'restarting') expect(where(game)[1]).toBe('settlement effective');
  });
});

describe('the projection of an order for a business, in the worker', () => {
  const both = (name: BusinessGame) => {
    const host = createHost({ checkInvariants: true });
    const { macro, regional, industry, markets, dataVersion } = assets;
    host.setStartingData(macro, regional, need(industry), need(markets), dataVersion);
    expect(host.loadGame(saved(name)).ok).toBe(true);
    const worker = createForecastHost();
    worker.setStartingData(macro, need(industry), need(markets));
    worker.setGame(host.forecastSnapshot(), 1);
    return { host, worker, month: host.businesses().month, idOf: (line: string) => need(host.businesses().cases.find((c) => c.terms.line === line)).id };
  };

  it('answers a refused order with why, and leaves the copy as it was', () => {
    const { host, worker, month, idOf } = both('group');
    const patch: DecisionPatch = { business: { id: idOf('settlement'), month, action: 'restart' } };
    const answer = worker.previewImpact(patch);
    expect(answer).toMatchObject({ impact: null, businesses: null });
    expect(refusalText(answer.issues)).toBe('Only a business that has been stopped can be restarted.');
    // The game itself says the same.
    expect(host.submitDecisions(patch).result.issues).toEqual(answer.issues);
    expect(worker.previewImpact({})).toMatchObject({ issues: [], impact: { netIncome: 0 }, businesses: { lines: [], ahead: [] } });
  });

  it('keeps the view of the businesses until something changes', () => {
    const { host, month, idOf } = both('group');
    const view = host.businesses();
    expect(host.businesses()).toBe(view);
    expect(host.submitDecisions({ business: { id: idOf('swapOffice'), month, action: 'runoff' } }).result.ok).toBe(true);
    const after = host.businesses();
    expect(after).not.toBe(view);
    expect(need(after.cases.find((c) => c.terms.line === 'swapOffice')).pending).toBe('runoff');
    expect(need(view.cases.find((c) => c.terms.line === 'swapOffice')).pending).toBeNull();
  });

  it('shows a business closed against leaving it be, over a year and over five', () => {
    const { worker, month, idOf } = both('group');
    const patch: DecisionPatch = { business: { id: idOf('swapOffice'), month, action: 'runoff' } };
    const year = worker.previewImpact(patch);
    expect(year.impact?.months).toBe(12);
    const line = need(year.businesses?.lines.find((one) => one.line === 'swapOffice'));
    expect(line.years).toHaveLength(1);
    expect(line.before).toBeLessThan(line.net);
    const five = worker.previewImpact(patch, 5);
    expect(five.impact?.months).toBe(60);
    expect(need(five.businesses?.lines.find((one) => one.line === 'swapOffice')).before).toBeLessThan(line.before);
    // The usual year is the same whether five were asked for between.
    expect(worker.previewImpact(patch)).toEqual(year);
  });

  it('shows a business being opened while another is at work', () => {
    const { host, worker, month } = both('group');
    const corporation = need(host.businesses().cases.find((c) => c.terms.line === 'cdcCompany'));
    const { issues, businesses } = worker.previewImpact({ entityOrders: [{ id: corporation.id, month, action: 'commit', amount: corporation.exposure }] });
    expect(issues).toEqual([]);
    expect(businesses?.lines.find((one) => one.line === 'cdcCompany')).toMatchObject({ before: 0 });
    expect(businesses?.ahead).toMatchObject([{ line: 'cdcCompany', paid: true, ends: 'effective' }]);
    const opening = both('atWork');
    const id = opening.idOf('communityDesk');
    const cancel = opening.worker.previewImpact({ business: { id, month: opening.month, action: 'cancel' } });
    expect(cancel.issues).toEqual([]);
    expect(cancel.impact?.months).toBe(12);
  });
});
