import { useQueryClient } from '@tanstack/react-query';
import Feedback from '@/components/Feedback/Feedback';
import FormDrawer from '@/components/FormDrawer/FormDrawer';
import { useForm } from '@/hooks/useForm/useForm';
import { useSubmit } from '@/hooks/useSubmit/useSubmit';
import {
  INVALID_FORM_FEEDBACK,
  RATE_LIMITED_FEEDBACK,
  SERVER_ERROR_TITLE,
} from '@/lib/feedbackMessages';
import {
  createUser,
  USERS_LIST_QUERY_KEY,
  type CreateUserFailure,
  type CreateUserResult,
} from '@/lib/users/usersApi';
import {
  getUserCreatedNotice,
  toUserInput,
  USER_FORM_DEFAULTS,
  USER_FORM_RULES,
  type UserCreatedNotice,
} from '@/lib/users/userForm';
import UserFields from '../UserFields/UserFields';

const ERROR_FEEDBACK: Record<
  CreateUserFailure['reason'],
  { title: string; description: string }
> = {
  failed: {
    title: SERVER_ERROR_TITLE,
    description: 'We couldn’t create the user. Please try again.',
  },
  'rate-limited': RATE_LIMITED_FEEDBACK,
  'duplicate-email': {
    title: 'Email already registered',
    description: 'An account with this email already exists.',
  },
};

interface AddUserDrawerProps {
  open: boolean;
  onClose: () => void;
  // What to tell the admin once the user was created.
  onCreated: (notice: UserCreatedNotice) => void;
}

// The form state lives here, so the page remounts this component (key) each
// time the drawer opens: what the admin typed before is never shown again.
const AddUserDrawer = ({ open, onClose, onCreated }: AddUserDrawerProps) => {
  const queryClient = useQueryClient();
  const { values, isValid, isDirty, field } = useForm(
    USER_FORM_RULES,
    USER_FORM_DEFAULTS,
  );
  const { isSubmitting, errorReason, isInvalidAttempt, handleSubmit } =
    useSubmit({
      isValid,
      action: async (): Promise<CreateUserResult> => {
        const input = toUserInput(values);
        return input ? createUser(input) : { ok: false, reason: 'failed' };
      },
      onSuccess: (result) => {
        void queryClient.invalidateQueries({ queryKey: USERS_LIST_QUERY_KEY });
        onCreated(
          getUserCreatedNotice(values.status, result.recoveryEmailSent),
        );
        // Straight to onClose, not through the drawer's own close request: the
        // values are still there (the form is dirty), but they were just saved,
        // so there is nothing to ask about.
        onClose();
      },
    });

  // A refused submit says why it was refused; a failure of the server says
  // what failed. Only one of the two is shown.
  let feedback;
  if (isInvalidAttempt) {
    feedback = <Feedback status="error" {...INVALID_FORM_FEEDBACK} />;
  } else if (errorReason) {
    feedback = <Feedback status="error" {...ERROR_FEEDBACK[errorReason]} />;
  }

  return (
    <FormDrawer
      data-testid="add-user-drawer"
      open={open}
      title="Create User"
      onClose={onClose}
      onSubmit={handleSubmit}
      submitLabel={isSubmitting ? 'Creating…' : 'Create User'}
      isSubmitDisabled={!isValid}
      isDirty={isDirty}
      isSubmitting={isSubmitting}
      feedback={feedback}
    >
      <UserFields field={field} autoFocusFirstName />
    </FormDrawer>
  );
};

export default AddUserDrawer;
