import { useQueryClient } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import DetailDrawer from '@/components/DetailDrawer/DetailDrawer';
import Feedback from '@/components/Feedback/Feedback';
import { useDetailMode } from '@/hooks/useDetailMode/useDetailMode';
import { useForm } from '@/hooks/useForm/useForm';
import { useSubmit } from '@/hooks/useSubmit/useSubmit';
import { useUser } from '@/hooks/useUser/useUser';
import {
  INVALID_FORM_FEEDBACK,
  RATE_LIMITED_FEEDBACK,
  SERVER_ERROR_TITLE,
} from '@/lib/feedbackMessages';
import { focusOnMount } from '@/lib/focusOnMount';
import {
  toUserChanges,
  USER_EDIT_FORM_RULES,
  userToFormValues,
} from '@/lib/users/userForm';
import {
  cacheUpdatedUser,
  updateUser,
  USERS_LIST_QUERY_KEY,
  userDetailKey,
  type UpdateUserFailure,
  type UpdateUserResult,
  type UserListItem,
} from '@/lib/users/usersApi';
import UserDetailView from './components/UserDetailView/UserDetailView';
import UserEditForm from './components/UserEditForm/UserEditForm';

const ERROR_FEEDBACK: Record<
  UpdateUserFailure['reason'],
  { title: string; description: string }
> = {
  failed: {
    title: SERVER_ERROR_TITLE,
    description: 'We couldn’t update the user. Please try again.',
  },
  'rate-limited': RATE_LIMITED_FEEDBACK,
  'not-found': {
    title: 'User not found',
    description: 'It may no longer be available.',
  },
  'own-account': {
    title: 'Action not allowed',
    description: 'You cannot block your own account.',
  },
};

// Said, and shown, once the user is saved.
const UPDATED_MESSAGE = 'User updated successfully';

// A profile can have no name: the title is still something the dialog can be
// named with.
function getFullName({ first_name, last_name }: UserListItem) {
  return `${first_name} ${last_name}`.trim() || 'User';
}

interface UserDetailDrawerProps {
  open: boolean;
  // The user as the list shows it: its name is the title from the first
  // moment, and what is loaded takes over.
  selected: UserListItem | null;
  onClose: () => void;
  // The admin asked to delete the user: the page asks to confirm.
  onDelete: (user: UserListItem) => void;
}

// Detail of one user, which can be edited. The page gives it a new key on
// every open, so the cached user is shown at once and asked again when it is
// stale, and the view or edit state starts over.
const UserDetailDrawer = ({
  open,
  selected,
  onClose,
  onDelete,
}: UserDetailDrawerProps) => {
  const queryClient = useQueryClient();
  const { user, isError, isNotFound, refetch } = useUser(selected?.id ?? null);
  const {
    status,
    isEditing,
    isUpdated,
    loaded,
    startEdit,
    endEdit,
    finishUpdate,
  } = useDetailMode({ data: user, isError, isNotFound });
  // The loaded user is the newest, if its name changed elsewhere.
  const shown = loaded ?? selected;

  const { values, isValid, isDirty, reset, field } =
    useForm(USER_EDIT_FORM_RULES);
  const {
    isSubmitting,
    errorReason,
    isInvalidAttempt,
    handleSubmit,
    reset: resetSubmit,
  } = useSubmit({
    isValid,
    action: async (): Promise<UpdateUserResult> => {
      const changes = toUserChanges(values);
      if (!loaded || !changes) {
        return { ok: false, reason: 'failed' };
      }
      const result = await updateUser(loaded.id, changes);
      // The user is gone: the list and the detail are asked again, and once
      // the edit ends the drawer says it is not available.
      if (!result.ok && result.reason === 'not-found') {
        void queryClient.invalidateQueries({ queryKey: USERS_LIST_QUERY_KEY });
        void queryClient.invalidateQueries({
          queryKey: userDetailKey(loaded.id),
        });
      }
      return result;
    },
    onSuccess: ({ user: updated }) => {
      // `loaded` is there: the action refuses to send without it.
      if (loaded) {
        cacheUpdatedUser(queryClient, updated, loaded.email);
      }
      finishUpdate();
    },
  });

  const handleStartEdit = () => {
    if (!loaded) return;
    reset(userToFormValues(loaded));
    resetSubmit();
    startEdit();
  };

  const updateFeedback = isUpdated && (
    // Said by the live region of the drawer: this box appears already filled.
    <div aria-hidden="true">
      <Feedback status="success" title={UPDATED_MESSAGE} />
    </div>
  );

  const hasValidationError = (['firstName', 'lastName'] as const).some(
    (name) => field(name).hasError,
  );
  let editFeedback: ReactNode;
  // A refused save says it too, even when no field has been touched yet.
  if (hasValidationError || isInvalidAttempt) {
    editFeedback = <Feedback status="error" {...INVALID_FORM_FEEDBACK} />;
  } else if (errorReason) {
    editFeedback = <Feedback status="error" {...ERROR_FEEDBACK[errorReason]} />;
  }

  return (
    <DetailDrawer
      data-testid="user-detail-drawer"
      open={open}
      title={isEditing ? 'Update User' : shown ? getFullName(shown) : 'User'}
      // Said once, when the user is there. The text comes from the list item,
      // which does not change while the drawer is open: leaving the edit or
      // saving must not say "loaded" again, and the update has its own message.
      announcement={
        loaded && selected ? `${getFullName(selected)}, loaded` : ''
      }
      noun="user"
      updatedMessage={UPDATED_MESSAGE}
      status={status}
      isEditing={isEditing}
      isUpdated={isUpdated}
      view={
        loaded && <UserDetailView user={loaded} feedback={updateFeedback} />
      }
      renderEditForm={(onCancel) =>
        loaded && (
          <UserEditForm
            field={field}
            user={loaded}
            firstNameRef={focusOnMount}
            onSubmit={handleSubmit}
            onCancel={onCancel}
            isSubmitDisabled={!isValid}
            isSubmitting={isSubmitting}
            feedback={editFeedback}
          />
        )
      }
      isDirty={isDirty}
      isSubmitting={isSubmitting}
      onStartEdit={handleStartEdit}
      onEndEdit={endEdit}
      onRetry={() => void refetch()}
      onClose={onClose}
      // Only a user can be deleted, as in the API: admins can only be blocked.
      onDelete={loaded?.role === 'user' ? () => onDelete(loaded) : undefined}
    />
  );
};

export default UserDetailDrawer;
