import { useId, type ChangeEvent, type ReactNode } from 'react';
import styles from './Checkbox.module.css';

interface CheckboxProps {
  name: string;
  checked: boolean;
  onChange: (event: ChangeEvent<HTMLInputElement>) => void;
  onBlur?: () => void;
  // The label may hold interactive content (e.g. a link to a policy).
  children: ReactNode;
  required?: boolean;
  // Shown under the checkbox and announced as its description.
  error?: string;
}

const Checkbox = ({
  name,
  checked,
  onChange,
  onBlur,
  children,
  required,
  error,
}: CheckboxProps) => {
  const errorId = useId();
  const labelId = useId();

  return (
    <div className={styles.field}>
      {/* Not a <label>: a button inside one would take the label as its own
          name. The text names the checkbox through aria-labelledby. */}
      <div className={styles.label}>
        <input
          type="checkbox"
          className={styles.control}
          name={name}
          checked={checked}
          onChange={onChange}
          onBlur={onBlur}
          required={required}
          aria-labelledby={labelId}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
        />
        <span id={labelId}>{children}</span>
      </div>
      {error && (
        <p id={errorId} className={styles.error}>
          {error}
        </p>
      )}
    </div>
  );
};

export default Checkbox;
