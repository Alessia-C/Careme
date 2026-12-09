import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import Table, { type TableColumn } from './Table';

interface Fruit {
  id: string;
  name: string;
}

const columns: TableColumn<Fruit>[] = [
  { id: 'id', header: 'Id', cell: (fruit) => fruit.id },
  { id: 'name', header: 'Name', cell: (fruit) => <b>{fruit.name}</b> },
];
const rows: Fruit[] = [
  { id: '1', name: 'Apple' },
  { id: '2', name: 'Pear' },
];

const renderTable = (footer?: React.ReactNode) =>
  render(
    <Table
      label="Fruits"
      columns={columns}
      rows={rows}
      getRowKey={(fruit) => fruit.id}
      footer={footer}
    />,
  );

describe('Table', () => {
  it('is named after its label', () => {
    renderTable();

    expect(screen.getByRole('table', { name: 'Fruits' })).toBeInTheDocument();
  });

  it('has a column header per column', () => {
    renderTable();

    expect(
      screen.getAllByRole('columnheader').map((header) => header.textContent),
    ).toEqual(['Id', 'Name']);
  });

  it('renders each cell with the column cell function', () => {
    renderTable();

    const row = screen.getByRole('row', { name: /Apple/ });
    expect(within(row).getByText('Apple').tagName).toBe('B');
    expect(screen.getAllByRole('row')).toHaveLength(3);
  });

  it('renders the footer', () => {
    renderTable(<p>The footer</p>);

    expect(screen.getByText('The footer')).toBeInTheDocument();
  });
});
