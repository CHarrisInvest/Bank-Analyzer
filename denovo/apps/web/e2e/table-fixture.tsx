import '@denovo/ui/styles.css';
import { createRoot } from 'react-dom/client';
import { DataTable, UiProvider } from '@denovo/ui';

const rows = Array.from({ length: 75000 }, (_, id) => ({
  id: String(id), branch: 'Office ' + id, bank: 'Bank ' + (id % 3000),
  county: 'County ' + (id % 2000), deposits: id * 15485863 % 100000000,
}));
createRoot(document.getElementById('root') as HTMLElement).render(
  <UiProvider>
    <DataTable height={580} label="Branches" rows={rows} rowId={r => r.id} columns={[
      { id: 'branch', header: 'Name', value: r => r.branch },
      { id: 'bank', header: 'Bank', value: r => r.bank },
      { id: 'county', header: 'County', value: r => r.county },
      { id: 'deposits', header: 'Deposits', kind: 'number', value: r => r.deposits },
    ]} />
  </UiProvider>,
);
