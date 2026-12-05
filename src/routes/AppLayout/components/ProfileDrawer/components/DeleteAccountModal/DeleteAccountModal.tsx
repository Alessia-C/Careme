import Feedback from '../../../../../../components/Feedback/Feedback';
import Modal from '../../../../../../components/Modal/Modal';
import { useDeleteAccount } from '../../../../../../hooks/useDeleteAccount/useDeleteAccount';

const ERROR_DESCRIPTIONS = {
  failed: 'We couldn’t delete your account. Please try again.',
  'rate-limited': 'Too many attempts. Please wait a moment and try again.',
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
        errorReason && (
          <Feedback
            status="error"
            title="Something went wrong"
            description={ERROR_DESCRIPTIONS[errorReason]}
          />
        )
      }
      onConfirm={remove}
      onCancel={cancel}
    />
  );
};

export default DeleteAccountModal;
