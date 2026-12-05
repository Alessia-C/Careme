import Feedback from '../../../../../../components/Feedback/Feedback';
import Modal from '../../../../../../components/Modal/Modal';
import VisuallyHiddenStatus from '../../../../../../components/VisuallyHiddenStatus/VisuallyHiddenStatus';
import { useDeleteAccount } from '../../../../../../hooks/useDeleteAccount/useDeleteAccount';
import { RATE_LIMITED_FEEDBACK } from '../../../../../../lib/feedbackMessages';

const ERROR_FEEDBACK = {
  failed: {
    title: 'Something went wrong',
    description: 'We couldn’t delete your account. Please try again.',
  },
  'rate-limited': RATE_LIMITED_FEEDBACK,
};

interface DeleteAccountModalProps {
  open: boolean;
  onCancel: () => void;
}

// Confirmation before deleting the account. A failure keeps it open, so "Try
// again" asks the API again. A success needs no callback: the session ends and
// the page changes.
const DeleteAccountModal = ({ open, onCancel }: DeleteAccountModalProps) => {
  const { remove, isDeleting, errorReason, reset } = useDeleteAccount();

  // The last failure must not show up the next time the modal opens.
  const cancel = () => {
    reset();
    onCancel();
  };

  return (
    <Modal
      open={open}
      title="Delete account"
      description="This action is permanent and cannot be undone. Your account, your products and all your data will be deleted."
      confirmLabel={
        isDeleting
          ? 'Deleting…'
          : errorReason
            ? 'Try again'
            : 'Delete my account'
      }
      variant="error"
      isConfirming={isDeleting}
      feedback={
        <>
          {/* The new label of the button is not reliably announced. */}
          <VisuallyHiddenStatus>
            {isDeleting ? 'Deleting your account…' : ''}
          </VisuallyHiddenStatus>
          {errorReason && (
            <Feedback status="error" {...ERROR_FEEDBACK[errorReason]} />
          )}
        </>
      }
      onConfirm={remove}
      onCancel={cancel}
    />
  );
};

export default DeleteAccountModal;
