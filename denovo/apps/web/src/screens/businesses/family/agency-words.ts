/** What the screens of the insurance agencies say (`ui/families/agency.json`; Stage 35, E8). Pure, so that each is tested. */
import { agencyUi, companyName, PREMIUM_FIGURES } from '@denovo/config';
import type { AgencyInsurer, AgencyTeam, AgencyView, MonthRef } from '@denovo/sim';
import { monthNameAt, share } from '../../../figures';
import type { FamilyFigure } from '../FamilyFigures';
import { dollars } from '../words';
import { clientsText, hadClients, headsText, short } from './clients-words';

const words = agencyUi;
const joined = (parts: readonly string[]): string => (parts.length < 2 ? parts.join('') : `${parts.slice(0, -1).join(', ')} and ${parts.at(-1) ?? ''}`);
/** Of an agency without a policy in force: before the first is sold, or after the last. */
export const noneText = ({ months }: Pick<AgencyView, 'months'>): string => (hadClients(months) ? words.gone : words.none);
export const productName = (product: AgencyView['products'][number]['product']): string => words.products[product];
export const insurerName = (name: string): string => (/^[a-z]/.test(name) ? companyName(name) : name);
export const classesText = (classes: readonly (keyof typeof words.classes)[]): string => joined(classes.map((one) => words.classes[one]));
export const apartText = ({ owed }: Pick<AgencyView, 'owed'>): string => words.apart.replace('{owed}', dollars(owed));

export function insurerText({ until, down }: AgencyInsurer, now: MonthRef): string {
  if (down) return words.insurers.down;
  return until === null ? words.insurers.standing : words.insurers[until <= now.period ? 'ended' : 'until'].replace('{month}', monthNameAt(now, until));
}
const OUT = ['expired', 'cancelled', 'handed'];
/** What moved the yearly premium, each line with its sign, so that they add up. */
export function premiumRows({ last, year }: NonNullable<AgencyView['flows']>): FamilyFigure[] {
  const signed = (flows: typeof last, key: (typeof PREMIUM_FIGURES)[number]) => short((OUT.includes(key) ? -1 : 1) * flows[key] || 0);
  return PREMIUM_FIGURES.filter((key) => key !== 'handed' || last.handed || year.handed).map((key) => ({ id: key, name: words.premium[key].name, how: words.premium[key].how, last: signed(last, key), year: signed(year, key), ...(key === 'ending' ? { sum: true } : {}) }));
}

type License = AgencyView['license'];
/** The words of a license with its dates in them. */
function filled(text: string, { classes, expires, filed, cost, evidence }: License, now: MonthRef): string {
  return text.replace('{classes}', classesText(classes)).replace('{expires}', monthNameAt(now, text === words.license.asks ? evidence.expires : expires)).replace('{cost}', cost > 0 ? dollars(cost * 100) : 'nothing')
    .replace('{month}', monthNameAt(now, filed?.due ?? now.period)).replace('{again}', monthNameAt(now, filed?.again ?? now.period));
}
/** Where its license stands, a sentence or two. */
export function licenseText(license: License, now: MonthRef, /** Whether the business has yet to be started again on a license just granted. */ stopped = false): string {
  const { license: said } = words, { filed, expires } = license, ran = expires <= now.period, waits = stopped && filed?.granted === true, latest = filed === null || !ran ? '' : filed.granted === null ? said.filed : filed.granted ? '' : said.refused;
  return [said.runs, ran ? said.ran : waits ? said.granted : '', latest].filter(Boolean).map((text) => filled(text, license, now)).join(' ');
}
export const licenseBar = (license: License, now: MonthRef): string | null => (license.why === null ? null : filled(words.license.bars[license.why], license, now));
/** What the filing asks for and costs, and when it is answered. */
export const licenseTexts = (license: License, months: number, now: MonthRef): string[] => [filled(words.license.asks, license, now), words.license.after.replace('{month}', monthNameAt(now, now.period + months))];

export const volumeText = ({ paid, least, largest }: AgencyView['volume']): string => words.volume[paid > 0 ? 'paid' : 'short'].replace('{least}', dollars(least)).replace('{largest}', short(largest));
export const scoreText = ({ now, start }: NonNullable<AgencyView['score']>): string => words.service[Math.round(now * 10) >= start * 10 ? 'good' : 'poor'].replace('{start}', String(start));
export const loansText = ({ tied, open }: NonNullable<AgencyView['loans']>): string => words.loans.replace('{tied}', String(tied)).replace('{open}', String(open));
export const placeText = ({ people, under }: NonNullable<AgencyView['place']>): string => words.place.replace('{people}', people.toLocaleString('en-US')).replace('{under}', under.toLocaleString('en-US'));

/** What the people of a launch cost and can do: a sentence each. */
export function agencyTeamTexts({ sellers, people, payroll, running, capacity, payout, rate }: AgencyTeam, tied: boolean): string[] {
  const { launch } = words;
  return [
    sellers === 0 ? launch.outside : launch.people.replace('{sellers}', headsText(sellers, 'person who sells', 'people who sell')).replace('{support}', headsText(people - sellers, 'other', 'others')).replace('{payroll}', short(payroll)).replace('{payout}', share(payout)),
    launch.running.replace('{running}', short(running)), launch.capacity.replace('{capacity}', short(capacity)), launch.rate.replace('{rate}', share(rate, 1)), launch.license, ...(tied ? [launch.tied] : []),
  ];
}
export const policiesText = clientsText;
