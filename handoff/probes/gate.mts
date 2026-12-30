// The long part of the regression gate of the review of Phase 9 (the bounded part: packages/sim/test/order-gate*.test.ts).
// gate.mts TREE LINE MODE PART PARTS: TREE is the tree's denovo folder; LINE a line of business, "company" or "support";
// MODE own (every order of the business alone, and every pair of them), all (every ordered pair of orders), chains (random sets in random
// orders, PARTS of them at each point, from the seed PART) or walk (from the seed PART, random orders month after month for PARTS months).
export {};
const [, , tree = '', line = 'ria', mode = 'own', a = '0', b = '1'] = process.argv, part = Number(a), parts = Number(b);
const { group, life, asked, company, judge, fewest, sign, signed, FIRST } = await import(tree + '/packages/sim/test/order-gate.ts');
const { entries, settings } = await import(tree + '/packages/sim/test/order-table.ts');
const from = Date.now(), all = [...entries, ...settings];
let seed = part * 7919 + 17;
const random = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const mix = (xs: any[]) => { const out = [...xs]; for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; } return out; };
const GENERAL = new Set(['orders', 'advanceOrders', 'depositOrders', 'hedgeOrders', 'filings', 'instrument', 'common', 'rating', 'dividend', 'disclosure', 'loanActions', 'poolSales', 'partnerActions', 'participationOrders', 'approvals', 'offices', 'officeActions', 'headOfficeOrders', 'propertyActions', 'platformRefresh', 'creativeRefresh', 'allocation', 'budget']);
const own = (one: any) => !GENERAL.has(one.key.split('.')[0]) && entries.includes(one);
const points = line === 'support' ? [asked()] : line === 'company' ? company() : life(group(), line);
let judged = 0, taken = 0, bad = 0, k = 0;
const seen = new Set<string>();
async function ask(at: any, orders: any[]) {
  judged++;
  try {
    const { taken: took, wrong } = await judge(at, orders, true);
    taken += took.length;
    for (const one of took) seen.add(one.key);
    if (!wrong.length) return;
    bad++;
    const least = await fewest(at, took);
    console.log(`BAD ${line}, ${least.names} (month ${at.s.meta.monthIndex}): ${(least.wrong.length ? least.wrong : wrong).join('; ')}`);
  } catch (error) { bad++; console.log(`BAD ${line}, ${at.name}: ${orders.map((one) => one.key).join(' then ').slice(0, 200)}: ${String(error).slice(0, 300)}`); }
}
for (const at of points) {
  if (at.name === FIRST) continue;
  const open = all.filter((one) => signed(at, one) !== null);
  console.log(`PLAY ${line}, ${at.name}, month ${at.s.meta.monthIndex}: ${open.length} open, of the business ${open.filter(own).length}`);
  if (mode === 'chains') for (let n = 0; n < parts; n++) await ask(at, mix(open).slice(0, 2 + Math.floor(random() * (open.length - 1))));
  else if (mode === 'walk') {
    // A game that goes on: a few orders a month, whatever is open by then.
    const { engine } = at, s = structuredClone(at.s);
    for (let n = 0; n < parts && s.status === 'active'; n++) {
      const here = { ...at, name: `${at.name}, ${n} months of play from seed ${part}`, s }, some = mix(all).slice(0, 1 + Math.floor(random() * 25));
      await ask(here, some);
      const { last } = sign(here, some);
      if (last) Object.assign(s, last.s);
      try { engine.advance(s, { target: { months: 1 }, stopOn: [] }); } catch (error) { bad++; console.log(`BAD ${line}, ${here.name}: ${String(error).slice(0, 300)}`); break; }
    }
  } else {
    const some = mode === 'own' ? open.filter(own) : open.filter((one) => entries.includes(one));
    if (mode === 'own') for (const one of some) if (k++ % parts === part) await ask(at, [one]);
    for (const first of some) for (const second of some) {
      if (second === first || sign(at, [first, second]).taken.length < 2 || k++ % parts !== part) continue;
      await ask(at, [first, second]);
    }
  }
}
console.log(`PLAY ${line} ${mode} ${part} ${parts}: ${points.length} points, ${judged} sets of orders judged, ${taken} orders in them of ${seen.size} kinds, ${bad} BAD, ${Math.round((Date.now() - from) / 1000)} s`);
process.exit(bad ? 1 : 0);
