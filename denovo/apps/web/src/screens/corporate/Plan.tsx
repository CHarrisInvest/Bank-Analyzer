import { Button, Panel } from '@denovo/ui';
import { useState } from 'react';
import { companyText } from '../../business-words';
import { askForecaster } from '../../engine/forecast-client';
import { RATIO_NAMES } from '../../regulation';
import { useGame } from '../../state/game';
import { useProjection } from '../../state/use-ask';
import { bridgeTables, indicationTables, pendingTables } from './record-tables';
import { Records } from './Records';
import { Await, cash, css, entityName, Facts, Grid, pct, Pick, useDate, WHY, words } from './display';

export function Plan() {
  const [horizon, set] = useState('12');
  const [path, change] = useState('baseline');
  const [index, select] = useState(-1);
  const active = useGame((s) => s.shell?.status === 'active');
  const at = useDate();
  const answer = useProjection((r) => askForecaster(r, (w) => w.capitalPlanning(Number(horizon))), active ? horizon : '');
  if (!active)
    return (
      <p>
        Projections end with the mandate. <a href="#/play/reports/statements">Review historical capital</a>.
      </p>
    );
  return (
    <div className={css.page}>
      <Panel title="Capital planning">
        <div className={css.stack}>
          <div className={css.fields}>
            <Pick
              label="Horizon"
              value={horizon}
              options={['12', '24', '36', '60'].map((x) => [x, x + ' months'] as const)}
              onChange={(x) => {
                set(x);
                select(-1);
              }}
            />
            <Pick
              label="Path"
              value={path}
              options={[
                ['baseline', 'Consensus'],
                ['severe', 'Severely adverse'],
              ]}
              onChange={(x) => {
                change(x);
                select(-1);
              }}
            />
          </div>
          <Await answer={answer}>
            {(v) => {
              const series = path === 'baseline' ? v.baseline : v.severelyAdverse;
              const selected = series?.months[index];
              const row = selected ?? v.current ?? series?.months[0];
              return (
                <>
                  <Facts
                    items={{
                      'Baseline peak gap': cash(v.baseline.peak),
                      'First baseline gap': at(v.baseline.firstShortfall),
                      'Severe peak gap': cash(v.severelyAdverse?.peak),
                      'First severe gap': at(v.severelyAdverse?.firstShortfall),
                    }}
                  />
                  {!series ? (
                    <p role="status">No severe path without a macro scenario.</p>
                  ) : (
                    <>
                      <p>
                        Applied orders only. Select a month to inspect constraints and sources. Exposure room assumes a fixed
                        capital mix and grants no permission to grow.
                      </p>
                      {series.failure !== null ? <p className={css.warn}>Bank closure: {at(series.failure)}</p> : null}
                      <Grid
                        title="Capital path"
                        rows={series.months.map((m) => ({
                          Month: m.month,
                          'Binding bank': RATIO_NAMES[m.bank.binding.id],
                          'Bank gap': m.bank.shortfall,
                          'Group gap': m.group?.shortfall,
                          Assets: m.assets,
                          Growth: m.growth,
                          'CET1 change': m.change,
                          Support: m.support,
                          Action: m.actions.map(companyText).join(' '),
                        }))}
                        units={{
                          Month: 'date',
                          'Bank gap': 'money',
                          'Group gap': 'money',
                          Assets: 'money',
                          Growth: 'money',
                          'CET1 change': 'money',
                          Support: 'money',
                        }}
                        wide={{ Action: WHY }}
                        selected={index}
                        select={select}
                      />
                      {row ? (
                        <>
                          <div className={css.line}>
                            <h3>
                              {selected || !v.current ? 'Projected' : 'Current'}, {at(row.month)}
                            </h3>
                            {v.current ? <Button onClick={() => select(-1)}>Show current</Button> : null}
                          </div>
                          <Facts
                            items={{
                              'Binding bank': RATIO_NAMES[row.bank.binding.id],
                              'Bank shortfall': cash(row.bank.shortfall),
                              'Group CET1': cash(row.groupCapital),
                              'Double leverage': pct(row.debt?.doubleLeverage),
                              'Parent capacity': cash(row.downstream),
                              'Support requested': cash(row.request?.need),
                            }}
                          />
                          <p>
                            {selected?.actions.map(companyText).join(' ') ||
                              'Check the binding ratio and payment restrictions before committing funds.'}
                          </p>
                          <Grid
                            title="Capital constraints"
                            wide={{ Ratio: 260 }}
                            rows={[row.bank, row.group].flatMap((g, i) =>
                              g
                                ? g.constraints.map((x) => ({
                                    Ratio: `${i ? 'Group' : 'Bank'}: ${RATIO_NAMES[x.id]}`,
                                    Actual: x.ratio,
                                    Minimum: x.required,
                                    Unrestricted: x.unrestricted,
                                    Target: x.target,
                                    Capital: x.capital,
                                    Exposure: x.exposure,
                                    Room: x.room,
                                    'Growth room': x.growthRoom,
                                  }))
                                : [],
                            )}
                            units={{
                              Actual: 'percent',
                              Minimum: 'percent',
                              Unrestricted: 'percent',
                              Target: 'percent',
                              Capital: 'money',
                              Exposure: 'money',
                              Room: 'money',
                              'Growth room': 'money',
                            }}
                          />
                          <Grid
                            title="Sources and uses"
                            rows={row.scopes.map((x) => ({
                              Entity: entityName(x.entity),
                              Income: x.income,
                              Paid: x.paid,
                              'Liquidity room': x.liquidityRoom,
                              'Earnings room': x.earningsRoom,
                              'Conservation room': x.conservationRoom,
                              Declared: x.declared,
                              Preferred: x.preferred,
                              Retained: x.retained,
                              Cash: x.cash,
                              Reserved: x.reserved,
                              Available: x.available,
                              'Dividend ceiling': x.ordinaryCeiling,
                              Interest: x.interestPaid,
                              Repaid: x.debtRepaid,
                              Proceeds: x.proceeds,
                              'Common net': x.common?.net,
                              Fees: x.common?.fees,
                            }))}
                            units={{
                              Income: 'money',
                              Paid: 'money',
                              'Liquidity room': 'money',
                              'Earnings room': 'money',
                              'Conservation room': 'money',
                              Declared: 'money',
                              Preferred: 'money',
                              Retained: 'money',
                              Cash: 'money',
                              Reserved: 'money',
                              Available: 'money',
                              'Dividend ceiling': 'money',
                              Interest: 'money',
                              Repaid: 'money',
                              Proceeds: 'money',
                              'Common net': 'money',
                              Fees: 'money',
                            }}
                          />
                          {row.scopes.map((s) => (
                            <p key={s.entity}>
                              {entityName(s.entity)}: {s.restrictions.join(', ') || 'Amount test still required'}
                              {s.nonObjection ? '. Non-objection required' : ''}
                            </p>
                          ))}
                          <p className={css.muted}>
                            Interest is already in earnings. Debt service is a cash schedule. Dividend ceilings precede the
                            amount test.
                          </p>
                          {selected ? (
                            <Facts
                              items={{
                                'CET1 change': cash(selected.change),
                                'Mark change': cash(selected.marks),
                                'Deduction change': cash(selected.deductions),
                                'Investment change': cash(selected.investment),
                                'Other movement': cash(selected.other),
                              }}
                            />
                          ) : null}
                          <Records title="Behind the ratios, and the holding company’s debt" tables={() => bridgeTables(row)} />
                        </>
                      ) : null}
                    </>
                  )}
                  <Records title="Orders waiting" tables={() => pendingTables(v.options)} />
                  <h3>Hypothetical financing, excluded from paths</h3>
                  <Grid
                    title="Financing alternatives"
                    rows={v.options.issues.map((o) => ({
                      Instrument: words(o.terms.kind),
                      Issuer: entityName(o.terms.entity),
                      Face: o.terms.amount,
                      Available: o.quote?.available ? 'Yes' : 'No',
                      Coupon: o.quote?.coupon,
                      Net: o.quote?.net,
                    }))}
                    units={{ Face: 'money', Coupon: 'percent', Net: 'money' }}
                  />
                  <div className={css.actions}>
                    <a href="#/play/corporate/capital">Price common and check earn-back</a>
                    <a href="#/play/corporate/debt">Finance or contribute</a>
                    <a href="#/play/corporate/dividends">Conserve earnings</a>
                    <a href="#/play/bank/capital">Set targets</a>
                  </div>
                  <Records title="What common stock might fetch" tables={() => indicationTables(v.options.common)} />
                </>
              );
            }}
          </Await>
        </div>
      </Panel>
    </div>
  );
}
