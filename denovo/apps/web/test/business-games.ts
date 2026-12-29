import { bankConfig, bidFor, withService, withTerm } from '@denovo/config';
import type { CommunityDeskView, Engine, EngineAssets, GameState, UnderwritingView } from '@denovo/sim';
import { bench, company as muniDealerCompany, terms as muniDealer } from '../../../packages/sim/bin/capital-markets';
import { ask, bench as communityBench, takes, terms as communityDesk } from '../../../packages/sim/bin/community';
import { companyBench, lineOf, need } from '../../../packages/sim/bin/company-lines';
import { paper } from '../../../packages/sim/bin/data-services';
import { bankBench } from '../../../packages/sim/bin/investment-bank';
import { exposure } from '../../../packages/sim/src/businesses/powers';
import { loadGameData } from '../src/data/assets';
import { buildMarketFixtureData } from './fixture-data';

/** Five businesses of a group, each at another point: at work, forming, and approved. */
function desks(assets: EngineAssets): Played {
  const b = companyBench(bankConfig, true, assets);
  const s = b.opening();
  const line = (id: string) => ({ id, terms: need(b.engine.launchProposal(s, id, 'build')).terms, capital: 0 });
  const [adviser = 0, closings = 0, treasury = 0] = b.authorize(s, lineOf('ria'), lineOf('settlement'), line('treasury'), line('abl'), lineOf('swapOffice'));
  for (const id of [adviser, closings]) {
    b.form(s, id);
    b.open(s, id);
  }
  b.sign(s, b.batch(s, [treasury, 'commit', exposure(b.caseOf(s, treasury).terms.route)]));
  b.play(s, 6);
  return { engine: b.engine, game: s };
}

/**
 * Games with businesses at work, played by the engine on the data the browser tests serve (`prepare(page, { markets: true })`:
 * three counties, four banks), so that a save of one opens there. Each is a moment a screen has to show; the orders are the
 * worked examples' of `packages/sim/bin`. Nothing in a state is set by hand but what the examples set: the examiners' news.
 */
