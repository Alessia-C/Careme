import Button from '@/components/Button/Button';
import styles from './UsersPagination.module.css';

interface UsersPaginationProps {
  // Counts from 0.
  page: number;
  totalPages: number;
  onPrevious: () => void;
  onNext: () => void;
}

// "Previous" and "Next" with the position, below the table. Nothing to show
// when everything fits in one page.
const UsersPagination = ({
  page,
  totalPages,
  onPrevious,
  onNext,
}: UsersPaginationProps) => {
  if (totalPages <= 1) {
    return null;
  }

  return (
    <nav aria-label="Users pages" className={styles.pagination}>
      <div className={styles.button}>
        <Button
          label="Previous"
          variant="secondary"
          appearance="outline"
          // Not `disabled`: the button keeps the focus on the first page.
          aria-disabled={page === 0}
          onClick={onPrevious}
        />
      </div>
      {/* A live region: the new page is read out when it changes. */}
      <p role="status" className={styles.position}>
        Page {page + 1} of {totalPages}
      </p>
      <div className={styles.button}>
        <Button
          label="Next"
          variant="secondary"
          appearance="outline"
          aria-disabled={page >= totalPages - 1}
          onClick={onNext}
        />
      </div>
    </nav>
  );
};

export default UsersPagination;
