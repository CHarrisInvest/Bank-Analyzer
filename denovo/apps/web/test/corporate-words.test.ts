import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { corporateRecordsUi, homeUi } from '@denovo/config';
import type { ChangeEntry } from '@denovo/sim';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { companyText, eventText, refusalReason } from '../src/business-words';
import { corporateSays } from '../src/corporate-words';
import { companyLines, minuteText } from '../src/home-words';
import { changeLine } from '../src/labels';
import { faultOf } from './news-faults';

/** Nothing the engine writes of the company, its board, its stock and its debt reaches a page as it was written (STATUS item 140). */
const SIM = resolve(import.meta.dirname, '../../../packages/sim/src');
/** Where it writes them: its folders for the company and the board, and the steps of the month that tell of them. */
const FILES = [
  ...['corporate', 'governance'].flatMap((dir) => readdirSync(resolve(SIM, dir)).filter((file) => file.endsWith('.ts') && !/validation/.test(file)).map((file) => `${dir}/${file}`)),
  'game/month/governance.ts', 'game/month/organization.ts',
];
/** Text there that is no sentence for the player: lines and names of the regulators' forms, grades and levels of rules, a fault of a save, and what the lists of the businesses tell already. */
const NOT_SAID = /^ ?(?:\d+\.[a-z].*|I{2,3}|IV|HI|RI|RC|NR|[A-D]{3}[+-]?|Inconsistent listing, float or reporting cost|Mortgage servicing assets|Parent review required|Parent restricted|FHC powers require capital, management and CRA clearance)$/;
/** An example of each sentence with something in it that changes, and what the player reads. */
const EXAMPLES: readonly (readonly [sentence: string, says: string])[] = [
  ['The Federal Reserve requests bank capital support. Respond by month 14.', 'The Federal Reserve calls on the holding company to put capital into the bank. Answer it by September 2027.'],
  ['Source of strength response denied.', 'The support you signed for was refused: the holding company has too little to give.'],
  ['File a parent remediation plan. Cure by month 17.', 'The holding company falls short of what its supervisor asks. It is to be put right by December 2027.'],
  ['Restore capital and management eligibility within 6 months.', 'A bank of the group no longer meets what a financial holding company must. Bring its capital and its rating for management back within 6 months.'],
  ['Financial holding company status took effect on day 31.', 'The holding company is a financial holding company from now on.'],
  ['Board limit exceeded: credit', 'More loans are behind on their payments than the board’s limit allows.'],
  ['Board limit exceeded: concentration', 'Loans for commercial property or construction have passed the board’s limit.'],
  ['How will management restore irr compliance?', 'The board asks how you will bring this back inside its limits: interest-rate risk.'],
  ['Dividend omitted: No positive earnings or rounded payout', 'A dividend was not declared. There were no earnings to pay it from, or it came to less than a cent a share.'],
  ['Dividend denied: Bank targets, Conservation allowance', 'A dividend was refused. The bank’s capital is, or would be, under its own targets. It is more than the capital buffer lets the company pay out.'],
  // A reason that holds a comma of its own, in the middle of a list.
  ['Dividend arrears: Bank liquidity, Issuer, market, cash or concentration, Prior claims', 'A dividend is past its date and not paid. The bank’s liquid assets are under what its supervisor asks. The note could not be traded: the bank that issued it, the market, the cash or the limit on such notes stood in the way. Debt, preferred stock and bills come first, and leave too little cash.'],
  ['ipo settled. 1200000 shares • ownership limitation applies', 'The order “First public offering” was carried out. 1,200,000 shares. The change of owners limits how much of older tax losses may be used.'],
  ['atm settled. 5000 shares • board stopped remaining purchases or sales', 'The order “Sales in the market over time” was carried out. 5,000 shares. The board stopped the rest.'],
  ['uplist failed. No regulatory clearance', 'The order “A higher listing” came to nothing. Its regulator did not clear it.'],
  ['market • Restricted period', 'The order “Purchases in the market”: The company may not trade in its own shares just now.'],
  ['Set settlement 2 to 12 months from now.', 'It settles 2 to 12 months from now: choose a month between.'],
  ['otc • SEC nonaccelerated', 'The stock trades over the counter. The company reports to the SEC as a smaller filer.'],
  // The month it is listed there is no price yet to measure a filer by.
  ['national • SEC unmeasured', 'The stock trades on a national exchange. The company reports to the SEC. How large a filer it is goes by the price of its shares, and there is none to go by now.'],
  ['national • SEC large • restore equity by month 20', 'The stock trades on a national exchange. The company reports to the SEC as a large accelerated filer. Its equity is under what the listing asks, and is to be back by March 2028.'],
  ['Instrument 12. Contract reset to 6.125%.', 'Debt, preferred stock and notes: A rate that is reset every few years is now 6.13%.'],
  ['Instrument 3. Issuer downgraded to BB+', 'Debt, preferred stock and notes: The bank that issued a note the bank holds is now rated BB+.'],
  ['Instrument 3. issue settled. Non-objection and settlement', 'Debt, preferred stock and notes: The order “Issue” was carried out.'],
  ['Instrument 3. draw denied. Line unavailable', 'Debt, preferred stock and notes: The order “Draw the line” was refused. The credit line cannot be drawn for that much now.'],
  ['Arbor & Vale Ratings bank BBB to BBB-, negative, on watch', 'Arbor & Vale Ratings rates the bank BBB-, after BBB. The outlook is negative. It is on watch for a change.'],
  ['Arbor & Vale Ratings parent BB to BB, stable', 'Arbor & Vale Ratings keeps the holding company at BB. The outlook is stable.'],
  ['Arbor & Vale Ratings withdrew parent coverage.', 'Arbor & Vale Ratings no longer rates the holding company.'],
  ['Shareholder campaign seeks cost review. Board response requested.', 'Shareholders are campaigning for a review of costs. They ask the board for an answer.'],
  ['Quarterly EPS 41.27 cents. No prior consensus.', 'The quarter earned $0.41 a share. Nobody had forecast it.'],
  ['Quarterly EPS -12.50 cents. Gap -3.10 cents.', 'The quarter lost $0.13 a share. That is $0.03 worse than was forecast.'],
  // What is shown as nothing is told as no difference, and as neither earned nor lost.
  ['Quarterly EPS 5.02 cents. Gap 0.04 cents.', 'The quarter earned $0.05 a share. That is about what was forecast.'],
  ['Quarterly EPS 5.02 cents. Gap -0.49 cents.', 'The quarter earned $0.05 a share. That is about what was forecast.'],
  ['Quarterly EPS 5.02 cents. Gap 0.50 cents.', 'The quarter earned $0.05 a share. That is $0.01 better than was forecast.'],
  ['Quarterly EPS 5.02 cents. Gap -0.00 cents.', 'The quarter earned $0.05 a share. That is what was forecast.'],
  ['Quarterly EPS -0.31 cents. Gap -0.70 cents.', 'The quarter came to $0.00 a share. That is $0.01 worse than was forecast.'],
  ['Management guidance • revise', 'The guidance for the year was revised.'],
  ['Research coverage • 1', '1 analyst follows the stock.'],
  ['Index membership • none', 'The stock is in no index now.'],
  ['Ordinary dividend • cut', 'The regular dividend was cut.'],
];

