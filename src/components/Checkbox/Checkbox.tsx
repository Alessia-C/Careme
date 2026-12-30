import {
  useId,
  useRef,
  type ChangeEvent,
  type MouseEvent,
  type ReactNode,
} from 'react';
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
  const inputRef = useRef<HTMLInputElement>(null);
  const errorId = useId();
  const labelId = useId();

  // A click on the button or link inside the text keeps its own meaning, and a
  // click on the input is already handled by the browser.
  const toggleFromText = (event: MouseEvent<HTMLDivElement>) => {
    const target = event.target;
    if (target instanceof Element && target.closest('button, a, input')) {
      return;
    }
    inputRef.current?.click();
  };

  return (
    <div className={styles.field}>
      {/* Not a <label>: a button inside one would take the label as its own
          name. The text names the checkbox through aria-labelledby. Clicking
          the text toggles the box, so the target is not only the 18px box;
          the click handler is for the pointer only, the keyboard uses the
          checkbox itself. */}
      <div className={styles.label} onClick={toggleFromText}>
        <input
          ref={inputRef}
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
        // role="alert": the error appears on blur, when the focus has already
        // moved on, so a screen reader would not say it otherwise.
        <p id={errorId} role="alert" className={styles.error}>
          {error}
        </p>
      )}
    </div>
  );
};

export default Checkbox;
