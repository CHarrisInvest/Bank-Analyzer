/**
 * The services an investment program or a broker-dealer may offer beside plain trading (12_business_lines.md §4.4 and §5; Stage 35,
 * E7 and E8), as parts of its agreement that are signed whole or left out. Nothing of them is the player's to bargain: how many
 * clients take one up is what is usual (`ui/add-ons.json`), and each may start as soon as the business does. Which is offered,
 * and from when, is the player's.
 */
import { addOnsUi } from '../add-ons-ui';
import type { BusinessTerms } from '../authority';
import { brokerageConfig, type BrokerageContract } from '../brokerage';
import { launchTerms } from '../launch-terms';
import { brokerProgram } from '../wealth';

export const BROKER_SERVICES = ['sweep', 'options', 'margin', 'credit', 'robo', 'research', 'crypto', 'annuity'] as const;
export type BrokerService = (typeof BROKER_SERVICES)[number];

const taken = { after: 0, adoption: addOnsUi.adoption, approved: true } as const;
/** Each as it is signed where the player changes nothing of it. */
const USUAL: { readonly [K in BrokerService]: NonNullable<BrokerageContract[K]> } = {
  sweep: { ...taken, records: true, agencyTitle: true, beneficialOwners: true, existing: 0 },
  options: { ...taken, suitable: true, principal: true },
  margin: { ...taken, after: brokerageConfig.lead, regT: true },
  credit: { ...taken, perfected: true, dailyMarks: true, nonPurpose: true },
  robo: { ...taken, registered: true },
  research: taken,
  crypto: { ...taken, outsideCustody: true, aml: true },
  annuity: { ...taken, licensed: true, suitable: true, arrangement: 'trail' },
};
const PLACE = /^wealth\.(dealer|network)\.brokerage\.([a-z]+)(?:\.|$)/;
/** The service a place in the terms is, or is part of ("wealth.network.brokerage.sweep.after"): null for any other place. */
export function serviceAt(path: string): { readonly service: BrokerService; readonly side: 'dealer' | 'network'; readonly whole: string } | null {
  const [, side, name] = PLACE.exec(path) ?? [], service = BROKER_SERVICES.find((one) => one === name);
  return service && (side === 'dealer' || side === 'network') ? { service, side, whole: `wealth.${side}.brokerage.${service}` } : null;
}
/** Whether these terms could have it. The bank lends against securities to the clients of its own program alone: no broker-dealer signs that. */
export const offersService = ({ wealth }: BusinessTerms, { service, side }: { readonly service: BrokerService; readonly side: 'dealer' | 'network' }): boolean => !!wealth?.[side] && !(side === 'dealer' && service === 'credit');

/**
 * The terms with a service put in, as it is usually signed, or left out. Margin brings the options it needs with it. Options left
 * out while margin stays make terms the schema refuses, and the form offers no such thing: margin is taken out first.
 */
export function withService(terms: BusinessTerms, path: string, on: boolean): BusinessTerms {
  const at = serviceAt(path), { wealth } = terms;
  if (!at || !wealth || !offersService(terms, at) || !!brokerProgram(wealth)?.[at.service] === on) return terms;
  const { service, side } = at, { rate, ltv } = launchTerms.terms.brokerage;
  const rest = Object.fromEntries(Object.entries(brokerProgram(wealth) ?? { policy: { rate, free: false, ltv }, supervised: true }).filter(([key]) => key !== service)) as BrokerageContract;
  const brokerage: BrokerageContract = on ? Object.assign(rest, { [service]: USUAL[service] }) : rest;
  if (on && service === 'margin') {
    const options = rest.options ?? USUAL.options;
    Object.assign(brokerage, { options, margin: { ...USUAL.margin, after: options.after + brokerageConfig.lead } });
  }
  if (side === 'dealer') return { ...terms, wealth: { ...wealth, ...(wealth.dealer ? { dealer: { ...wealth.dealer, brokerage } } : {}) } };
  if (!wealth.network) return terms;
  const network = { ...wealth.network };
  delete network.brokerage;
  // A program with no service left is a plain one, which has no terms of this kind. A broker-dealer always has them.
  return { ...terms, wealth: { ...wealth, network: BROKER_SERVICES.some((one) => brokerage[one]) ? { ...network, brokerage } : network } };
}
/** The terms proposed with the part that a place in them is of, as it is usually signed: a program has terms for its services only once it offers one. */
export function withPart(proposed: BusinessTerms, path: string): BusinessTerms {
  const at = serviceAt(path);
  if (at) return withService(proposed, at.whole, true);
  return path.startsWith('wealth.network.brokerage.') && !brokerProgram(proposed.wealth) ? withService(proposed, 'wealth.network.brokerage.sweep', true) : proposed;
}
/** The terms with margin moved to the first month it may follow options, where a change of theirs has overtaken it. */
export function followed(terms: BusinessTerms): BusinessTerms {
  const { wealth } = terms, program = brokerProgram(wealth), { options, margin } = program ?? {};
  if (!wealth || !program || !options || !margin || margin.after >= options.after + brokerageConfig.lead) return terms;
  const brokerage = { ...program, margin: { ...margin, after: options.after + brokerageConfig.lead } };
  return { ...terms, wealth: { ...wealth, ...(wealth.dealer ? { dealer: { ...wealth.dealer, brokerage } } : wealth.network ? { network: { ...wealth.network, brokerage } } : {}) } };
}
