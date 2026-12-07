import { useId } from 'react';
import Button from '@/components/Button/Button';
import Feedback from '@/components/Feedback/Feedback';
import FormActions from '@/components/FormActions/FormActions';
import FormFields, {
  type FieldDescriptor,
} from '@/components/FormFields/FormFields';
import Input from '@/components/Input/Input';
import VisuallyHidden from '@/components/VisuallyHidden/VisuallyHidden';
import { useFocusAfterEdit } from '@/hooks/useFocusAfterEdit/useFocusAfterEdit';
import type { ProfileEditor } from '@/hooks/useProfileEditor/useProfileEditor';
import type { Account } from '@/lib/account/accountApi';
import {
  RATE_LIMITED_FEEDBACK,
  SERVER_ERROR_TITLE,
} from '@/lib/feedbackMessages';
import { focusOnMount } from '@/lib/focusOnMount';
import {
  PROFILE_UPDATED_MESSAGE,
  type ProfileFieldName,
} from '@/lib/account/profileForm';
import { PROFILE_NAME_MAX_LENGTH } from '@shared/validation';
import FieldValue from '@/routes/AppLayout/components/ProfileDrawer/components/FieldValue/FieldValue';
import ProfileSection from '@/routes/AppLayout/components/ProfileDrawer/components/ProfileSection/ProfileSection';

const ERROR_FEEDBACK = {
  failed: {
    title: SERVER_ERROR_TITLE,
    description:
      'Something went wrong — We couldn’t save your profile. Please try again.',
  },
  'rate-limited': RATE_LIMITED_FEEDBACK,
};

// The first name takes the focus when the form opens: see focusOnMount.
const NAME_FIELDS: FieldDescriptor<ProfileFieldName>[] = [
  {
    kind: 'input',
    name: 'firstName',
    props: {
      ref: focusOnMount,
      label: 'First Name*',
      autoComplete: 'given-name',
      maxLength: PROFILE_NAME_MAX_LENGTH,
      required: true,
    },
  },
  {
    kind: 'input',
    name: 'lastName',
    props: {
      label: 'Last Name*',
      autoComplete: 'family-name',
      maxLength: PROFILE_NAME_MAX_LENGTH,
      required: true,
    },
  },
];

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
  const lockedHintId = useId();

  if (editor.isEditing) {
    return (
      <ProfileSection title="Personal Information">
        <form
          onSubmit={editor.handleSubmit}
          noValidate
          data-testid="personal-info-form"
        >
          <FormFields fields={NAME_FIELDS} field={editor.field} />
          {/* The email cannot be changed: it is the login of the user. */}
          <Input label="Email" value={account.email} disabled readOnly />
          {(editor.hasValidationError || editor.isInvalidAttempt) && (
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
            isCancelDisabled={editor.isSubmitting}
            onCancel={onCancel}
          />
        </form>
      </ProfileSection>
    );
  }

  return (
    <ProfileSection title="Personal Information">
      <dl>
        <FieldValue label="First Name">{account.firstName}</FieldValue>
        <FieldValue label="Last Name">{account.lastName}</FieldValue>
        <FieldValue label="Email">{account.email}</FieldValue>
      </dl>
      {editor.isUpdated && (
        // Said by the live region of the drawer: this box goes away by itself
        // and appears already filled, which screen readers do not announce.
        <div aria-hidden="true">
          <Feedback status="success" title={PROFILE_UPDATED_MESSAGE} />
        </div>
      )}
      {/* aria-disabled, not disabled: the button stays reachable and its hint
          says why it does nothing. Button ignores the click. */}
      <Button
        ref={updateButtonRef}
        label="Update"
        fullWidth
        aria-disabled={isLocked || undefined}
        aria-describedby={isLocked ? lockedHintId : undefined}
        onClick={editor.start}
      />
      {isLocked && (
        <VisuallyHidden id={lockedHintId}>
          Finish or cancel the password change to edit your profile.
        </VisuallyHidden>
      )}
    </ProfileSection>
  );
};

export default PersonalInfoSection;
