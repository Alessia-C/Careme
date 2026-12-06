import type { ReactNode, SubmitEvent } from 'react';
import FormActions from '../FormActions/FormActions';
import styles from './DrawerForm.module.css';

interface DrawerFormProps {
  onSubmit: (event: SubmitEvent<HTMLFormElement>) => void;
  onCancel: () => void;
  submitLabel: string;
  isSubmitDisabled: boolean;
  // Sending: the submit button says so to assistive technology but is not
  // disabled, because a disabled button loses the focus the user has on it.
  // The caller ignores a second submit.
  isSubmitting?: boolean;
  // While the form is being sent, leaving it would hide the answer. Like the
  // submit button, Cancel is aria-disabled and not disabled, so the focus the
  // user may have on it is not lost.
  isCancelDisabled?: boolean;
  // Messages (warnings, errors) shown under the fields.
  feedback?: ReactNode;
  // The fields.
  children: ReactNode;
  // Names the form in tests and when debugging.
  'data-testid'?: string;
}

// The form inside a drawer: the fields scroll on their own, the messages
// follow them, and the submit and Cancel buttons stay at the bottom.
const DrawerForm = ({
  onSubmit,
  onCancel,
  submitLabel,
  isSubmitDisabled,
  isSubmitting = false,
  isCancelDisabled = false,
  feedback,
  children,
  'data-testid': testId,
}: DrawerFormProps) => {
  // The submit button is aria-disabled, not disabled, so a click or Enter still
  // sends the form: the submit is ignored here while it is not allowed.
  const handleSubmit = (event: SubmitEvent<HTMLFormElement>) => {
    if (isSubmitDisabled || isSubmitting) {
      event.preventDefault();
      return;
    }
    onSubmit(event);
  };

  return (
    <form
      className={styles.form}
      onSubmit={handleSubmit}
      noValidate
      data-testid={testId}
    >
      <div className={styles.fields}>
        {children}
        {feedback}
      </div>
      <FormActions
        submitLabel={submitLabel}
        isSubmitDisabled={isSubmitDisabled}
        isSubmitting={isSubmitting}
        isCancelDisabled={isCancelDisabled}
        onCancel={onCancel}
      />
    </form>
  );
};

export default DrawerForm;
