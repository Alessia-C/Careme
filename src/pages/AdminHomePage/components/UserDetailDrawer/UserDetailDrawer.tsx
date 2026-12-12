import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import Button from '@/components/Button/Button';
import ContentState from '@/components/ContentState/ContentState';
import Drawer from '@/components/Drawer/Drawer';
import Feedback from '@/components/Feedback/Feedback';
import UnsavedChangesModal from '@/components/UnsavedChangesModal/UnsavedChangesModal';
import VisuallyHiddenStatus from '@/components/VisuallyHiddenStatus/VisuallyHiddenStatus';
import { useForm } from '@/hooks/useForm/useForm';
import { useLeaveConfirmation } from '@/hooks/useLeaveConfirmation/useLeaveConfirmation';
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
import styles from './UserDetailDrawer.module.css';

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

// What asked to leave the edit with changes, so Discard knows where to go.
type LeaveRequest = 'cancel' | 'close';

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
  const { user, isPending, isError, isNotFound, refetch } = useUser(
    selected?.id ?? null,
  );
  const contentRef = useRef<HTMLDivElement>(null);
  const updateButtonRef = useRef<HTMLButtonElement>(null);

  const [mode, setMode] = useState<'view' | 'edit'>('view');
  const [isUpdated, setIsUpdated] = useState(false);
  // Without the user there is nothing to edit, even if the form is open.
  const isEditing = mode === 'edit' && user !== undefined;
  // A failed request wins over the cached user: if it was deleted by another
  // admin, the drawer must not keep showing it. Except while editing: a refetch
  // that fails must not take the form, and what was typed in it, away. Saving
  // tells the admin if the user is gone.
  const loaded = isError && !isEditing ? undefined : user;
  // The loaded user is the newest, if its name changed elsewhere.
  const shown = loaded ?? selected;

  const endEdit = () => setMode('view');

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
      setIsUpdated(true);
      endEdit();
    },
  });
  // Only the edit has changes to lose: the view is always left at once.
  const { isAsking, requestLeave, keepEditing, discardChanges } =
    useLeaveConfirmation<LeaveRequest>({
      isGuarded: isEditing && isDirty,
      isSubmitting,
      onLeave: (request) => {
        endEdit();
        if (request === 'close') onClose();
      },
    });

  // The button the admin pressed is gone when the form closes, and the focus
  // would fall to the dialog: it goes to the button that took its place.
  const previousMode = useRef(mode);
  useEffect(() => {
    if (previousMode.current === 'edit' && mode === 'view') {
      // Without the user the button is not there: the content takes the focus,
      // so it does not fall to the dialog.
      (updateButtonRef.current ?? contentRef.current)?.focus();
    }
    previousMode.current = mode;
  }, [mode]);

  const startEdit = () => {
    if (!loaded) return;
    reset(userToFormValues(loaded));
    resetSubmit();
    setIsUpdated(false);
    setMode('edit');
  };

  const handleCancel = () => requestLeave('cancel', isDirty);

  // Esc, the X and the backdrop.
  const handleDrawerClose = () => requestLeave('close', isEditing && isDirty);

  // "Try again" is replaced by the loader as soon as the request starts, and
  // the focus would fall to the page. It goes to the content, which stays.
  const retry = () => {
    void refetch();
    contentRef.current?.focus();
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
  let editFeedback;
  // A refused save says it too, even when no field has been touched yet.
  if (hasValidationError || isInvalidAttempt) {
    editFeedback = <Feedback status="error" {...INVALID_FORM_FEEDBACK} />;
  } else if (errorReason) {
    editFeedback = <Feedback status="error" {...ERROR_FEEDBACK[errorReason]} />;
  }

  let content;
  if (loaded && isEditing) {
    content = (
      <UserEditForm
        field={field}
        user={loaded}
        firstNameRef={focusOnMount}
        onSubmit={handleSubmit}
        onCancel={handleCancel}
        isSubmitDisabled={!isValid}
        isSubmitting={isSubmitting}
        feedback={editFeedback}
      />
    );
  } else if (isError) {
    content = isNotFound ? (
      <ContentState
        status="error"
        title="User not found"
        text="It may no longer be available."
      />
    ) : (
      <ContentState
        status="error"
        title="We couldn’t load the user"
        text="Please check your connection and try again."
      >
        <Button label="Try again" onClick={retry} size="large" fullWidth />
      </ContentState>
    );
  } else if (loaded) {
    content = <UserDetailView user={loaded} feedback={updateFeedback} />;
  } else if (isPending) {
    content = <ContentState status="loading" title="Loading user…" />;
  }

  // Said once, when the user is there. The text comes from the list item,
  // which does not change while the drawer is open: leaving the edit or saving
  // must not say "loaded" again, and the update has its own message.
  const announcement =
    loaded && selected ? `${getFullName(selected)}, loaded` : '';

  const title = isEditing ? 'Update User' : shown ? getFullName(shown) : 'User';

  return (
    <>
      <Drawer
        data-testid="user-detail-drawer"
        open={open}
        title={title}
        onClose={handleDrawerClose}
        // No Cancel button here: on a phone the X is the only way to close it.
        showCloseOnMobile
        // A click outside by mistake must not close it, or lose an edit.
        closeOnBackdropClick={false}
        footer={
          loaded &&
          !isEditing && (
            <div className={styles.actions}>
              <Button
                label="Update"
                ref={updateButtonRef}
                onClick={startEdit}
              />
              {/* Only a user can be deleted, as in the API: admins can only be
                  blocked. */}
              {loaded.role === 'user' && (
                <Button
                  label="Delete"
                  variant="error"
                  appearance="outline"
                  onClick={() => onDelete(loaded)}
                />
              )}
            </div>
          )
        }
      >
        {/* The focus can land here when the button it was on is gone: the
            name, the same as the title, tells where it is. */}
        <div
          ref={contentRef}
          tabIndex={-1}
          role="group"
          aria-label={title}
          className={styles.content}
        >
          {content}
        </div>
        {/* Always in the drawer, and only its text changes: the loader and
            the error say themselves what they are, but the user appears
            without a word to a screen reader. */}
        <VisuallyHiddenStatus>{announcement}</VisuallyHiddenStatus>
        {/* Its own region: the user's announcement is not repeated when the
            view comes back after the update. Empty when the edit starts, so
            clearing it says nothing. */}
        <VisuallyHiddenStatus>
          {isUpdated ? UPDATED_MESSAGE : ''}
        </VisuallyHiddenStatus>
      </Drawer>
      <UnsavedChangesModal
        open={isAsking}
        onDiscard={discardChanges}
        onContinue={keepEditing}
      />
    </>
  );
};

export default UserDetailDrawer;
