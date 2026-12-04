import Button from '../Button/Button';
import styles from './FormActions.module.css';

interface FormActionsProps {
  submitLabel: string;
  // Only for what the user must fix: while sending the button stays focusable.
  isSubmitDisabled: boolean;
  // Sending: the submit button says so to assistive technology but is not
  // disabled, because a disabled button loses the focus the user has on it.
  // The caller ignores a second submit.
  isSubmitting?: boolean;
  // While the form is being sent, leaving it would hide the answer. Like the
  // submit button, Cancel is aria-disabled and not disabled, so the focus the
  // user may have on it is not lost.
  isCancelDisabled?: boolean;
  onCancel: () => void;
}

// The buttons that send a form or leave it: the submit button, twice as wide,
// and Cancel. Shared by the forms of the drawers.
const FormActions = ({
  submitLabel,
  isSubmitDisabled,
  isSubmitting = false,
  isCancelDisabled = false,
  onCancel,
}: FormActionsProps) => (
  <div className={styles.actions}>
    <Button
      type="submit"
      label={submitLabel}
      disabled={isSubmitDisabled}
      aria-disabled={isSubmitting || undefined}
    />
    <Button
      label="Cancel"
      variant="secondary"
      appearance="outline"
      aria-disabled={isCancelDisabled || undefined}
      onClick={onCancel}
    />
  </div>
);

export default FormActions;
