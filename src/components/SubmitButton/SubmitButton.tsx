import { useId } from 'react';
import { SUBMIT_HINT_MESSAGE } from '@/lib/feedbackMessages';
import Button from '../Button/Button';
import VisuallyHidden from '../VisuallyHidden/VisuallyHidden';

interface SubmitButtonProps {
  label: string;
  // The form cannot be sent yet: the reason is told to assistive technology.
  isDisabled: boolean;
  // Sending: the button keeps the focus the user has on it.
  isSubmitting?: boolean;
  fullWidth?: boolean;
  // Replaces the default hint when the reason is not "the form is incomplete".
  hint?: string;
}

// The submit button of a form. It is never `disabled`: a disabled button loses
// the focus, and cannot be reached with the keyboard or explained. Button
// ignores the click while it is aria-disabled, and the form ignores the submit.
const SubmitButton = ({
  label,
  isDisabled,
  isSubmitting = false,
  fullWidth,
  hint = SUBMIT_HINT_MESSAGE,
}: SubmitButtonProps) => {
  const hintId = useId();
  const isUnavailable = isDisabled || isSubmitting;

  return (
    <>
      <Button
        type="submit"
        label={label}
        fullWidth={fullWidth}
        aria-disabled={isUnavailable || undefined}
        aria-describedby={isDisabled ? hintId : undefined}
      />
      {isDisabled && <VisuallyHidden id={hintId}>{hint}</VisuallyHidden>}
    </>
  );
};

export default SubmitButton;
