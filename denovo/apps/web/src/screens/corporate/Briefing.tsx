import { homeUi } from '@denovo/config';
import { companyLines, stockText } from '../../home-words';
import { useGame } from '../../state/game';
import { useAsk } from '../../state/use-ask';
import { Await, css } from './display';

/** The board, the stock, dividends and debt since the last month, beside what policies and department heads did. */
export function Briefing() {
  const now = useGame((s) => s.shell?.month), answer = useAsk((c) => c.briefing(), 'briefing', 0), { company } = homeUi;
  if (!now) return null;
  return (
    <Await answer={answer}>
      {(v) => (
        <div className={css.stack}>
          <p>
            <a href="#/play/corporate/board">{company.sentiment.replace('{score}', v.sentiment.toFixed(1))}</a> {stockText(v)} <a href="#/play/corporate/dividends">Go to Dividends</a>
          </p>
          <p className={css.muted}>{company.keeps}</p>
          {companyLines(v, now).map(({ says, to }, i) => (
            <p key={i}>{to ? <a href={to}>{says}</a> : says}</p>
          ))}
        </div>
      )}
    </Await>
  );
}
const related: Record<string, [string, string]> = {
  bank: ['reports/statements', 'Entity statements and filings'],
  treasury: ['corporate/debt', 'Debt service, facilities and bank notes'],
  risk: ['corporate/structure', 'Federal Reserve filings and support'],
  plan: ['corporate/board', 'Board budget and limits'],
  industry: ['corporate/stock', 'Valuation and comparables'],
};
export function Related({ section }: { section: string }) {
  const link = related[section];
  if (!link) return null;
  return (
    <div className={css.line}>
      <a href={'#/play/' + link[0]}>{link[1]}</a>
      {section !== 'plan' && section !== 'industry' ? <a href="#/play/plan/capital">Capital planning and stress</a> : null}
    </div>
  );
}
