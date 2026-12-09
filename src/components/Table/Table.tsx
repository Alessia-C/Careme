import type { ReactNode } from 'react';
import styles from './Table.module.css';

export interface TableColumn<Row> {
  id: string;
  header: string;
  cell: (row: Row) => ReactNode;
}

interface TableProps<Row> {
  // The accessible name of the table.
  label: string;
  columns: TableColumn<Row>[];
  rows: Row[];
  getRowKey: (row: Row) => string;
  // Shown inside the card, under the rows (e.g. <TablePagination />).
  footer?: ReactNode;
}

// A read-only data table in a bordered card. It scrolls sideways on narrow
// screens instead of squeezing the columns; the footer stays out of that
// scroll so it is always fully visible.
function Table<Row>({
  label,
  columns,
  rows,
  getRowKey,
  footer,
}: TableProps<Row>) {
  return (
    <div className={styles.card}>
      <div className={styles.scroller}>
        <table className={styles.table} aria-label={label}>
          <thead>
            <tr>
              {columns.map((column) => (
                <th key={column.id} scope="col">
                  {column.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={getRowKey(row)}>
                {columns.map((column) => (
                  <td key={column.id}>{column.cell(row)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {footer}
    </div>
  );
}

export default Table;