const literals = FILES.flatMap((file) => {
  const source = ts.createSourceFile(file, readFileSync(resolve(SIM, file), 'utf8'), ts.ScriptTarget.Latest, true), found: { readonly at: string; readonly text: string }[] = [];
  const visit = (node: ts.Node): void => {
    // What the engine stops with, imports and types are no words of the game.
    if (ts.isThrowStatement(node) || ts.isImportDeclaration(node) || ts.isTypeNode(node) || (ts.isNewExpression(node) && node.expression.getText().endsWith('Error')) || (ts.isCallExpression(node) && node.expression.getText() === 'Error')) return;
    if (ts.isStringLiteralLike(node) && /[A-Za-z]{2}/.test(node.text) && (/ /.test(node.text.trim()) || /^[A-Z]/.test(node.text) || / • /.test(node.text))) found.push({ at: `${file}:${String(source.getLineAndCharacterOfPosition(node.getStart()).line + 1)}`, text: node.text });
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
});

describe('what the engine writes of the company', () => {
  const told = [...corporateRecordsUi.reasons.map(({ code }) => code), ...homeUi.board.reasons.map(({ code }) => code), ...Object.keys(corporateRecordsUi.codes), ...EXAMPLES.map(([sentence]) => sentence)];
  it('has words of the player’s for every sentence in its code', () => {
    // The code is read: some two hundred pieces of text, in the files of the company, the board and their steps of the month.
    expect(literals.length).toBeGreaterThan(170);
    expect(literals.filter(({ text }) => !NOT_SAID.test(text) && !told.some((one) => one === text || one.includes(text.trim()) || one.includes(text))).map(({ at, text }) => `${at} "${text}"`)).toEqual([]);
  });
  it('has none for a reason the engine never gives', () => {
    const all = literals.map(({ text }) => text.trim()).concat('Board consent for state entry lapsed before commitment.', 'Charter consent expired or withdrawn.');
    // One put together from two pieces has both of them.
    expect(corporateRecordsUi.reasons.map(({ code }) => code).filter((code) => !all.includes(code) && !all.some((one) => one !== '' && code.startsWith(one) && all.includes(code.slice(one.length).replace(/\.$/, '').trim())) && !all.some((one) => one !== '' && code.startsWith(one) && all.includes(code.slice(one.length).trim())))).toEqual([]);
  });
  it('says each as a sentence of its own, and never as it was written', () => {
    for (const { code, says } of corporateRecordsUi.reasons) {
      expect.soft(companyText(code)).toBe(says);
      expect.soft([code, faultOf(says)]).toEqual([code, null]);
      expect.soft(says).toMatch(/^[A-Z]/);
      expect.soft(says.toLowerCase()).not.toContain(code.toLowerCase().replace(/\.$/, ''));
    }
  });
  it.each(EXAMPLES)('tells what is in it: %s', (sentence, says) => {
    expect(eventText(sentence)).toBe(says);
    expect(faultOf(says)).toBeNull();
  });
  it('tells every key of its sentences', () => {
    const { words } = corporateRecordsUi, keys: readonly (readonly [string, (key: string) => string])[] = [
      ['demands', (key) => `Shareholder campaign seeks ${key}. Board response requested.`], ['guidance', (key) => `Management guidance • ${key}`], ['dividend', (key) => `Ordinary dividend • ${key}`], ['limits', (key) => `Board limit exceeded: ${key}`],
      ['refused', (key) => `Dividend ${key}: Prior claims`], ['support', (key) => `Source of strength response ${key}.`], ['listings', (key) => `${key} • SEC none`], ['filers', (key) => `otc • SEC ${key}`],
    ];
    for (const [list, sentence] of keys) for (const key of Object.keys(words[list as keyof typeof words])) expect.soft(corporateSays(sentence(key)), `${list} ${key}`).not.toBeNull();
  });
  it('leaves what it does not know as it stands, with its first letter and its stop', () => {
    expect(corporateSays('something quite new')).toBeNull();
    expect(companyText('something quite new')).toBe('Something quite new.');
    expect(corporateSays('Prior claims, something quite new')).toBeNull();
  });
});

describe('the same on every screen', () => {
  it('in the refusal of an order, the minutes of the board and Home’s lines of the company', () => {
    expect(refusalReason([{ control: 'common.action', code: 'notAllowed', reason: 'Tender outside premium band' }])).toBe('The price lies outside the premium a tender offer may pay.');
    expect(minuteText({ kind: 'dividendPolicy', decision: 'counter', reason: 'Reduce exposure and resubmit', accepted: false, withdrawn: false })).toMatch(/It is too much at once\. Ask for less\.$/);
    const none = { mandates: [], decisions: [], ratings: [], commonOutcomes: [], financeOutcomes: [], pending: [], financing: [], support: null }, now = { period: 9, year: 2027, monthOfYear: 4 };
    const lines = companyLines({ ...none, events: [{ month: 8, amount: 120_000, entity: 1, status: 'denied', reason: 'Bank targets' }] } as unknown as Parameters<typeof companyLines>[0], now);
    expect(lines.map(({ says }) => says)).toEqual([expect.stringMatching(/was denied\. The bank’s capital is, or would be, under its own targets\.$/)]);
  });
  it('in the month’s change list: what the board agreed to, an order for debt and a rating asked for', () => {
    const line = (control: string, to: string) => { const { what, to: now } = changeLine({ month: 3, area: 'corporate', mode: 'manual', kind: 'action', control, to, unit: 'text' } as ChangeEntry, (id) => id, () => ''); return [what, now]; };
    expect(line('board.raise', '{"action":"ipo","shares":100}')).toEqual(['The board: raising money', 'Agreed to']);
    expect(line('instrument', 'contribute')).toEqual(['Order for debt or preferred stock', 'Capital into the bank']);
    expect(line('rating.1', 'request')).toEqual(['Bank rating coverage', 'Rating asked for']);
  });
});
