import type {BusinessCase} from '@denovo/config';
import type {Catalog} from '../bank/catalog';
import type {GameState} from '../game/state';
import {communityValuation,overCurve} from './community-economics';
import {expected,isFund,unfit} from './community-funds';
import {agreement,bookOf,costOf,developmentHeld,fundRulesOf,holderOf,named,offersOf,staffOf,team,wanting,welfareCap,welfareCount} from './community';
import {committed,promised,share} from './community-book';

const SMALL = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
const inWords = (n: number) => SMALL[n] ?? String(n), percent = (n: number) => `${String(Math.round(1e4 * n) / 100)}%`;

/**
 * Catalog 37 as the player sees it: what is on offer, what is held, how much of the public welfare limit is used,
 * and how much must be out at work before the month's margin covers the desk.
 */
export function communityView(c: Catalog, s: GameState, b: BusinessCase) {
  const q = c.config.community, law = c.config.taxCredits, d = s.entityBooks?.communities?.find((x) => x.id === b.id), h = d?.history.at(-1), month = s.meta.monthIndex;
  const { route, part } = agreement(s, b.id), partner = route.mode === 'partner', holder = holderOf(b.terms.line), book = d ? bookOf(d) : [];
  const count = welfareCount(c, s, undefined, true), cap = welfareCap(c, s.bank.capital?.totalCapital ?? 0);
  // A month's costs over what a dollar of loans earns above money of the same term, after the losses expected and what the accounts charge over the curve, as the study counts it.
  const fixed = costOf(c, partner, d?.seats || staffOf(route), true, [], 'open').cost, [low, high] = q.loan.spread;
  const margin = (low + high) / 2 - q.loan.failure * q.loan.severity - overCurve(c, 'loan') - (partner ? q.service : 0);
  // Over the last twelve closes: what a dollar held paid, and what of it was lost.
  const year = (d?.history ?? []).slice(-12), stock = year.reduce((n, x) => n + x.stock, 0), of = (f: (x: (typeof year)[number]) => number) => stock ? (12 * year.reduce((n, x) => n + f(x), 0)) / stock : null;
  return {
    kpis: { held: committed(book), promised: promised(book), yield: of((x) => x.work.loanInterest + x.work.depositInterest), lossRate: of((x) => x.work.chargedOff + x.work.lost - x.work.recovered), toLimit: holder === 'parentSub' ? null : cap - count.total },
    // A corporation's bills, tax and draws over its cash: up to that, its owner's money is no new investment, and it is enough to start again.
    lacks: wanting(c, s, b.id, month),
    current: h, policy: d?.policy, expires: d?.expires, holdings: book.map((x) => ({ ...x, name: named({ kind: x.kind, offer: x.id }), unfunded: x.amount - x.funded })),
    held: committed(book), promised: promised(book), offers: (d ? offersOf(d) : []).map((x) => {
      const mine = share(q, x.amount, part), tax = fundRulesOf(c), at = s.meta.monthIndex;
      // Of a fund: what the bank's share should bring, and what is wrong with its paper if it is signed this month.
      return { ...x, part: mine, ...(x.fund && isFund(x.kind) ? { ...expected(q, tax, x.kind, x.fund, mine, at), fault: unfit(tax.credits, x.kind, x.fund.paper, at, tax.year) } : {}) };
    }),
    // The room for something signed now: the bank has its advance of the last month back before anything new settles.
    limit: { cap, ...count, room: Math.max(0, cap - welfareCount(c, s, undefined, false, true).total), share: q.limit, binds: holder !== 'parentSub', basis: 'Total capital at the last close. Counts loans, deposits, shares of tax credit funds and promises at what they are carried at before any allowance, and the bank’s money in its corporation once. Under the rules as they stand some of this may not count: check with counsel.' },
    developmentHeld: developmentHeld(s), team: team(q, partner, d?.seats ?? 0),
    breakEven: { monthlyCost: fixed, margin, balance: margin > 0 ? Math.ceil((fixed * 12) / margin) : null },
    valuation: communityValuation(c, s, b, d),
    guidance: 'Funds that lend in poor places ask for loans under a business borrower’s rate, and community banks for deposits a little under the Treasury’s. Each offer stands one month. Taking one is a promise: the money leaves at the end of the month, or in ' + inWords(Math.max(...q.loan.draws)) + ' draws, one every ' + inWords(q.loan.interval) + ' months, and no one buys it back early. ' +
      (holder === 'bank' ? 'Now and then a tax credit fund offers a share, which only you can sign for. Read its paper: without a good one it brings no credits. A housing fund pays its credits over ' + inWords(law.lihtc.years.length) + ' years from the month its homes are in service, a new markets fund on ' + inWords(law.nmtc.years.length) + ' yearly dates. They pay up to ' + percent(law.limit) + ' of the bank’s federal tax, and what is left is carried for ' + inWords(law.forward) + ' years, each with its year; until the bank’s own record supports it, it is reserved. The cost runs off in tax expense as the credits and losses come, so a yearly date takes a year’s cost at once while its credit may wait for tax to pay. If a fund fails its tests, credits already used are taken back; one failed building does not write a housing fund down, a new markets fund is lost whole. Credits for renewable energy are not on offer in this game. ' : '') +
      (holder === 'parentSub' ? 'This corporation is the holding company’s: it lends its own cash, and the bank’s limit of ' + percent(q.limit) + ' does not reach it. ' : 'What the bank and its own corporation hold, and what they have promised, may not pass ' + percent(q.limit) + ' of the bank’s capital and surplus. An order over it is refused. If capital falls later nothing is sold and what was promised is still paid. A bank may need its supervisor’s approval well before that, as recalled past 5%: the game does not ask for it, so check with counsel. ') +
      (holder === 'parentSub' ? '' : 'What is held counts first toward the community development the bank keeps up under the Community Reinvestment Act, and only the rest is paid for. The act’s service test reads the level you set there, so a level your holdings already pay for lifts that test at no cost. ') +
      'The board lets no single payment pass ' + Math.round(100 * c.config.governance.costLimit) + '% of what the owner is worth, so a corporation with more teams than its owner can carry may never catch up on its bills once it is behind. Keep its team to a size a few months of such payments would cover. ' +
      'The rates are low by design. ' + (margin > 0 ? 'At them, about $' + (Math.ceil((fixed * 12) / margin / 1e7) / 10).toFixed(1) + ' million of loans would cover the desk’s own costs. ' : 'At them no amount of lending covers the desk’s costs. ') +
      'Below any size nothing is locked.',
  };
}
