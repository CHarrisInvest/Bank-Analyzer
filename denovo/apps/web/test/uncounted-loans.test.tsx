import { reportsUi } from '@denovo/config';
import { expect, it } from 'vitest';
import { need } from '../../../packages/sim/bin/company-lines';
import { engine, lease, openLease, play, route } from '../../../packages/sim/bin/equipment';
import { Uncounted } from '../src/screens/corporate/Reports';
import { words } from './figure-table';

it('Reports says what a company carries as loans that no schedule has, and nothing where all is counted', () => {
  const s = openLease({ line: 'leasing', lease, route });
  play(s, 6);
  expect(words(<Uncounted r={engine.statements(s)} />)).toBe('');
  const h = need(s.entityBooks?.leases?.[0]?.history.at(-1));
  h.stock -= 123_456;
  h.acl -= 789;
  const said = words(<Uncounted r={engine.statements(s)} />);
  expect(said).toBe(reportsUi.notes.uncounted.replace('{loans}', '$1,234.56').replace('{allowance}', '$7.89'));
  expect(words(<Uncounted r={engine.statements(s, { scope: 'bank' })} />)).toBe('');
});