export const BUSINESS_GAMES = {
  /** A bank alone: its municipal dealer at work, and a community development desk being set up. */
  atWork: (assets: EngineAssets): Played => {
    const b = bench(bankConfig, true, assets);
    const s = b.working();
    b.sign(s, { business: { id: s.businesses.next, month: s.meta.monthIndex, action: 'launch', terms: communityDesk } });
    b.play(s, 4);
    return { engine: b.engine, game: s };
  },
  /** A bank that has signed for two businesses in the month to be played: a community development desk, then a municipal dealer. */
  proposing: (assets) => {
    const b = bench(bankConfig, true, assets);
    const s = b.opening();
    for (const terms of [communityDesk, muniDealer]) b.sign(s, { business: { id: s.businesses.next, month: s.meta.monthIndex, action: 'launch', terms } });
    return { engine: b.engine, game: s };
  },
  /** A bank whose loan syndication, built from nothing, waited longer for its opening than the board's approval lasts: it is to be renewed. */
  expired: (assets, before = false, ahead = 0) => {
    const b = bench(bankConfig, true, assets);
    const s = b.opening();
    const terms = b.engine.launchProposal(s, 'syndications', 'build')?.terms;
    if (!terms) throw new Error('no terms');
    b.sign(s, { business: { id: s.businesses.next, month: s.meta.monthIndex, action: 'launch', terms } });
    for (let month = 0; s.businesses.cases.at(-1)?.status !== 'expired'; month++) {
      if (month > 12) throw new Error('its approval never ran out');
      const mine = s.businesses.cases.at(-1);
      // `before`: as the month opens in which it runs out, unless it is renewed; or so many months `ahead` of that.
      if (before && mine?.status === 'building' && mine.earliest === s.meta.monthIndex + ahead) break;
      b.play(s);
    }
    return { engine: b.engine, game: s };
  },
  /** A bank whose municipal dealer is at work, and is to be handed to a partner in the month to be played: a proposal of its own number. */
  handingOver: (assets) => {
    const b = bench(bankConfig, true, assets);
    const s = b.working();
    b.sign(s, { business: { id: 1, month: s.meta.monthIndex, action: 'convert', counterparty: 'outsideDealer1', bankShare: 0.4, setupCents: 2_000_000 } });
    return { engine: b.engine, game: s };
  },
  /** A financial holding company with a swap company of the bank's and a settlement company of its own at work, and a corporation that has its capital and is not set up yet. */
  group: (assets) => {
    const { b, s } = group(assets);
    return { engine: b.engine, game: s };
  },
  /** A group with two desks that serve clients for fees, an adviser's of its own and the bank's treasury management, beside its settlement company, an asset-based lending desk approved and not paid for, and a swap company approved and not formed. */
  desks,
  /** A bank that sends merchants to a card processor, on terms it could now change for the processor's next step. */
  referring: (assets) => {
    const b = companyBench(bankConfig, true, assets);
    const s = b.opening();
    const [merchants = 0] = b.authorize(s, { id: 'merchant', terms: need(b.engine.launchProposal(s, 'merchant', 'partner')).terms, capital: 0 });
    b.sign(s, b.batch(s, [merchants, 'commit', exposure(b.caseOf(s, merchants).terms.route)]));
    b.play(s, 2);
    return { engine: b.engine, game: s };
  },
  /**
   * A bank with an agreement of most kinds at work: an outside broker, a card processor, a card issuer, a panel of lenders, a clearing
   * firm and a sponsor desk that carries one program and is asked to carry another, beside partners who send loans.
   */
  partnered: (assets) => {
    const b = companyBench(bankConfig, true, assets);
    const s = b.opening();
    b.sign(s, { partners: { development: 'active' }, modes: { staffing: 'manual' } });
    enter(b, s, ['networking', 'partner'], ['merchant', 'partner'], ['agentCards', 'partner'], ['syndications', 'build'], ['muniDealer', 'build'], ['baas_sponsor', 'build']);
    const offered = () => b.engine.partnerships(s).offers.find((offer) => offer.kind === 'program')?.program;
    for (let month = 0; !offered(); month++) {
      if (month > 6) throw new Error('no program ever asked');
      b.play(s);
    }
    const first = need(offered());
    b.sign(s, { service: { month: s.meta.monthIndex, ...bidFor(first.order, first.proposed).service } });
    b.play(s);
    for (let month = 0; !offered() || !b.engine.partnerships(s).offers.some((offer) => offer.kind === 'lender'); month++) {
      if (month > 12) throw new Error('nobody asked again');
      b.play(s);
    }
    return { engine: b.engine, game: s };
  },
  /**
   * A bank whose municipal dealer has lost its clearing firm, by the game's own draw: the firm is down for the month to come too, and the
   * dealer is stopped until the player starts it again. The card program goes on. The seed is one of the few in which that firm, of a
   * chance in a hundred a year, fails in these months for so long.
   */
  providerDown: (assets) => {
    const b = companyBench(bankConfig, true, assets);
    const s = b.opening('PROVIDER-74');
    enter(b, s, ['muniDealer', 'build'], ['agentCards', 'partner']);
    const down = () => b.engine.partnerships(s).relied.some((row) => row.back !== null && row.waiting.length > 0);
    for (let month = 0; !down(); month++) {
      if (month > 12) throw new Error('the clearing firm never failed');
      b.play(s);
    }
    return { engine: b.engine, game: s };
  },
  /**
   * A group whose processor has clients of its own, beside a card program an outside company runs and a settlement company opened and wound
   * down again within the year: accounts with a line there for a part of the time, one closed, and a charge within the group.
   */
  processing: (assets) => {
    const b = companyBench(bankConfig, true, assets);
    const s = b.opening();
    const cards = { id: 'agentCards', terms: need(b.engine.launchProposal(s, 'agentCards', 'partner')).terms, capital: 0 };
    const [processor = 0, closings = 0, issuer = 0] = b.authorize(s, lineOf('processing'), lineOf('settlement'), cards);
    for (const id of [processor, closings]) b.form(s, id);
    b.open(s, processor);
    b.sign(s, b.batch(s, [issuer, 'commit', exposure(b.caseOf(s, issuer).terms.route)]));
    // It takes each bank that asks and that it has room for, until one is served.
    for (let month = 0; !s.entityBooks?.dataServices?.some((desk) => (desk.history.at(-1)?.accounts ?? 0) > 0); month++) {
      if (month > 24) throw new Error('no client was ever served');
      const [asked] = s.entityBooks?.dataServices?.[0]?.history.at(-1)?.offers ?? [];
      if (asked) b.engine.submitDecisions(s, { dataServices: { id: processor, month: s.meta.monthIndex, signs: [paper(asked)] } });
      b.play(s);
    }
    b.open(s, closings);
    b.wind(s, closings);
    return { engine: b.engine, game: s };
  },
  /** A bank whose loan syndication was signed for a year and stopped as its agreement with the panel ran out: it is renewed under Partnerships, and then started again. */
  ended: (assets) => {
    const b = companyBench(bankConfig, true, assets);
    const s = b.opening(), { terms } = need(b.engine.launchProposal(s, 'syndications', 'partner'));
    const [id = 0] = b.authorize(s, { id: 'syndications', capital: 0, terms: { ...terms, syndication: { ...need(terms.syndication), expires: s.meta.monthIndex + 12 } } });
    b.sign(s, b.batch(s, [id, 'commit', exposure(terms.route)]));
    for (let month = 0; b.caseOf(s, id).status !== 'suspended'; month++) {
      if (month > 14) throw new Error('its agreement never ran out');
      b.play(s);
    }
    return { engine: b.engine, game: s };
  },
  /** The group with five businesses, three years on: its settlement company could not pay its bills, and is stopped. */
  behind: (assets): Played => {
    const { engine, game } = desks(assets);
    engine.advance(game, { target: { months: 71 - game.meta.monthIndex }, stopOn: [] });
    return { engine, game };
  },
  /** A dealer in municipal bonds and a processor of the group, formed on the least a company may be and told to close: both owe bills nobody has paid, and neither can finish. */
  owing: (assets) => {
    const b = companyBench(bankConfig, true, assets);
    const s = b.opening(), ids = b.authorize(s, lineOf('muniDealerCompany'), lineOf('processing'));
    for (const id of ids) {
      b.form(s, id, exposure(b.caseOf(s, id).terms.route));
      b.open(s, id);
    }
    b.play(s, 2);
    for (const id of ids) {
      b.sign(s, b.act(s, 'runoff', id));
      b.play(s);
    }
    b.play(s);
    return { engine: b.engine, game: s };
  },
  /** A broker-dealer of the group, formed on little, that ran dry and was told to close while it still serves its clients. */
  owingClients: (assets) => {
    const b = companyBench(bankConfig, true, assets);
    const s = b.opening(), id = need(b.authorize(s, lineOf('brokerDealer'))[0]), served = () => b.view(s, id).standing.close;
    b.form(s, id, 60_000_000);
    b.open(s, id);
    for (let month = 0; !served()?.unpaid; month++) {
      if (month > 30) throw new Error('the dealer never ran dry');
      b.play(s);
    }
    b.sign(s, b.act(s, 'runoff', id));
    b.play(s);
    return { engine: b.engine, game: s };
  },
  /**
   * A holding company that has put all it had into its settlement company, a payment a month as large as the board lets go, and has had no
   * cash for its own bills since: they are past their date and its supervisor restricts it for them.
   */
  ownerOwes: (assets) => {
    const b = companyBench(bankConfig, true, assets), s = b.opening(), id = need(b.authorize(s, lineOf('settlement'))[0]);
    b.form(s, id);
    b.open(s, id);
    for (let month = 0; !s.organization.parent?.review?.restricted; month++) {
      if (month > 40) throw new Error('its supervisor never restricted it');
      const most = b.engine.groupMoney(s).companies.find((one) => one.id === id)?.orders.capitalize?.most ?? 0;
      if (most > 0) b.sign(s, b.batch(s, [id, 'capitalize', most]));
      b.play(s);
    }
    return { engine: b.engine, game: s };
  },
  /** A bank that has closed its treasury management, with nothing of that desk left, and was then refused a trust department by its regulator. */
  refused: (assets) => {
    const b = companyBench(bankConfig, true, assets);
    const s = b.opening(), [treasury = 0] = b.authorize(s, { id: 'treasury', terms: need(b.engine.launchProposal(s, 'treasury', 'build')).terms, capital: 0 });
    b.sign(s, b.batch(s, [treasury, 'commit', exposure(b.caseOf(s, treasury).terms.route)]));
    b.play(s, 2);
    b.sign(s, b.act(s, 'runoff', treasury));
    b.play(s);
    for (let month = 0; !b.view(s, treasury).standing.finished; month++) {
      if (month > 24) throw new Error('it never wound down');
      b.play(s);
    }
    const id = s.businesses.next, { terms } = need(b.engine.launchProposal(s, 'trust', 'build'));
    b.sign(s, { business: { id, month: s.meta.monthIndex, action: 'launch', terms } });
    for (let month = 0; b.caseOf(s, id).status !== 'refused'; month++) {
      if (month > 14 || b.caseOf(s, id).status === 'effective') throw new Error(`it was never refused: ${b.caseOf(s, id).status}`);
      // Its examiners have just found the bank wanting.
      s.supervision.ratings.fill(5);
      b.play(s);
    }
    return { engine: b.engine, game: s };
  },
  /**
   * A bank that had two lines before: its second card program is at work beside the record of the first, whose cardholders were handed on; and its
   * treasury management is over, but a service that worked through it was never closed, so that the line waits for that.
   */
  twice: (assets) => {
    const b = companyBench(bankConfig, true, assets);
    const s = b.opening(), order = (id: number, counterparty: string) => ({ action: 'transfer' as const, id, month: s.meta.monthIndex, counterparty, cost: 100_000 });
    b.sign(s, { modes: { staffing: 'manual' } });
    const [treasury = 0, cards = 0] = enter(b, s, ['treasury', 'build'], ['agentCards', 'partner']);
    enter(b, s, ['lockbox', 'build']);
    for (const id of [treasury, cards]) b.sign(s, b.act(s, 'runoff', id));
    b.play(s);
    for (let month = 0; [treasury, cards].some((id) => !b.view(s, id).standing.finished); month++) {
      if (month > 8) throw new Error('they never wound down');
      for (const patch of [{ treasury: order(treasury, 'successor 1') }, { cardTransfer: order(cards, need(b.caseOf(s, cards).terms.cards).issuer) }]) b.engine.submitDecisions(s, patch);
      b.play(s);
    }
    enter(b, s, ['agentCards', 'partner']);
    b.play(s, 3);
    return { engine: b.engine, game: s };
  },
  /** A bank that has proposed five lines at once, a month before their answers fall due: this seed has the first of them, on the card program, refused. */
  answering: (assets) => {
    const b = companyBench(bankConfig, true, assets);
    const s = b.opening('REVIEW-8'), lines = [['trust', 'build'], ['equipment', 'build'], ['agentCards', 'partner'], ['securitization', 'build'], ['ria', 'build']] as const;
    for (const [line, way] of lines) b.sign(s, { business: { id: s.businesses.next, month: s.meta.monthIndex, action: 'launch', terms: need(b.engine.launchProposal(s, line, way)).terms } });
    b.play(s, 2);
    return { engine: b.engine, game: s };
  },
  /** The group again, its settlement company stopped: its terms were changed to go without a review. */
  suspended: (assets) => {
    const { b, s } = stopped(assets);
    return { engine: b.engine, game: s };
  },
  /** The same company, with staffing given to a department head, who reviews its files, and its restart signed for the month to be played. */
  restarting: (assets) => {
    const { b, s, closings } = stopped(assets);
    b.sign(s, { modes: { staffing: 'delegated' } });
    b.sign(s, b.act(s, 'restart', closings));
    return { engine: b.engine, game: s };
  },
  /** The same group, its settlement company told to close and finishing the files it has open. */
  windingDown: (assets) => {
    const { b, s, closings } = group(assets);
    b.sign(s, b.act(s, 'runoff', closings));
    b.play(s);
    return { engine: b.engine, game: s };
  },
  /** A bank whose municipal dealer, with every bound still at zero, holds what investors left of an issue and is asked for two more that it may take. */
  mandates: (assets) => {
    const b = bench(bankConfig, true, assets);
    return { engine: b.engine, game: atWorkBesides(b.engine, b.play, b.working(), (view) => view.holdings.length > 0 && view.offers.filter((one) => one.why === null && one.buys <= view.limits.issue).length > 1) };
  },
  /** A holding company whose own municipal dealer is at work, on its own equity. */
  dealerCompany: (assets) => {
    const b = bench(bankConfig, true, assets);
    return { engine: b.engine, game: b.working(muniDealerCompany) };
  },
  /** The same company formed on so little that it can sign no issue its clients bring. */
  smallDealer: (assets) => {
    const b = bench(bankConfig, true, assets);
    return { engine: b.engine, game: b.working(muniDealerCompany, 100_000_000) };
  },
  /** An investment bank of a financial holding company, with every bound still at zero, a company to sell in hand and more work on offer. */
  bankers: (assets) => {
    const b = bankBench(bankConfig, true, assets);
    return { engine: b.engine, game: atWorkBesides(b.engine, b.play, b.working(), (view) => view.sales.length > 0 && view.offers.length > 1) };
  },
  /** A bank whose treasury management has four services: three at work, one of which lacks basic remote deposit, and sweeps being set up. */
  payments: (assets) => {
    const b = companyBench(bankConfig, true, assets);
    const s = b.opening();
    enter(b, s, ['treasury', 'build']);
    b.play(s, 3);
    b.sign(s, { features: { remoteDeposit: false }, modes: { fees: 'manual' } });
    enter(b, s, ['achOrigin', 'build'], ['positivePay', 'build'], ['remoteCapture', 'build']);
    b.play(s, 2);
    b.sign(s, { business: { id: s.businesses.next, month: s.meta.monthIndex, action: 'launch', terms: need(b.engine.launchProposal(s, 'sweep', 'build')).terms } });
    b.play(s);
    return { engine: b.engine, game: s };
  },
  /** A bank whose own cards have been out for half a year, beside the agent program it began with. */
  issuing: (assets) => {
    const b = companyBench(bankConfig, true, assets);
    const s = b.opening();
    enter(b, s, ['agentCards', 'partner']);
    // A month in which the regulator grants the plan: a chance the game draws.
    b.play(s, 4);
    enter(b, s, ['ownCards', 'partner']);
    b.play(s, 6);
    return { engine: b.engine, game: s };
  },
  /** A bank with a trust department that settles estates, and an investment program that sweeps clients' cash into deposits, lends against their securities and sells them research. */
  fiduciary: (assets) => {
    const b = companyBench(bankConfig, true, assets);
    const s = b.opening(), plain = need(b.engine.launchProposal(s, 'networking', 'partner')).terms;
    const program = (['sweep', 'credit', 'research'] as const).reduce((terms, service) => withService(terms, `wealth.network.brokerage.${service}`, true), plain);
    const ids = b.authorize(s, { id: 'trust', capital: 0, terms: need(b.engine.launchProposal(s, 'trust', 'build')).terms }, { id: 'networking', capital: 0, terms: program });
    b.sign(s, b.batch(s, ...ids.map((id): [number, 'commit', number] => [id, 'commit', exposure(b.caseOf(s, id).terms.route)])));
    b.play(s);
    enter(b, s, ['estate', 'build']);
    b.play(s, 6);
    return { engine: b.engine, game: s };
  },
  /** A holding company whose own broker-dealer is at work beside the bank's investment program with an outside broker: both sweep cash, so that accounts may be brought over. */
  brokers: (assets) => {
    const b = companyBench(bankConfig, true, assets);
    const s = b.opening(), sweep = (line: string, way: 'partner' | 'build', side: 'network' | 'dealer') => ({ id: line, terms: withService(need(b.engine.launchProposal(s, line, way)).terms, `wealth.${side}.brokerage.sweep`, true), capital: 0 });
    const [dealer = 0, program = 0] = b.authorize(s, sweep('brokerDealer', 'build', 'dealer'), sweep('networking', 'partner', 'network'));
    b.form(s, dealer);
    b.sign(s, b.batch(s, [dealer, 'commit', exposure(b.caseOf(s, dealer).terms.route)], [program, 'commit', exposure(b.caseOf(s, program).terms.route)]));
    b.play(s, 9);
    return { engine: b.engine, game: s };
  },
  /** A financial holding company whose insurance agency is stopped, its state license run out: a new one is to be filed for. */
  licensed: (assets) => {
    const b = companyBench(bankConfig, true, assets);
    const s = b.opening(), { terms } = need(b.engine.launchProposal(s, 'agency', 'build')), agency = { ...need(terms.agency), expires: s.meta.monthIndex + 22 };
    const [id = 0] = b.authorize(s, { id: 'agency', terms: { ...terms, agency }, capital: 0 });
    b.form(s, id);
    b.open(s, id);
    for (let month = 0; b.caseOf(s, id).status !== 'suspended'; month++) {
      if (month > 24) throw new Error('its license never ran out');
      b.play(s);
    }
    return { engine: b.engine, game: s };
  },
  /** A bank that has served other banks for most of a year. */
  clientBanks: (assets) => {
    const b = companyBench(bankConfig, true, assets);
    const s = b.opening();
    enter(b, s, ['correspondent_banking', 'build']);
    b.play(s, 9);
    return { engine: b.engine, game: s };
  },
  /** A bank that sells home loans to the agencies and keeps their servicing, and makes guaranteed loans it has the record to sell: all three run by hand. */
  lenders: (assets) => {
    const b = companyBench(bankConfig, true, assets);
    const s = b.opening(), terms = (line: string) => need(b.engine.launchProposal(s, line, 'build')).terms, month = () => s.meta.monthIndex;
    b.sign(s, { approvals: ['sbaLender'], modes: { mortgageSales: 'manual', loanPricing: 'manual' }, loanSales: { mortgageShare: { res_1st_fixed30: 1 } } });
    const ids = b.authorize(s, { id: 'mortgage', terms: withTerm(terms('mortgage'), 'mortgage.agency', 'gse'), capital: 0 }, { id: 'servicing', terms: terms('servicing'), capital: 0 }, { id: 'sba', terms: terms('sba'), capital: 0 }), [homes = 0, servicing = 0, small = 0] = ids;
    b.sign(s, b.batch(s, ...ids.map((id): [number, 'commit', number] => [id, 'commit', exposure(b.caseOf(s, id).terms.route)])));
    b.play(s);
    b.sign(s, {
      loanOffered: { sba_7a: true }, mortgage: { id: homes, month: month(), policy: { channel: 'retail', execution: 'cash', hedge: 1, limit: 640_000_000, processors: 2 } },
      servicing: { id: servicing, month: month(), policy: { retain: true, limit: 2_000_000_000, utilization: 1 } }, sba: { id: small, month: month(), policy: { share: 0.75, fee: 0.0125, utilization: 1 } },
    });
    b.play(s, 4);
    b.sign(s, { loanPricingLevel: { sba_7a: 1 } });
    b.play(s, 16);
    return { engine: b.engine, game: s };
  },
  /** A bank whose holding company has a mortgage office at work: it finds the borrowers, and the bank makes the loans and sells them. */
  office: (assets) => {
    const b = companyBench(bankConfig, true, assets);
    const s = b.opening(), [id = 0] = b.authorize(s, { id: 'mortgageOffice', terms: need(b.engine.launchProposal(s, 'mortgageOffice', 'build')).terms, capital: 0 });
    b.form(s, id);
    b.open(s, id);
    b.sign(s, { modes: { mortgageSales: 'manual' }, loanSales: { mortgageShare: { res_1st_fixed30: 1 } } });
    b.play(s, 9);
    return { engine: b.engine, game: s };
  },
  /** A bank with the three desks that lend against collateral at work: funds and finance companies, businesses, and mortgage companies. */
  collateral: (assets) => {
    const b = companyBench(bankConfig, true, assets);
    const s = b.opening();
    enter(b, s, ['fund_finance', 'build'], ['abl', 'build'], ['warehouse_lending', 'build']);
    // The invented markets ask for asset-based lines alone, and seldom.
    for (let month = 0; (s.entityBooks?.services?.desks.find((desk) => desk.pool === 'abl')?.history.at(-1)?.stock ?? 0) < 2; month++) {
      if (month > 48) throw new Error('nobody asked for a line');
      b.play(s);
    }
    return { engine: b.engine, game: s };
  },
  /** A bank whose community development desk holds loans, a deposit and a share of a homes tax credit fund, and has offers before it for the month to come. */
  development: (assets) => {
    const b = communityBench(bankConfig, true, assets);
    const s = b.working(), desk = () => need(s.entityBooks?.communities?.[0]), view = () => need(b.engine.familyView(s, desk().id)) as CommunityDeskView;
    for (let month = 0; ; month++) {
      if (month > 30) throw new Error('the desk never came to that');
      const { holdings, offers, limit } = view(), held = new Set(holdings.map((one) => one.kind));
      if (held.has('loan') && held.has('deposit') && held.has('lihtc') && offers.some((one) => one.kind === 'loan' && one.part <= limit.room)) break;
      // One of each kind, the smallest first, with a good paper, while the limit has room for it.
      const [take] = offers.filter((one) => one.fund?.fault !== undefined ? one.fund.fault === '' && one.kind === 'lihtc' && !held.has('lihtc') : !held.has(one.kind) || holdings.length < 4).filter((one) => (one.fund || one.part <= 50_000_000) && one.part <= limit.room).sort((x, y) => Number(!x.fund) - Number(!y.fund) || x.part - y.part);
      if (take) b.engine.submitDecisions(s, b.order(s, takes(need(desk().history.at(-1)?.offers.find((one) => one.offer === take.offer)))));
      b.play(s);
    }
    return { engine: b.engine, game: s };
  },
  /** A bank that leases equipment and may sell loans in issues, with loans old enough to be sold and nothing out yet. */
  lessor: (assets) => {
    const b = companyBench(bankConfig, true, assets);
    const s = b.opening();
    enter(b, s, ['equipment', 'partner'], ['securitization', 'build']);
    b.play(s, 8);
    return { engine: b.engine, game: s };
  },
  /** A bank with a swap business. The invented markets have nobody who borrows at a floating rate. */
  swapping: (assets) => {
    const b = companyBench(bankConfig, true, assets);
    const s = b.opening();
    enter(b, s, ['customerSwaps', 'build']);
    b.play(s, 6);
    return { engine: b.engine, game: s };
  },
  /** A group with clients: the bank's treasury management with payments and sweeps at work, and a merchant company of the bank's and one of the holding company's. */
  served: (assets) => {
    const b = companyBench(bankConfig, true, assets);
    const s = b.opening();
    enter(b, s, ['treasury', 'build']);
    for (const id of b.authorize(s, lineOf('merchantSub'), lineOf('merchantCompany'))) {
      b.form(s, id);
      b.open(s, id);
    }
    enter(b, s, ['achOrigin', 'build'], ['sweep', 'build']);
    b.play(s, 4);
    return { engine: b.engine, game: s };
  },
  /** A bank whose community development desk has lent to a fund, paid out in parts, and keeps a deposit with a community development bank. */
  lendingToFunds: (assets) => {
    const b = communityBench(bankConfig, true, assets);
    const s = b.working();
    b.sign(s, b.order(s, takes(...ask(s, [{ amount: 100_000_000, draws: 4, months: 60 }, { kind: 'deposit', amount: 50_000_000, months: 24 }]))));
    b.play(s, 2);
    return { engine: b.engine, game: s };
  },
  /**
   * A financial holding company with an insurer, a title agency and an insurance agency of its own, all at work and run by hand: the insurer
   * covers a few homes and has money in bonds. It has bought no cover against storms and not appointed the agency yet.
   */
  insured: (assets) => {
    const b = companyBench(bankConfig, true, assets);
    const s = b.opening(), terms = (line: string) => need(b.engine.launchProposal(s, line, 'build')).terms, month = () => s.meta.monthIndex;
    const [insurer = 0, closings = 0, agency = 0] = b.authorize(s, { id: 'insurer', capital: 0, terms: terms('insurer') }, { id: 'title', capital: 0, terms: withTerm(terms('title'), 'titleCompany.expires', month() + 60) }, { id: 'agency', capital: 0, terms: terms('agency') });
    b.sign(s, { modes: { staffing: 'manual' } });
    for (const id of [insurer, closings, agency]) {
      b.form(s, id);
      b.open(s, id);
    }
    const desk = need(s.entityBooks?.insurers?.[0]);
    b.sign(s, { insurer: { id: insurer, month: month(), policy: { ...desk.policy, writing: { price: 'standard', premium: 1_500_000_000, utilization: 1 }, invest: { share: 0.8, own: 0.5, other: 0.4, months: 24 } } } });
    b.play(s, 11);
    return { engine: b.engine, game: s };
  },
} satisfies Record<string, (assets: EngineAssets) => Played>;
export type BusinessGame = keyof typeof BUSINESS_GAMES;
/** Those played on data whose counties have clients for the businesses that serve them for a fee (`marketAssets(true)`): a save opens on the data it was made with alone. */
export const WITH_CLIENTS: ReadonlySet<BusinessGame> = new Set<BusinessGame>(['twice', 'fiduciary', 'brokers', 'licensed', 'lenders', 'served', 'insured', 'owingClients']);
export interface Played {
  readonly engine: Engine;
  readonly game: GameState;
}

