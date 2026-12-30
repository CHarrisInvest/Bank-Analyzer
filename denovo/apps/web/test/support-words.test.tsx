import { bankConfig } from '@denovo/config';
import { createEngine, marketRatesFromMacro, money, type DecisionPatch } from '@denovo/sim';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { HeldByContribution } from '../src/screens/corporate/Workspace';

/** What the page of a request for support says of a contribution signed beside it (review 1.3): only while an answer can still be given or changed. */
it('says that a signed contribution holds part of the support capacity while an answer can still be given or changed, and not after', () => {
  const $ = money.fromDollars, engine = createEngine(bankConfig, { checkInvariants: true });
  const s = engine.newGame({
    seed: 'APPLICATIONS-1', bankName: 'Test Bank', homeState: 'CA', countyDeposits: 50_000_000_000, commonStock: $(3_000_000), surplus: $(27_000_000), preOpeningCosts: $(1_500_000),
    rates: marketRatesFromMacro({ fedFundsEffective: 0.0363, interestOnReserves: 0.0365, sofr: 0.0363, primeRate: 0.0675, mortgage30y: 0.0649, treasury3m: 0.0381, treasury6m: 0.0387, treasury1y: 0.0391, treasury2y: 0.0411, treasury5y: 0.0421, treasury10y: 0.0447, treasury30y: 0.0495 }),
  });
  const sign = (patch: DecisionPatch) => { expect(engine.submitDecisions(s, patch)).toMatchObject({ ok: true }); }, play = (months: number) => engine.advance(s, { target: { months }, stopOn: [] });
  const said = () => renderToStaticMarkup(<HeldByContribution org={engine.organization(s)} />);
  const own = () => { sign({ instrument: { entity: 2, action: 'contribute', authorized: true, amount: $(300_000) } }); };
  sign({ filings: { bhc: true } });
  play(4);
  const price = engine.common(s).prices.find((one) => one.action === 'placement')?.quote?.price ?? 0;
  sign({ common: { authorized: true, action: 'placement', shares: 300_000, issuer: 2, price, minimum: 1, settle: s.meta.monthIndex + 2 } });
  play(12);
  expect(engine.organization(s).supervision?.request?.status).toBe('requested');
  expect(said()).toBe('');
  own();
  expect(said()).toContain('A contribution of $300,000.00 is signed and not yet paid. An answer may have what that and the company’s own bills leave of the support capacity.');
  // Signed for the month, the answer can still be changed or taken back.
  sign({ filings: { support: $(400_000) } });
  expect(said()).toContain('An answer may have what that');
  // With the Federal Reserve it is given: another contribution holds nothing of it.
  play(2);
  own();
  expect([engine.organization(s).contribution, engine.organization(s).responseLimit]).toEqual([$(300_000), null]);
  expect(said()).toBe('');
});
