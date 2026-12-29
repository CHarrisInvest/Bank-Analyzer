import { serviceRoutes } from './service';
import type { BusinessTerms } from './authority';
import type { BankConfig } from './bank';
import { figureAt } from './guidance';
import { companyKey, launchTerms } from './launch-terms';

export type LaunchRoute = BusinessTerms['route'];
const groupOf = (line: string) => {
  const group = launchTerms.groups.find((one) => one.lines.includes(line));
  if (!group) throw Error('No reference terms');
  return group;
};
/** The figure itself, or the one the config holds where the file names a place. */
function read(config: BankConfig, figure: number | string): number {
  const value = typeof figure === 'number' ? figure : figureAt(config, figure);
  if (value === undefined) throw Error('No figure at ' + figure);
  return value;
}

/**
 * What a way into a line usually costs and who comes with it, on the reference terms of `ui/launch-terms.json`: the one source of
 * "usual". Cents and months. The game proposes it, and the form of a launch lets nobody pay less or claim more. With `team`, for a
 * team of that size: what it signs for, is promised and brings with it grow with it. Null where the line has no such way.
 */
export function usualRoute(config: BankConfig, line: string, mode: LaunchRoute['mode'], team?: number): LaunchRoute | null {
  const { partner, own } = groupOf(line), { hired, bought } = launchTerms;
  if (mode === 'partner') {
    if (!partner) return null;
    // Its share of what customers spend is written in hundredths of a percent.
    const bankShare = line === 'agentCards' ? read(config, partner.share) / 10_000 : read(config, partner.share);
    return { mode, counterparty: companyKey(`${partner.name} 1`), bankShare, setupCents: read(config, partner.setup) };
  }
  if (mode === 'buy') return { mode, seller: companyKey(`${launchTerms.companies.seller ?? ''} 1`), priceCents: bought.price, incomingBookCents: bought.book, integrationCents: bought.integration, integrationRisk: bought.risk };
  if (!own) return null;
  const producers = team ?? read(config, own.producers);
  if (mode === 'build') return { mode, producers, rampMonths: read(config, own.ramp), platformCents: read(config, own.platform) * (own.each ? producers : 1) };
  const clients = producers * read(config, own.clients);
  return { mode, producers, rampMonths: hired.ramp, signingCents: producers * hired.signing, guaranteesCents: producers * hired.guarantee,
    portableClients: own.most === undefined ? clients : Math.min(clients, read(config, own.most)), disputeRisk: hired.dispute, attrition: hired.attrition };
}

/** The smallest team a line can open with: a desk that serves customers hires no fewer than its template asks for, whatever is signed. */
export function leastTeam(config: BankConfig, line: string): number {
  const pool = serviceRoutes[line];
  return line === 'trust' ? config.trust.team.minimum : pool ? config.service.pools[pool].minimum : 1;
}
