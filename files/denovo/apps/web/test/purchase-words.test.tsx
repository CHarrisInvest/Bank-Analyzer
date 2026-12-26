import { authority, bankConfig, businessesUi, type BusinessCase } from '@denovo/config';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { companyBench, need } from '../../../packages/sim/bin/company-lines';
import { stormAssets } from '../../../packages/sim/bin/insurer-market';
import { stopOf } from '../src/business-words';
import { stateText } from '../src/screens/businesses/add-on-words';
import { LineDetail } from '../src/screens/businesses/LineDetail';
import { InsteadOf } from '../src/screens/businesses/StartBusiness';
import { answersOf, nextOf, stageOf, waitsOf } from '../src/screens/businesses/words';

/** A purchase, which no game completes, told alike wherever a business is shown (Stage 35): the bank owns nothing of it, has paid for its filing alone, and keeps the line closed until it withdraws it. */
const b = companyBench(bankConfig, true, stormAssets(0.02, 0.01)), { engine } = b;
const strong = b.opening(), month = strong.meta.monthIndex, now = { year: 2030, monthOfYear: 5, period: month };
const lines = authority.profiles.filter((p) => p.modes.includes('buy')).map((p) => [p.id] as const);
const textOf = (html: string) => html.replace(/<[^>]*>/g, ' ').replaceAll('&#x27;', '’').replace(/\s+/g, ' ').trim();
/** What only a business of the bank's could be, or a purchase that is completed. */
const NEVER = /[Ff]or sale|offered for sale|The bank has this business|until a buyer|which has not been paid|hires once|once it is set up|cost to start|has been stopped|is on its way|may open|[·→_{}]|undefined|null|NaN|\b[a-z]+[A-Z]\w*/;
function proposed(line: string, how: Partial<BusinessCase>) {
  const s = { ...strong }, { terms } = need(engine.launchProposal(strong, line, 'buy'));
  s.businesses = { ...s.businesses, next: 2, cases: [{ id: 1, terms, jurisdiction: s.setup.homeState, vote: false, signed: month - 9, consent: month - 1, filed: month - 9, earliest: month + 1, effective: null, reviews: [], extended: false, status: 'marketplace', pending: null, ...how }] };
  return s;
}

describe('an approved purchase in words', () => {
  it.each(lines)('is no business of the bank’s on its page, in the catalog, at the launch, among the add-ons, the agreements or the results: %s', (line) => {
    for (const status of ['marketplace', 'building', 'expired'] as const) {
      const s = proposed(line, { status }), view = engine.businesses(s), own = need(view.cases[0]), catalog = engine.businessCatalog(s), row = need(catalog.lines.find((one) => one.id === line));
      const says = stageOf(own).says, answers = answersOf(view, own);
      expect(says).toMatch(/ithdrawn the line is closed to the bank in every other way|ithdrawn, the line is closed to the bank in every other way/);
      expect(says).toContain('completed in this game');
      expect(answers.map(({ answer }) => answer).filter((answer) => answer === 'Yes')).toEqual([]);
      expect(need(answers.find(({ asks }) => asks === 'Funded')).why).toBe('Nothing is bought, and nothing but its filing is paid.');
      const detail = textOf(renderToStaticMarkup(<LineDetail profile={need(view.profiles.find((one) => one.id === line))} line={row} own={own} studies={[]} now={now} view={catalog} onBack={() => undefined} />)), start = textOf(renderToStaticMarkup(<InsteadOf own={own} line={row} now={now} />));
      for (const text of [detail, start]) for (const told of ['The bank has proposed to buy this business', says, 'Go to its page to withdraw it']) expect(text).toContain(told);
      const page = [stageOf(own).name, says, ...answers.map(({ why }) => why), ...waitsOf(view, own, month).map(({ what }) => what), nextOf(own, month)?.what ?? '', start].join(' ');
      expect(page).not.toMatch(NEVER);
      expect(detail).not.toMatch(/[Ff]or sale|The bank has this business/);
      // What stands in the way of every other way, and is mended by withdrawing it.
      const why = need(row.held).why;
      expect([row.open, row.ways.every((way) => way.bars.length > 0), why]).toEqual([false, true, 'The bank has proposed to buy this business, and no purchase is completed in this game. Withdraw that proposal first.']);
      expect(stopOf(why)).toMatchObject({ mend: 'Withdraw that proposal first, on its own page.', to: '#/play/businesses/active' });
      for (const step of engine.addonTrees(s).steps.filter((one) => one.lines.includes(line))) {
        expect([step.id, step.business, ['atWork', 'coming', 'stopped', 'leftOut'].includes(step.state)]).toEqual([step.id, null, false]);
        expect(stateText(step, now)).not.toMatch(NEVER);
      }
      const partners = engine.partnerships(s), health = engine.businessHealth(s, 'month');
      expect(partners.agreements.filter((one) => one.business === 1)).toEqual([]);
      expect(JSON.stringify(health)).not.toContain('"business":1');
      // It is ended by withdrawing it. Where its approval ran out the board may be asked to renew it, which brings it back here.
      const open = need(engine.ordersOpen(s, 1)).acts.filter((act) => act.why === null).map((act) => act.action);
      expect(status === 'expired' ? open.filter((act) => act !== 'renew') : open).toEqual(['cancel']);
    }
    const gone = need(engine.businessCatalog(proposed(line, { status: 'cancelled' })).lines.find((one) => one.id === line)), before = need(engine.businessCatalog(strong).lines.find((one) => one.id === line));
    expect([gone.held, gone.open]).toEqual([null, before.open]);
  });

  it('is played from its filing to its approval by the game, and its withdrawal opens the line again', () => {
    const s = engine.load(engine.save(strong)), { terms } = need(engine.launchProposal(s, 'agency', 'buy')), id = s.businesses.next;
    const asked = () => need(engine.businessCatalog(s).lines.find((one) => one.id === 'agency'));
    b.sign(s, { business: { action: 'launch', id, month, terms } });
    for (let i = 0; b.caseOf(s, id).status !== 'marketplace'; i++) {
      if (i > 12) throw new Error('never approved');
      if (b.caseOf(s, id).status === 'expired') b.sign(s, b.act(s, 'renew', id));
      b.play(s);
    }
    expect(stageOf(b.view(s, id)).name).toBe(businessesUi.stages.marketplace.name);
    expect(asked().open).toBe(false);
    b.sign(s, b.act(s, 'cancel', id));
    b.play(s);
    expect([b.caseOf(s, id).status, asked().open]).toEqual(['cancelled', true]);
  }, 60_000);
});
