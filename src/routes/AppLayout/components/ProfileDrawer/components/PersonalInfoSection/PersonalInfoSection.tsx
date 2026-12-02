import Button from '../../../../../../components/Button/Button';
import Feedback from '../../../../../../components/Feedback/Feedback';
import Input from '../../../../../../components/Input/Input';
import ValidatedInput from '../../../../../../components/ValidatedInput/ValidatedInput';
import { useFocusAfterEdit } from '../../../../../../hooks/useFocusAfterEdit/useFocusAfterEdit';
import type { ProfileEditor } from '../../../../../../hooks/useProfileEditor/useProfileEditor';
import type { Account } from '../../../../../../lib/accountApi';
import { PROFILE_NAME_MAX_LENGTH } from '../../../../../../../shared/validation';
import FieldValue from '../FieldValue/FieldValue';
import FormActions from '../FormActions/FormActions';
import ProfileSection from '../ProfileSection/ProfileSection';
import styles from './PersonalInfoSection.module.css';

const ERROR_FEEDBACK = {
  failed: {
    title: 'Server Error',
    description:
      'Something went wrong — We couldn’t save your profile. Please try again.',
  },
  'rate-limited': {
    title: 'Too many attempts',
    description: 'Please wait a moment and try again.',
  },
};

// Fills the focus on the field as soon as it is on screen, so the user who
// pressed Update can start typing. Outside the component: a new function on
// every render would ask for the focus again each time.
const focusOnMount = (element: HTMLInputElement | null) => {
  element?.focus();
};

interface PersonalInfoSectionProps {
  account: Account;
  editor: ProfileEditor;
  // The password form is open: only one form at a time.
  isLocked: boolean;
  // The drawer decides: with changes it asks before discarding them.
  onCancel: () => void;
}

// The names and the email of the user, which can be edited (not the email).
const PersonalInfoSection = ({
  account,
  editor,
  isLocked,
  onCancel,
}: PersonalInfoSectionProps) => {
  const updateButtonRef = useFocusAfterEdit(editor.isEditing);

  if (editor.isEditing) {
    return (
      <ProfileSection title="Personal Information">
        <form className={styles.form} onSubmit={editor.handleSubmit} noValidate>
          <ValidatedInput
            ref={focusOnMount}
            label="First Name*"
            autoComplete="given-name"
            maxLength={PROFILE_NAME_MAX_LENGTH}
            required
            field={editor.field('firstName')}
          />
          <ValidatedInput
            label="Last Name*"
            autoComplete="family-name"
            maxLength={PROFILE_NAME_MAX_LENGTH}
            required
            field={editor.field('lastName')}
          />
          {/* The email cannot be changed: it is the login of the user. */}
          <Input label="Email" value={account.email} disabled readOnly />
          {editor.hasValidationError && (
            <Feedback
              status="error"
              title="Validation Error"
              description="Please fix the errors"
            />
          )}
          {!editor.hasValidationError && editor.errorReason && (
            <Feedback status="error" {...ERROR_FEEDBACK[editor.errorReason]} />
          )}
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
    <ProfileSection title="Personal Information">
      <dl className={styles.details}>
        <FieldValue label="First Name">{account.firstName}</FieldValue>
        <FieldValue label="Last Name">{account.lastName}</FieldValue>
        <FieldValue label="Email">{account.email}</FieldValue>
      </dl>
      {editor.isUpdated && (
        <Feedback status="success" title="Profile updated successfully" />
      )}
      <Button
        ref={updateButtonRef}
        label="Update"
        fullWidth
        disabled={isLocked}
        onClick={editor.start}
      />
    </ProfileSection>
  );
};

export default PersonalInfoSection;
