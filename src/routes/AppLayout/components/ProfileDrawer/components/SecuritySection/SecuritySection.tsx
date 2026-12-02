import Button from '../../../../../../components/Button/Button';
import Feedback from '../../../../../../components/Feedback/Feedback';
import PasswordFields from '../../../../../../components/PasswordFields/PasswordFields';
import PasswordInput from '../../../../../../components/PasswordInput/PasswordInput';
import { useFocusAfterEdit } from '../../../../../../hooks/useFocusAfterEdit/useFocusAfterEdit';
import type { PasswordEditor } from '../../../../../../hooks/usePasswordEditor/usePasswordEditor';
import FieldValue from '../FieldValue/FieldValue';
import FormActions from '../FormActions/FormActions';
import ProfileSection from '../ProfileSection/ProfileSection';
import styles from './SecuritySection.module.css';

// The wrong current password is shown on its field, not here.
const ERROR_FEEDBACK = {
  failed: {
    title: 'Server Error',
    description:
      'Something went wrong — We couldn’t change your password. Please try again.',
  },
  invalid: {
    title: 'Validation Error',
    description: 'Please check the passwords and try again.',
  },
  'rate-limited': {
    title: 'Too many attempts',
    description: 'Please wait a moment and try again.',
  },
};

const WRONG_PASSWORD_MESSAGE = 'Current password is incorrect';

// Fills the focus on the field as soon as it is on screen, so the user who
// pressed Change Password can start typing.
const focusOnMount = (element: HTMLInputElement | null) => {
  element?.focus();
};

interface SecuritySectionProps {
  editor: PasswordEditor;
  // The profile form is open: only one form at a time.
  isLocked: boolean;
  // The drawer decides: with changes it asks before discarding them.
  onCancel: () => void;
}

// The password of the user: the real one is never shown, only a mask.
const SecuritySection = ({
  editor,
  isLocked,
  onCancel,
}: SecuritySectionProps) => {
  const changeButtonRef = useFocusAfterEdit(editor.isEditing);

  if (editor.isEditing) {
    const current = editor.field('currentPassword');
    const isWrong = editor.errorReason === 'wrong-password';
    const showsError = current.hasError || isWrong;
    const feedback =
      editor.errorReason && editor.errorReason !== 'wrong-password'
        ? ERROR_FEEDBACK[editor.errorReason]
        : null;

    return (
      <ProfileSection title="Security">
        <form className={styles.form} onSubmit={editor.handleSubmit} noValidate>
          <PasswordInput
            ref={focusOnMount}
            label="Current Password*"
            placeholder="Enter your current password"
            autoComplete="current-password"
            value={current.value}
            onChange={current.onChange}
            onBlur={current.onBlur}
            required
            // The policy is not asked of the current password.
            requirements={[]}
            status={showsError ? 'error' : 'default'}
            errorText={isWrong ? WRONG_PASSWORD_MESSAGE : current.error}
          />
          <PasswordFields
            password={editor.field('newPassword')}
            confirmPassword={editor.field('confirmPassword')}
            passwordLabel="New Password*"
            passwordPlaceholder="Enter your new password"
            confirmPlaceholder="Confirm your new password"
          />
          {feedback && <Feedback status="error" {...feedback} />}
          <FormActions
            submitLabel={editor.isSubmitting ? 'Saving…' : 'Save Changes'}
            isSubmitDisabled={!editor.isValid}
            isSubmitting={editor.isSubmitting}
            onCancel={onCancel}
          />
        </form>
      </ProfileSection>
    );
  }

  return (
    <ProfileSection title="Security">
      <dl className={styles.details}>
        <FieldValue label="Password">
          <span role="img" aria-label="Hidden">
            ••••••••
          </span>
        </FieldValue>
      </dl>
      {editor.isChanged && (
        <Feedback status="success" title="Password updated successfully" />
      )}
      <Button
        ref={changeButtonRef}
        label="Change Password"
        variant="secondary"
        appearance="outline"
        fullWidth
        disabled={isLocked}
        onClick={editor.start}
      />
    </ProfileSection>
  );
};

export default SecuritySection;
