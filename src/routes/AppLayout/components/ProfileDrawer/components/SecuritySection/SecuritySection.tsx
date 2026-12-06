import { useId } from 'react';
import Button from '../../../../../../components/Button/Button';
import Feedback from '../../../../../../components/Feedback/Feedback';
import FormActions from '../../../../../../components/FormActions/FormActions';
import PasswordFields from '../../../../../../components/PasswordFields/PasswordFields';
import PasswordInput from '../../../../../../components/PasswordInput/PasswordInput';
import VisuallyHidden from '../../../../../../components/VisuallyHidden/VisuallyHidden';
import { useFocusAfterEdit } from '../../../../../../hooks/useFocusAfterEdit/useFocusAfterEdit';
import type { PasswordEditor } from '../../../../../../hooks/usePasswordEditor/usePasswordEditor';
import { WRONG_PASSWORD_MESSAGE } from '../../../../../../lib/accountApi';
import {
  INVALID_FORM_FEEDBACK,
  RATE_LIMITED_FEEDBACK,
  SERVER_ERROR_TITLE,
} from '@/lib/feedbackMessages';
import { focusOnMount } from '../../../../../../lib/focusOnMount';
import { PASSWORD_CHANGED_MESSAGE } from '../../../../../../lib/profileForm';
import FieldValue from '../FieldValue/FieldValue';
import ProfileSection from '../ProfileSection/ProfileSection';

// The wrong current password is shown on its field, not here.
const ERROR_FEEDBACK = {
  failed: {
    title: SERVER_ERROR_TITLE,
    description:
      'Something went wrong — We couldn’t change your password. Please try again.',
  },
  invalid: {
    title: 'Validation Error',
    description: 'Please check the passwords and try again.',
  },
  'rate-limited': RATE_LIMITED_FEEDBACK,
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
  const lockedHintId = useId();

  if (editor.isEditing) {
    const current = editor.field('currentPassword');
    const isWrong = editor.errorReason === 'wrong-password';
    const showsError = current.hasError || isWrong;
    // The wrong current password and the same password are shown on their
    // fields, not here.
    const feedback =
      editor.errorReason &&
      editor.errorReason !== 'wrong-password' &&
      editor.errorReason !== 'same-password'
        ? ERROR_FEEDBACK[editor.errorReason]
        : null;

    return (
      <ProfileSection title="Security">
        <form
          onSubmit={editor.handleSubmit}
          noValidate
          data-testid="password-form"
        >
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
            passwordError={editor.newPasswordError}
            passwordLabel="New Password*"
            passwordPlaceholder="Enter your new password"
            confirmPlaceholder="Confirm your new password"
          />
          {editor.isInvalidAttempt ? (
            <Feedback status="error" {...INVALID_FORM_FEEDBACK} />
          ) : (
            feedback && <Feedback status="error" {...feedback} />
          )}
          <FormActions
            submitLabel={editor.isSubmitting ? 'Saving…' : 'Save Changes'}
            isSubmitDisabled={!editor.isValid}
            isSubmitting={editor.isSubmitting}
            isCancelDisabled={editor.isSubmitting}
            onCancel={onCancel}
          />
        </form>
      </ProfileSection>
    );
  }

  return (
    <ProfileSection title="Security">
      <dl>
        <FieldValue label="Password">
          <span role="img" aria-label="Hidden">
            ••••••••
          </span>
        </FieldValue>
      </dl>
      {editor.isChanged && (
        // Said by the live region of the drawer, like the profile one.
        <div aria-hidden="true">
          <Feedback status="success" title={PASSWORD_CHANGED_MESSAGE} />
        </div>
      )}
      <Button
        ref={changeButtonRef}
        label="Change Password"
        variant="secondary"
        appearance="outline"
        fullWidth
        // aria-disabled, not disabled: the button stays reachable and its hint
        // says why it does nothing. Button ignores the click.
        aria-disabled={isLocked || undefined}
        aria-describedby={isLocked ? lockedHintId : undefined}
        onClick={editor.start}
      />
      {isLocked && (
        <VisuallyHidden id={lockedHintId}>
          Save or cancel your profile changes to change your password.
        </VisuallyHidden>
      )}
    </ProfileSection>
  );
};

export default SecuritySection;
