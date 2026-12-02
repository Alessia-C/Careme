import Button from '../../../../../../components/Button/Button';
import styles from './FormActions.module.css';

interface FormActionsProps {
  submitLabel: string;
  // Only for what the user must fix: while sending the button stays focusable.
  isSubmitDisabled: boolean;
  isSubmitting: boolean;
  onCancel: () => void;
}

// Save and Cancel under the fields of a form of the profile. Like in
// DrawerForm, the buttons are aria-disabled while sending and not disabled,
// so the focus the user has on them is not lost.
const FormActions = ({
  submitLabel,
  isSubmitDisabled,
  isSubmitting,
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
      aria-disabled={isSubmitting || undefined}
      onClick={onCancel}
    />
  </div>
);

export default FormActions;