const policyOf = (s: GameState, id: number) => {
  const desk = s.entityBooks?.titleCompanies?.find((one) => one.id === id);
  if (!desk) throw new Error('no settlement company');
  return desk.policy;
};
/** Plays a capital markets desk on, taking on what its capital carries, until its view is as asked. */
function atWorkBesides(engine: Engine, play: (s: GameState) => void, s: GameState, ready: (view: UnderwritingView) => boolean): GameState {
  const view = () => need(engine.familyView(s, 1)) as UnderwritingView;
  for (let month = 0; !ready(view()); month++) {
    if (month > 40) throw new Error('the desk never came to that');
    const { offers, limits } = view(), chosen = offers.filter((one) => one.why === null && one.buys <= limits.issue).slice(0, 2);
    if (chosen.length > 0) engine.submitDecisions(s, { underwriting: { id: 1, month: s.meta.monthIndex, takes: chosen.map(({ issuer, kind, security, par, spread }) => ({ issuer, kind, security, par, spread, approved: true as const })) } });
    play(s);
  }
  return s;
}
/** Enters these lines on the terms the game proposes, each in the way named, and pays for them. */
export function enter(b: ReturnType<typeof companyBench>, s: GameState, ...lines: readonly (readonly [string, 'partner' | 'build'])[]) {
  const ids = b.authorize(s, ...lines.map(([id, way]) => ({ id, terms: need(b.engine.launchProposal(s, id, way)).terms, capital: 0 })));
  b.sign(s, b.batch(s, ...ids.map((id): [number, 'commit', number] => [id, 'commit', exposure(b.caseOf(s, id).terms.route)])));
  b.play(s);
  return ids;
}
function group(assets: EngineAssets) {
  const b = companyBench(bankConfig, true, assets);
  const s = b.opening();
  const [swaps = 0, closings = 0, corporation = 0] = b.authorize(s, lineOf('swapOffice'), lineOf('settlement'), lineOf('cdcCompany'));
  for (const id of [swaps, closings]) {
    b.form(s, id);
    b.open(s, id);
  }
  b.form(s, corporation);
  b.play(s, 4);
  return { b, s, closings };
}
function stopped(assets: EngineAssets) {
  const { b, s, closings } = group(assets);
  b.sign(s, { modes: { staffing: 'manual' } });
  b.sign(s, { titleCompany: { id: closings, month: s.meta.monthIndex, policy: { ...policyOf(s, closings), mode: 'manual', review: false } } });
  b.play(s);
  return { b, s, closings };
}

/** The data the browser tests serve with `{ markets: true }`, as the engine takes it; and with `{ clients: true }` beside that. */
export async function marketAssets(clients = false): Promise<EngineAssets> {
  const files = buildMarketFixtureData(clients);
  const data = await loadGameData((path) => {
    const file = files.get(path);
    if (!file) throw new Error(path);
    return Promise.resolve(new Response(file.body.slice().buffer, { headers: { 'content-type': file.contentType } }));
  });
  return { macro: data.macro, dataVersion: data.dataVersion, ...(data.regional ? { regional: data.regional } : {}), ...(data.industry && data.markets ? { industry: data.industry, markets: data.markets } : {}) };
}
