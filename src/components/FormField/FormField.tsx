import type { ReactNode } from 'react';
import styles from './FormField.module.css';

export type FieldStatus = 'default' | 'error' | 'success';

interface FormFieldProps {
  id: string;
  label?: string;
  status?: FieldStatus;
  disabled?: boolean;
  helper?: ReactNode;
  // Keeps one line of room under the control even with no helper, so showing
  // or hiding a one-line helper does not move what is below the field.
  reserveHelperSpace?: boolean;
  children: ReactNode;
}

// A required field's label ends with "*". Screen readers would read it as
// "star": the `required` attribute of the control already says it, so the
// mark is hidden from them and kept on screen.
const labelContent = (text: string) =>
  text.endsWith('*') ? (
    <>
      {text.slice(0, -1)}
      <span aria-hidden="true">*</span>
    </>
  ) : (
    text
  );

// Shared frame for every form control: label, bordered box, helper text.
// The control itself (input, select, textarea) is passed as children and
// receives `id` and `aria-describedby` from the component that uses it.
const FormField = ({
  id,
  label,
  status = 'default',
  disabled = false,
  helper,
  reserveHelperSpace = false,
  children,
}: FormFieldProps) => (
  <div
    className={styles.field}
    data-status={status}
    data-disabled={disabled || undefined}
  >
    {label && (
      <label htmlFor={id} className={styles.label}>
        {labelContent(label)}
      </label>
    )}
    <div className={styles.box}>{children}</div>
    {(helper || reserveHelperSpace) && (
      <div
        id={`${id}-helper`}
        className={styles.helper}
        data-reserved={reserveHelperSpace || undefined}
      >
        {helper}
      </div>
    )}
  </div>
);

export default FormField;
