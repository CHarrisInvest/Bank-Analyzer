import { readFileSync } from 'node:fs';
import { bankConfig, businessCatalogUi, businessesUi } from '@denovo/config';
import { MEASURES, type GameState, type LineCatalog } from '@denovo/sim';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { companyBench, need } from '../../../packages/sim/bin/company-lines';
import { stormAssets } from '../../../packages/sim/bin/insurer-market';
import { setup } from '../../../packages/sim/bin/servicing';
import { stopOf } from '../src/business-words';
import { ALL, NO_FILTERS, notOffered, permitsOf, reviewsOf, shownLines, sizeText, stopsOf, volumeText } from '../src/screens/businesses/catalog-words';
import { LineDetail } from '../src/screens/businesses/LineDetail';
import { lineName } from '../src/screens/businesses/words';
import { SECTIONS } from '../src/sections';

const b = companyBench(bankConfig, true, stormAssets(0.02, 0.01));
const strong = b.opening();
const { profiles } = b.engine.businesses(strong);
const now = { year: 2029, monthOfYear: 5, period: strong.meta.monthIndex };
const pages = SECTIONS.flatMap((section) => section.tabs.map((tab) => tab.to));
const read = (s: GameState, id: string, view: LineCatalog = b.engine.businessCatalog(s)) => {
  const markup = renderToStaticMarkup(
    <LineDetail view={view} profile={need(profiles.find((p) => p.id === id))} line={need(view.lines.find((line) => line.id === id))} own={undefined} studies={b.engine.businessStudies(s, id)} now={now} onBack={() => undefined} />,
  );
  return { links: [...markup.matchAll(/href="#([^"]+)"/g)].map((match) => match[1] ?? ''), text: markup.replace(/<[^>]*>/g, ' ').replaceAll('&#x27;', '’').replace(/\s+/g, ' ') };
};
const plain = (text: string) => expect(text).not.toMatch(/[·→_{}]|undefined|null|NaN|\bpca\b|\bcents\b|\b[a-z]+[A-Z]\w*|NDFI|\block\b|explicit/);

describe('a line of the catalog in full', () => {
  const view = b.engine.businessCatalog(strong);
  it.each(profiles.map((p) => p.id))('reads in plain words, open or closed: %s', (id) => {
    const { text, links } = read(strong, id, view);
    plain(text);
    const line = need(view.lines.find((one) => one.id === id)), profile = need(profiles.find((p) => p.id === id));
    expect(text).toContain(lineName(id));
    expect(text).toContain(line.open ? 'Open to the bank now.' : 'Closed to the bank now.');
    expect(text).toContain(businessesUi.owners[profile.entity].name);
    expect(text).toMatch(/Advised size: /);
    expect(text).toMatch(/locks nothing/);
    expect(text).toMatch(/Covers its costs at/);
    // Every way it has, and a reason for each it has not.
    for (const mode of ['partner', 'build', 'liftout', 'buy'] as const) expect(text.includes(`${businessesUi.routes[mode]} (not offered)`)).toBe(!profile.modes.includes(mode));
    for (const { says } of notOffered(profile)) expect(text).toContain(says.replaceAll('&', '&amp;'));
    for (const stop of stopsOf(line.bars)) expect(text).toContain(stop.says);
    expect(line.open ? [] : stopsOf(line.bars).map((stop) => stop.says)).not.toContain(businessesUi.unknownBar);
    // Each way that is open can be started, and no other: every other link leads to a page of the rail.
    const starts = links.filter((link) => link.startsWith('/play/businesses/start/'));
    expect(starts).toEqual(line.ways.filter((way) => way.open).map((way) => `/play/businesses/start/${id}?way=${way.mode}`));
    for (const link of links.filter((one) => !starts.includes(one))) expect(pages).toContain(link.split('?')[0]);
  });

  it('says of a first day that the bank must close a month, and form the company an owner needs', () => {
    const first = b.engine.newGame(Object.fromEntries(Object.entries(setup).filter(([key]) => key !== 'rates')) as unknown as typeof setup);
    const { text, links } = read(first, 'ria');
    plain(text);
    expect(text).toContain('Closed to the bank now. Each of these must be mended first.');
    expect(text).toContain('Play the month: capital is measured as it closes.');
    expect(links).toContain('/play/corporate/structure');
  });

  it('leads from a service to the line it waits for', () => {
    const { text, links } = read(strong, 'lockbox');
    expect(text).toContain('It needs Treasury management at work first. Start that line first, and wait until it is at work.');
    expect(links).toContain('/play/businesses/catalog?line=treasury');
  });
});

describe('what stops a launch', () => {
  // Read from the engine's code, so that a new bar with no way to mend it fails here.
  const source = (path: string) => readFileSync(new URL(`../../../packages/sim/src/${path}`, import.meta.url), 'utf8');
  const taken = (path: string, name: string) => {
    const text = source(path), from = text.indexOf(name);
    expect(from, name).toBeGreaterThan(0);
    return text.slice(from, text.indexOf('\n}', from));
  };
  const found = [
    ...[taken('businesses/powers.ts', 'export function powers('), taken('businesses/agency.ts', 'export function agencyBars('), taken('businesses/mortgage.ts', 'export function issuerBars('), taken('corporate/organization.ts', 'export function subsidiaryBar(')].flatMap((body) => [...body.matchAll(/(?:push\(|return )'([^']+)'/g)].map((match) => match[1] ?? '')),
    'FHC powers require capital, management and CRA clearance', 'National charter and capital, management and CRA clearance required', 'National small-place power not evidenced by opening county proxy',
    'pca', 'formal', 'consent', 'Title license missing or expired', 'Insurance license missing or expired', 'No loan to insure',
    'Restore capital, cash or board confidence before expanding', 'Risk exceeds mandate', 'No valid player mandate or positive capital', 'No majority of outstanding common',
  ].filter((bar) => bar !== 'Requires active ');
  it.each([...new Set(found)])('has words and a way to mend it: %s', (bar) => {
    // An appointment is interrupted only once it has begun.
    if (bar === 'Appointment interrupted') return;
    const stop = stopOf(bar);
    expect(stop.says).not.toBe(businessesUi.unknownBar);
    expect(stop.mend, bar).toBeTruthy();
    if (stop.to) expect(pages).toContain(stop.to.slice(1));
  });
  it('found the bars where the engine gives them', () => expect(found.length).toBeGreaterThan(22));
});

describe('the words round the figures', () => {
  const view = b.engine.businessCatalog(strong);
  it('has a word for everything a study counts', () => {
    expect(Object.keys(businessCatalogUi.measures).sort()).toEqual([...MEASURES].sort());
    expect(volumeText('ledCredits', { count: 1200, cents: 3_231_000_000 })).toEqual(['1,200', '$32.3M']);
    // Clients' assets are told in dollars, not in the units the study counts.
    expect(volumeText('clientAssets', { count: 62, cents: 1_550_000_000 })).toEqual(['$15.5M']);
  });
  it('names each license by what it allows', () => {
    const line = (id: string) => need(view.lines.find((one) => one.id === id));
    expect(permitsOf(line('muniDealer'))).toEqual(['Registration as a municipal securities dealer']);
    expect(permitsOf(line('treasury'))).toEqual([]);
    // At the prices of the month it would be filed in, rounded once (review 3.6).
    const at = (dollars: number) => Math.round(dollars * 100 * (1 + bankConfig.opex.annualGrowth) ** (strong.meta.monthIndex / 12)), plan = at(25_000), all = at(30_000);
    expect(reviewsOf(line('brokerDealer')).map((review) => [review.months, review.cost])).toEqual([[2, plan], [2, 0], [3, 0], [6, all - plan]]);
  });
  it('sets the bank beside the advice, which locks nothing', () => {
    expect(sizeText('abl', view)).toMatchObject({ below: true, says: '$2 billion of assets.' });
    expect(sizeText('abl', { assets: 200_000_000_000 })).toMatchObject({ below: false });
    expect(sizeText('networking', view).stands).toBe('This is advice. It locks nothing.');
  });
  it('filters by family, owner and what is open now', () => {
    const count = (filters: Partial<typeof NO_FILTERS>) => shownLines(view, profiles, { ...NO_FILTERS, ...filters }).flatMap((family) => family.lines);
    expect(count({})).toHaveLength(60);
    expect(count({ family: 'trust', owner: ALL })).toEqual(['trust', 'estate', 'custody', 'institutional', 'retirement', 'collective']);
    expect(count({ owner: 'financial_sub' })).toEqual(['advisory']);
    expect(count({ family: 'trust', openOnly: true })).toEqual(['trust']);
    expect(count({ family: 'trust', owner: 'fhc_sub' })).toEqual([]);
  });
  it('leads from what the bank does already to screens that are there', () => {
    expect(businessCatalogUi.books).toHaveLength(8);
    for (const { to } of businessCatalogUi.books) expect(pages).toContain(to);
  });
});
