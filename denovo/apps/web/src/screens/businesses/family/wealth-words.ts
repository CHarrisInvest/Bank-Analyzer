/** What the screens of the investment program and the advisers say (`ui/families/wealth.json`; Stage 35, E7), and the terms of a program's services as they are drafted. Pure, so that each is tested. */
import { bankConfig, beyondUsual, fieldsOf, launchTerms, serviceAt, termAt, wealthUi, withTerm, type BrokeragePolicy, type BrokerService, type BusinessTerms, type LaunchField } from '@denovo/config';
import type { BrokerageView, MonthRef, WealthTeam, WealthView } from '@denovo/sim';
import { monthNameAt, rate, share } from '../../../figures';
import { readTerm } from '../launch-words';
import type { Changes } from '../TermFields';
import { dollars } from '../words';
import { clientsText, headsText, short } from './clients-words';

const words = wealthUi;
type Service = BrokerService;

export const kindOfHow = ({ line, brokerage }: Pick<WealthView, 'line' | 'brokerage'>): keyof typeof words.how => (line === 'brokerDealer' ? 'dealer' : line === 'networking' ? (brokerage ? 'program' : 'network') : line === 'privateBanking' ? 'advice' : 'registered');
/** How it works, but for the services its agreement has not. */
export const howOf = (view: Pick<WealthView, 'line' | 'brokerage'>) => words.how[kindOfHow(view)].filter(({ service }) => !service || view.brokerage?.services.some((one) => one.service === service));
export const productText = (product: WealthView['clients'][number]['product'], partner: boolean) => (partner ? words.brokers : words.products[product]);
export const apartText = ({ owed, partner }: Pick<WealthView, 'owed' | 'partner'>): string => words.apart[partner ? 'broker' : 'own'].replace('{owed}', dollars(owed));
export const feesText = ({ terms, price, brokerage, dealer }: Pick<WealthView, 'terms' | 'price' | 'brokerage' | 'dealer'>): string =>
  `${words.schedules[brokerage || dealer ? 'broker' : terms.schedule]}${price === 1 ? '' : ` ${words.prices.replace('{price}', share(price))}`}`;
export function advisersText({ advisers, partner, brokerage }: Pick<WealthView, 'advisers' | 'partner' | 'brokerage'>, now: MonthRef): string {
  const { left, joins, there } = advisers, said = words.advisers, at = (text: string, month: number) => text.replace('{month}', monthNameAt(now, month));
  if (partner && !brokerage) return said.outside;
  return [left === null ? (there > 0 ? said.there : '') : at(said.left, left), joins === null ? '' : at(said.joins, joins)].filter(Boolean).join(' ') || said.none;
}
export const scoreText = ({ now, neutral }: NonNullable<WealthView['score']>): string => words.score[Math.round(now * 10) >= neutral * 10 ? 'good' : 'poor'];
/** Its own funds and models: from when, how much of new money goes into them, or that it has none. */
export function fundsText({ terms, fundsFrom }: Pick<WealthView, 'terms' | 'fundsFrom'>, now: MonthRef): string {
  if (terms.fund + terms.model === 0) return words.funds.none;
  return `${words.funds.now.replace('{fund}', share(terms.fund)).replace('{model}', share(terms.model))}${fundsFrom === null ? '' : ` ${words.funds.soon.replace('{month}', monthNameAt(now, fundsFrom))}`}`;
}
export const lookText = ({ month, least, held, leaves }: NonNullable<WealthView['look']>, now: MonthRef): string =>
  words.look[leaves ? 'leaves' : held < least ? 'short' : 'holds'].replace('{month}', monthNameAt(now, month)).replace('{least}', short(least)).replace('{held}', short(held));

export const serviceName = (service: Service): string => words.services.names[service];
export function serviceState({ live, ready, service }: BrokerageView['services'][number], { book, rests }: Pick<BrokerageView, 'book' | 'rests'>, now: MonthRef): string {
  if (rests) return words.services[rests === 'closing' ? 'ended' : 'stopped'];
  if (live) return service === 'crypto' && book?.halted ? words.services.halted : words.services.live;
  return words.services.coming.replace('{month}', monthNameAt(now, ready ?? now.period));
}
/** What a service came to at the last close. */
export function serviceHolds({ service, live }: BrokerageView['services'][number], { book, policy, ran }: Pick<BrokerageView, 'book' | 'policy' | 'ran'>): string {
  if (!live || !book) return '';
  const free = (ran ?? policy).free, figures = { sweep: short(book.sweep), insured: short(book.insured), options: clientsText(book.options), margin: short(book.margin), credit: short(book.credit), line: short(book.line), pledged: short(book.pledged), managed: short(book.managed), research: words.runs[free ? 'free' : 'paid'].replace('research', 'have it'), crypto: short(book.crypto), annuities: short(book.annuities) };
  return Object.entries(figures).reduce((text, [key, value]) => text.replace(`{${key}}`, value), words.services.holds[service]);
}

const POLICY = ['rate', 'free', 'ltv'] as const;
const NEEDS: Readonly<Record<(typeof POLICY)[number], Service>> = { rate: 'sweep', free: 'research', ltv: 'credit' };
const sideOf = ({ wealth }: BusinessTerms) => (wealth?.dealer ? 'dealer' : 'network');
const placeOf = (terms: BusinessTerms, key: (typeof POLICY)[number]) => `wealth.${sideOf(terms)}.brokerage.policy.${key}`;
/** An agreement with these terms of its services in it. */
const withPolicy = (terms: BusinessTerms, policy: BrokeragePolicy): BusinessTerms => POLICY.reduce((all, key) => withTerm(all, placeOf(terms, key), policy[key]), terms);
const usualPolicy = (): BrokeragePolicy => ({ rate: launchTerms.terms.brokerage.rate, free: false, ltv: launchTerms.terms.brokerage.ltv });

