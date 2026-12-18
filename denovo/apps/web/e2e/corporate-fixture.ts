import { bankConfig, type Tier } from '@denovo/config';
import { createEngine, money } from '@denovo/sim';
import { fixtureAssets } from './support';

export async function corporateSave(kind: Tier | 'private' | 'group' = 'private') {
  const e = createEngine(bankConfig, { assets: await fixtureAssets(), checkInvariants: true });
  const s = e.newGame({
    seed: 'APPLICATIONS-1',
    bankName: 'Orchard Valley Community Bank',
    homeState: 'CA',
    countyDeposits: 2000000000,
    commonStock: money.fromDollars(10000000),
    surplus: money.fromDollars(kind === 'private' ? 20000000 : 230000000),
    preOpeningCosts: money.fromDollars(1500000),
  });
  if (kind === 'group' && !e.submitDecisions(s, { filings: { bhc: true } }).ok) throw Error('Formation refused');
  let beforeApplication = Buffer.alloc(0);
  for (let i = 0; i < 6; i++) {
    if (i === 3) beforeApplication = Buffer.from(e.save(s));
    if (
      i === 3 &&
      kind !== 'private' &&
      kind !== 'group' &&
      !e.submitDecisions(s, {
        common: { action: 'list', authorized: true, issuer: 1, tier: kind, price: 0, shares: 0, minimum: 0, settle: 5 },
      }).ok
    )
      throw Error('Listing refused');
    e.advanceMonth(s);
  }
  if (kind === 'group' ? !s.organization.parent : kind !== s.organization.listing)
    throw Error('Unexpected legal status ' + JSON.stringify(s.organization.cases) + s.organization.listing);
  return {
    beforeApplication,
    bytes: Buffer.from(e.save(s)),
    report: e.statements(s),
    plan: e.capitalPlanning(s, 12),
    stock: e.common(s),
  };
}
