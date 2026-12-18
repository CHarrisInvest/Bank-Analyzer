import { useAsk } from '../../state/use-ask';
import { Await, cash, css, entityName, useDate, words } from './display';

export function Briefing() {
  const answer = useAsk((c) => c.briefing(), 'briefing', 0);
  const at = useDate();
  return (
    <Await answer={answer}>
      {(v) => (
        <div className={css.stack}>
          <p>
            <a href="#/play/corporate/board">Board sentiment {v.sentiment.toFixed(1)}</a>. {entityName(v.issuer)} common
            stock ( {words(v.listing)}). <a href="#/play/corporate/dividends">Dividend mandates</a>
          </p>
          <p className={css.muted}>
            Style and set-all changes leave signed policies and contracts in force. Issuance, policy changes and strategic
            responses always require your authorization.
          </p>
          {v.mandates.map((x) => (
            <p key={x.entity}>
              {entityName(x.entity)} dividend.{' '}
              {x.action === 'policy'
                ? words(x.mode) + ' (' + words(x.policy.kind) + '), ceiling ' + cash(x.limit)
                : 'Special'}
            </p>
          ))}
          {v.events.map((x, i) => (
            <p key={i}>
              {at(x.month)} {x.entity ? entityName(x.entity) : 'Distribution'} #{x.id} ({words(x.mode)}). {cash(x.amount)}{' '}
              {x.status}. {x.reason}
            </p>
          ))}
          {v.decisions.map((x, i) => (
            <p key={i}>
              {at(x.month)} {words(x.kind)} ({x.withdrawn ? 'Withdrawn' : x.accepted ? 'Consent' : words(x.decision)}).{' '}
              {x.reason}
            </p>
          ))}
          {v.ratings.map((x, i) => (
            <p key={i}>
              {at(x.month)} {x.issuer} rating {x.action} ({cash(x.cents)})
            </p>
          ))}
          {v.commonOutcomes.map((x) => (
            <a key={x.id} href="#/play/corporate/capital">
              {at(x.month)} {words(x.action)} #{x.id} {x.status}. {x.reason}{' '}
              {x.net !== undefined ? 'Net ' + cash(x.net) : ''}
            </a>
          ))}
          {v.financeOutcomes.map((x) => (
            <a key={x.id} href="#/play/corporate/debt">
              {at(x.month)} {entityName(x.entity)} {words(x.action)} #{x.id} {x.status}. {x.reason}
            </a>
          ))}
          {v.pending.map((x) => (
            <a key={x.action} href="#/play/corporate/capital">
              Pending {x.action} · {at(x.settle)}
            </a>
          ))}
          {v.financing.map((x, i) => (
            <a key={i} href="#/play/corporate/debt">
              {entityName(x.entity)} pending {x.action} ({cash(x.amount)})
            </a>
          ))}
          {v.support ? (
            <a href="#/play/corporate/structure">
              Support {v.support.status}. Requested {cash(v.support.need)} by {at(v.support.due)}
            </a>
          ) : null}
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