export interface PolicyForm {
  /** The agreement as it runs, with the draft in it: what the fields of a launch are drawn from. */
  readonly terms: BusinessTerms;
  readonly fields: readonly LaunchField[];
  readonly policy: BrokeragePolicy;
  readonly problems: Readonly<Record<string, string>>;
  /** Whether something in it is better than is usual, which nobody would sign (the owner's answer 9). */
  readonly beyond: boolean;
}
/** The terms of a program's services as they stand and as they are drafted, by the same fields and inside the same bounds as at a launch. A term of a service it does not offer is left out. */
export function policyForm(agreed: BusinessTerms, { policy, services }: Pick<BrokerageView, 'policy' | 'services'>, changes: Changes, now: number): PolicyForm {
  const start = withPolicy(agreed, policy), usual = withPolicy(agreed, usualPolicy()), problems: Record<string, string> = {}, offered = (service: Service) => services.some((one) => one.service === service);
  const fields = fieldsOf(start, usual).filter((field) => POLICY.some((key) => field.path === placeOf(agreed, key) && offered(NEEDS[key])));
  const next = { ...policy };
  for (const field of fields) {
    const key = POLICY.find((one) => field.path === placeOf(agreed, one)), change = changes[field.path];
    if (!key || change === undefined) continue;
    const read = field.kind === 'yesNo' ? { value: change } : readTerm(field, String(change), now);
    if ('problem' in read) problems[field.path] = read.problem;
    else Object.assign(next, { [key]: read.value });
  }
  const terms = withPolicy(agreed, next);
  return { terms, fields, policy: next, problems, beyond: beyondUsual(terms, usual).some((at) => fields.some((field) => field.path === at)) };
}
/** What the coming month would run on, where that is not what is drafted: a rule or a department head keeps it closer. */
export function runsText(drafted: BrokeragePolicy, runs: BrokeragePolicy, offered: readonly Service[]): string {
  const { runs: said } = words, has = (service: Service) => offered.includes(service);
  if (JSON.stringify(drafted) === JSON.stringify(runs)) return said.as;
  return `${said.closer}${[...(has('sweep') ? [said.rate.replace('{rate}', rate(runs.rate))] : []), ...(has('research') ? [said[runs.free ? 'free' : 'paid']] : []), ...(has('credit') ? [said.ltv.replace('{ltv}', share(runs.ltv))] : [])].join(', ')}.`;
}

/** Why the month's record of linked clients cannot be made; null where it can. */
export function recordBar({ linked }: Pick<BrokerageView, 'linked'>, now: MonthRef): string | null {
  const { linked: said } = words, { why, clients, holds, recorded } = linked;
  if (why !== null) return why === 'closing' ? said.closing : said.noSweep;
  if (recorded !== null) return said.recorded.replace('{month}', monthNameAt(now, now.period)).replace('{holds}', dollars(recorded));
  return clients <= 0 ? said.nobody : holds === null ? said.noBooks : null;
}
/** What the record would say, a sentence each, and what it does for the insurance of the sweep. */
export function recordTexts({ linked }: Pick<BrokerageView, 'linked'>): string[] {
  const { linked: said } = words, { cap } = bankConfig.brokerage, holds = linked.holds ?? 0, room = Math.max(0, cap - holds);
  return [
    said.clients.replace('{clients}', clientsText(linked.clients)), said.holds.replace('{holds}', dollars(holds)),
    room > 0 ? said.covered.replace('{room}', dollars(room)).replace('{cap}', dollars(cap)) : said.over.replace('{cap}', dollars(cap)),
    linked.used === null ? said.unproven : said.was.replace('{was}', dollars(linked.used)),
  ];
}

/** What the people of a launch cost and can do, and when each service it offers starts: a sentence each. */
export function wealthTeamTexts({ advisers, people, payroll, running, capacity, outside, services, oversight }: WealthTeam, network: boolean, dealer = false): string[] {
  const { launch } = words, unit = bankConfig.service.pools.wealth.unit * 100;
  const fill = (text: string) => text.replace('{advisers}', headsText(advisers, 'adviser')).replace('{support}', headsText(people - advisers, 'other', 'others')).replace('{payroll}', short(payroll));
  const starts = services.map(({ service, months }) => `${serviceName(service).replace(/^./, (first) => first.toLowerCase())} ${String(months)}`).join(', ');
  return [
    outside ? launch.outside : fill(network ? launch.program : launch.people), launch.running.replace('{running}', short(running)), launch.capacity.replace('{capacity}', clientsText(capacity)).replace('{unit}', dollars(unit)),
    ...(services.length > 0 ? [launch.starts.replace('{services}', starts), launch.oversight.replace('{oversight}', dollars(oversight)), launch.study] : network ? [launch.plain] : []), ...(dealer ? [launch.capital] : []),
  ];
}
/** The fields of a launch's services: a term that a service gives its meaning is left out until that service is in the agreement. */
export const serviceFields = (fields: readonly LaunchField[], terms: BusinessTerms): readonly LaunchField[] =>
  fields.filter((field) => { const key = POLICY.find((one) => field.path === placeOf(terms, one)); return isServiceField(field) && (!key || termAt(terms, `wealth.${sideOf(terms)}.brokerage.${NEEDS[key]}`) !== undefined); });
/** Whether a field of a launch is of the services beside plain trading: they stand by themselves. */
export const isServiceField = ({ path }: Pick<LaunchField, 'path'>): boolean => serviceAt(path) !== null || path.includes('.brokerage.policy.');
