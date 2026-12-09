import { useId, type ChangeEvent } from 'react';
import chevronLeft from '@/assets/icons/chevron-left.svg';
import chevronRight from '@/assets/icons/chevron-right.svg';
import chevronDown from '@/assets/icons/Chevron.svg';
import styles from './TablePagination.module.css';

interface TablePaginationProps {
  // Counts from 0.
  page: number;
  pageSize: number;
  total: number;
  pageSizeOptions: number[];
  onPageSizeChange: (size: number) => void;
  onPrevious: () => void;
  onNext: () => void;
}

// The footer of a table: the rows per page on the left, the range shown with
// the previous and next arrows on the right.
function TablePagination({
  page,
  pageSize,
  total,
  pageSizeOptions,
  onPageSizeChange,
  onPrevious,
  onNext,
}: TablePaginationProps) {
  const selectId = useId();
  const first = total === 0 ? 0 : page * pageSize + 1;
  const last = Math.min(total, (page + 1) * pageSize);
  const range = `${first}–${last}`;

  const handleChange = (event: ChangeEvent<HTMLSelectElement>) =>
    onPageSizeChange(Number(event.target.value));

  return (
    <nav aria-label="Table pagination" className={styles.footer}>
      <div className={styles.rows}>
        <label htmlFor={selectId} className={styles.label}>
          Rows per page
        </label>
        <div className={styles.selectBox}>
          <select
            id={selectId}
            className={styles.select}
            value={pageSize}
            onChange={handleChange}
          >
            {pageSizeOptions.map((size) => (
              <option key={size} value={size}>
                {size}
              </option>
            ))}
          </select>
          <img src={chevronDown} alt="" className={styles.chevron} />
        </div>
      </div>

      <div className={styles.range}>
        {/* A live region: the new range is read out when the page changes. */}
        <p role="status" className={styles.position}>
          <strong>{range}</strong> of {total}
        </p>
        <button
          type="button"
          className={styles.arrow}
          aria-label="Previous page"
          // Not `disabled`: the button keeps the focus on the first page.
          aria-disabled={page === 0}
          onClick={onPrevious}
        >
          <img src={chevronLeft} alt="" />
        </button>
        <button
          type="button"
          className={styles.arrow}
          aria-label="Next page"
          aria-disabled={last >= total}
          onClick={onNext}
        >
          <img src={chevronRight} alt="" />
        </button>
      </div>
    </nav>
  );
}

export default TablePagination;
