import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { authority, businessesUi, DECISION_AREAS } from '@denovo/config';
import type { Alert, ChangeEntry, ValidationResult } from '@denovo/sim';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { businessChange, eventText, isBusinessChange, plain, refusalReason } from '../src/business-words';
import { alertText, changeLine, refusalText } from '../src/labels';
import { CHANGES, SAMPLES } from './business-sentences';

/** Nothing of the engine's in what the player reads: no raw cents, number of a business, key, code, arrow or joined phrase. */
const readable = (text: string) => {
  expect(text).not.toMatch(/[→_{}#·]|undefined|NaN|\bnull\b|\bcents\b|\b[a-z]+[A-Z]\w*|\b(?:NDFI|ABL|SBA|PLP)\b|explicit|\d{6,}|\.\.| {2}| \.|\bpca\b/);
  expect(text).toMatch(/^[A-Z0-9$−]/);
};

/** Every place the engine's businesses write a sentence, with the words it is made of: what stands in the code, whichever way its conditions go. */
const DIR = resolve(import.meta.dirname, '../../../packages/sim/src/businesses');
const sources = readdirSync(DIR)
  .filter((file) => file.endsWith('.ts'))
  .map((file) => ts.createSourceFile(file, readFileSync(resolve(DIR, file), 'utf8'), ts.ScriptTarget.Latest, true));
const COMPARES = new Set([ts.SyntaxKind.EqualsEqualsEqualsToken, ts.SyntaxKind.ExclamationEqualsEqualsToken, ts.SyntaxKind.LessThanToken, ts.SyntaxKind.GreaterThanToken]);
/** What a name stands for, where it is declared in a block around its use. */
function declared(name: string, at: ts.Node): ts.Expression | undefined {
  for (let scope: ts.Node | undefined = at; scope; scope = scope.parent) {
    if (!ts.isBlock(scope) && !ts.isSourceFile(scope)) continue;
    for (const statement of scope.statements) if (ts.isVariableStatement(statement)) for (const one of statement.declarationList.declarations) if (ts.isIdentifier(one.name) && one.name.text === name && one.initializer) return one.initializer;
  }
  return undefined;
}
/** Calls that look something up: their arguments are no words of the sentence. */
const LOOKS_UP = new Set(['includes', 'find', 'findLast', 'join', 'findIndex', 'some', 'every', 'filter']);
function literals(node: ts.Node, words: string[], depth = 0): string[] {
  const go = (next: ts.Node, deeper = 0) => literals(next, words, depth + deeper);
  if (depth > 6) return words;
  if (ts.isStringLiteralLike(node)) words.push(node.text);
  else if (ts.isBinaryExpression(node) && COMPARES.has(node.operatorToken.kind)) return words;
  else if (ts.isConditionalExpression(node)) [node.whenTrue, node.whenFalse].forEach((part) => go(part));
  // A word looked up in a table is one of the table's. A field of a record is a figure or a word of its own.
  else if (ts.isElementAccessExpression(node)) go(node.expression, 1);
  else if (ts.isPropertyAccessExpression(node)) return words;
  else if (ts.isPropertyAssignment(node)) go(node.initializer);
  else if (ts.isIdentifier(node)) {
    const value = declared(node.text, node.parent);
    if (value && !ts.isArrowFunction(value) && !ts.isCallExpression(value)) go(value, 1);
  } else if (ts.isCallExpression(node)) {
    const method = ts.isPropertyAccessExpression(node.expression) ? node.expression.name.text : '';
    if (ts.isPropertyAccessExpression(node.expression) && method !== 'toFixed') go(node.expression.expression);
    if (!LOOKS_UP.has(method)) node.arguments.forEach((part) => go(part));
  } else ts.forEachChild(node, (child) => void go(child));
  return words;
}
interface Site {
  readonly at: string;
  readonly words: readonly string[];
}
function sites(): { readonly sentences: Site[]; readonly controls: Site[]; readonly refusals: Site[] } {
  const sentences: Site[] = [];
  const controls: Site[] = [];
  const refusals: Site[] = [];
  /** The functions that answer an order for a company's money with their reason, or with none. */
  const ANSWERS = new Set(['attempt', 'apply', 'capitalBar', 'titleOrderBar', 'servicesOrderBar']);
  for (const source of sources) {
    const note = (list: Site[], node: ts.Node) => list.push({ at: `${source.fileName}:${source.getLineAndCharacterOfPosition(node.getStart()).line + 1}`, words: literals(node, []).filter((word) => /[A-Za-z]{2}/.test(word)) });
    const visit = (node: ts.Node, inside: string): void => {
      const name = ts.isFunctionDeclaration(node) ? (node.name?.text ?? inside) : inside;
      if (ts.isReturnStatement(node) && node.expression && ANSWERS.has(name)) note(refusals, node.expression);
      if (ts.isCallExpression(node)) {
        const called = node.expression.getText();
        const [, , third] = node.arguments;
        if (called === 'log' && third) note(sentences, third);
        if (called === 'change' && node.arguments.length === 4 && third) note(sentences, third);
        if (/(events|changes|alerts)\.push$/.test(called))
          for (const pushed of node.arguments)
            if (ts.isObjectLiteralExpression(pushed))
              for (const field of pushed.properties) {
                if (!ts.isPropertyAssignment(field) && !ts.isShorthandPropertyAssignment(field)) continue;
                const value = ts.isPropertyAssignment(field) ? field.initializer : field.name;
                if (['message', 'to', 'policy'].includes(field.name.getText())) note(sentences, value);
                if (field.name.getText() === 'control') note(controls, value);
              }
      }
      ts.forEachChild(node, (child) => visit(child, name));
    };
    visit(source, '');
  }
  return { sentences, controls, refusals };
}
const found = sites();

describe('what the engine writes of a business', () => {
  it('has an example of every sentence in its code', () => {
    // The code is read: a hundred places and more, in the files of some thirty families.
    expect(found.sentences.length).toBeGreaterThan(110);
    const all = [...SAMPLES, ...CHANGES.map(([, to]) => to)].join('\n');
    const missing = found.sentences.flatMap(({ at, words }) => words.filter((word) => !all.includes(word)).map((word) => `${at} "${word}"`));
    expect(missing).toEqual([]);
  });

  it.each(SAMPLES.map((sentence) => [sentence] as const))('reads in plain words: %s', (sentence) => {
    const text = eventText(sentence);
    // A desk's reason alone, or how a processor opens its month, is a line of the change list and is read there.
    if (!/^(Hiring|Open to clients.*)$/.test(sentence)) readable(text);
    expect(text).not.toContain(businessesUi.unknownBar);
  });

  it('says what happened, with the business by name, money in dollars and months by name', () => {
    expect(eventText('treasury #1 authority effective')).toBe('Treasury management: It is allowed to work. It opens once its owner pays for setting it up.');
    // Clients' opinion is a score of 100, as its page has it, and no share.
    expect(eventText('Wealth 80.00 mandates, score 58.67, fees 4500000 cents')).toBe('Wealth management: 80 clients, $45.0K of fees. What clients think of it stands at 58.7 of 100.');
    expect(eventText('swapOffice #3 capitalize 123456789 cents settled')).toBe('Swap company of the bank: $1.23M of capital from its owner: paid.');
    expect(eventText('swapOffice #3 commit 1000000 cents Unfunded commitment')).toBe('Swap company of the bank: $10.0K to set it up: not paid. The company has too little cash of its own. Its owner is to put more in first.');
    expect(eventText('agency #3 suspended. FHC powers require capital, management and CRA clearance, No appointed carrier')).toBe(
      'Full insurance agency: It is stopped and takes nothing new. It needs a financial holding company in good standing: well capitalized, well managed and with a satisfactory community record. No insurer has appointed it to sell its policies.',
    );
    expect(eventText('title #8 License filed in NV, review due 0')).toBe('Title agency: A license is filed for in NV. The answer is due in July 2026.');
    expect(eventText('title #8 License in NV granted, to month 30')).toBe('Title agency: The license in NV is granted. It runs to January 2029.');
    expect(eventText('muniDealer #1 Closed 2 issues for 300000000 cents, fee 2000000, kept 50000000. Trading -100000 cents.')).toBe('Municipal dealer in the bank: 2 issues of $3.00M closed for $20.0K of fees. $500K of bonds kept, −$1.00K from trading.');
    expect(eventText('NDFI new 0, renewals 0, cents called 0, collected 0, failed calls 0, blocked 0, deficient 0, late 0, charged 0, recovered 0, released 1')).toBe('Fund finance: 1 pledge released.');
    expect(eventText('treasury staff and utilization limits → 3 producers, standard, intake room 12.34')).toBe('Treasury management: Room for 12 new customers. It aims at 3 people to bring in business, at the usual price. Its people and your limits set the room.');
  });

  it('shows a sentence it does not know with its figures and names put right, and leaves the bank’s own news as it is', () => {
    expect(plain('something new for 250000 cents, due 3, from baas_sponsor → merchantSub #4')).toBe('something new for $2.50K, due October 2026, from Sponsor bank to Merchant services company of the bank');
    expect(eventText('processing #1 a new thing of 5000 cents')).toBe('Processing for other banks: A new thing of $50.');
    for (const news of ['Dividend paid: Board approved', 'The board has asked for a plan.']) expect(eventText(news)).toBe(news);
  });
});

describe('the month’s change list', () => {
  const line = (control: string, to: string, from?: string) => changeLine({ month: 3, area: DECISION_AREAS[0], mode: 'manual', kind: 'action', control, to, unit: 'text', ...(from === undefined ? {} : { from }) } as ChangeEntry, (id) => id, () => '');

  it('knows every control a business’s change can carry', () => {
    expect(found.controls.length).toBeGreaterThan(20);
    const named = CHANGES.map(([control]) => control).join('\n');
    const missing = found.controls.flatMap(({ at, words }) => words.filter((word) => word.startsWith('business.') && !named.includes(word)).map((word) => `${at} "${word}"`));
    expect(missing).toEqual([]);
  });

  // A second example of the same control is told apart by its number.
  const example = (at: number) => CHANGES.slice(0, at + 1).filter(([control]) => control === CHANGES[at]?.[0]).length;
  it.each(CHANGES.map((change, at) => [example(at) > 1 ? `${change[0]}, example ${example(at)}` : change[0], change] as const))('reads in plain words: %s', (_, [control, to, from]) => {
    const { what, from: was, to: now, takeOver } = line(control, to, from);
    for (const text of [what, now, ...(was === null ? [] : [was])]) readable(text);
    expect(what).not.toContain('Another line of business');
    expect(takeOver).toBeNull();
    // The name stands once, before what changed.
    expect(now.startsWith(`${what.split(':')[0] ?? ''}: `)).toBe(false);
  });

  it('names a business by its line wherever its control does', () => {
    for (const { id } of authority.profiles) for (const control of [`business.${id}`, `business.${id}.service`]) expect(businessChange({ control, to: 'runoff' }).what, control).toMatch(new RegExp(`^${businessesUi.lines[id]?.name}`));
    expect(businessChange({ control: 'business.trust', to: 'trust #4 runoff' }).what).toBe('Trust department');
    expect(businessChange({ control: 'business.trust.2', to: 'Hiring capacity 0 cents' })).toEqual({ what: 'Securitization desk', from: null, to: 'Room to sell $0 of loans. Nobody has been hired for it yet.' });
    expect(isBusinessChange({ control: 'depositRate.savings' })).toBe(false);
  });

  it('tells an alert of a business the same way', () => {
    expect(alertText({ month: 3, kind: 'organization', severity: 'amber', policy: 'treasury #1 sale proposed at 1250000000 cents, no buyer. Book and obligations retained.' } as Alert)).toBe('Treasury management: It was offered for $12.5M. Nobody bought it, and it goes on as before.');
  });
});

describe('why an order was refused', () => {
  const issues = (reason?: string, control = 'business'): ValidationResult['issues'] => [{ control, code: 'notAllowed', ...(reason === undefined ? {} : { reason }) }];

  it('shows the engine’s reason before anything read from the control', () => {
    expect(refusalText(issues('pca', 'business.powers'))).toBe('The bank is short of capital and may not enter new lines of business.');
    expect(refusalText(issues('Requires active treasury', 'business.powers'))).toBe('It needs Treasury management at work first.');
    expect(refusalText(issues('Risk exceeds mandate', 'board.business'))).toBe('The board says it is too large for the bank. Ask for a smaller sum, or for one that pays back sooner.');
    expect(refusalText(issues('The bank has no such business.'))).toBe('The bank has no such business.');
    // Where the engine gives none, the control and the code are read as before.
    expect(refusalReason(issues())).toBeNull();
    expect(refusalText(issues(undefined, 'approvals.sba'))).toMatch(/^That approval is already held/);
  });

  it('has a word for every reason an order for a company’s money comes to nothing', () => {
    const reasons = new Set(found.refusals.flatMap(({ words }) => words));
    expect(reasons.size).toBeGreaterThan(18);
    const known = new Set([...businessesUi.refusals, ...businessesUi.bars].map((entry) => entry.code));
    // `Insufficient free cash: ` stands before the floor it names, and is known with it.
    expect([...reasons].filter((reason) => !known.has(reason) && !known.has(reason.replace(/: $/, '')))).toEqual([]);
    for (const { says } of businessesUi.refusals) readable(says);
  });
});
