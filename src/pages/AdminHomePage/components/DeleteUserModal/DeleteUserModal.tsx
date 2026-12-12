import Feedback from '@/components/Feedback/Feedback';
import Modal from '@/components/Modal/Modal';
import VisuallyHiddenStatus from '@/components/VisuallyHiddenStatus/VisuallyHiddenStatus';
import { useDeleteUser } from '@/hooks/useDeleteUser/useDeleteUser';
import { RATE_LIMITED_MESSAGE } from '@/lib/feedbackMessages';
import type { UserListItem } from '@/lib/users/usersApi';

const ERROR_DESCRIPTIONS = {
  failed: 'We couldn’t delete the user. Please try again.',
  'rate-limited': RATE_LIMITED_MESSAGE,
  'not-allowed': 'This account cannot be deleted.',
};

interface DeleteUserModalProps {
  // The user to delete: the modal is open while there is one.
  user: UserListItem | null;
  onCancel: () => void;
  onDeleted: () => void;
}

// A profile can have no name: the email still says which account it is.
const getUserLabel = ({ first_name, last_name, email }: UserListItem) =>
  `${first_name} ${last_name}`.trim() || email;

// Confirmation before deleting. A failure keeps it open, so "Try again" asks
// the API again.
const DeleteUserModal = ({
  user,
  onCancel,
  onDeleted,
}: DeleteUserModalProps) => {
  const { remove, isDeleting, errorReason, reset } = useDeleteUser(onDeleted);

  // The last failure must not show up the next time the modal opens.
  const cancel = () => {
    reset();
    onCancel();
  };

  return (
    <Modal
      open={user !== null}
      title="Delete user"
      description={`${user ? getUserLabel(user) : 'This user'} will be deleted permanently, with all their data. This cannot be undone.`}
      confirmLabel={
        isDeleting ? 'Deleting…' : errorReason ? 'Try again' : 'Delete'
      }
      variant="error"
      isConfirming={isDeleting}
      feedback={
        <>
          {/* The new label of the button is not reliably announced. */}
          <VisuallyHiddenStatus>
            {isDeleting ? 'Deleting user…' : ''}
          </VisuallyHiddenStatus>
          {errorReason && (
            <Feedback
              status="error"
              title="Something went wrong"
              description={ERROR_DESCRIPTIONS[errorReason]}
            />
          )}
        </>
      }
      onConfirm={() => {
        if (user) {
          remove(user.id);
        }
      }}
      onCancel={cancel}
    />
  );
};

export default DeleteUserModal;
