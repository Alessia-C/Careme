import Button from '@/components/Button/Button';
import Dialog from '@/components/Dialog/Dialog';
import usePrivacyStore from '@/stores/privacyStore';
import styles from './PrivacyPolicyModal.module.css';

// The policy is never a page: it always opens here. The text scrolls inside
// the modal, and the Close button stays in view under it.
const PrivacyPolicyModal = () => {
  const isOpen = usePrivacyStore((state) => state.isOpen);
  const close = usePrivacyStore((state) => state.close);

  return (
    <Dialog
      open={isOpen}
      title="Privacy Policy"
      onClose={close}
      className={styles.modal}
    >
      {/* tabIndex: a region that scrolls must be reachable by keyboard. */}
      <div className={styles.text} tabIndex={0}>
        {/* TODO(#297): placeholder until the policy is written and reviewed.
            It must be replaced before release. */}
        <p>The full text of this policy is being prepared.</p>
      </div>
      <Button label="Close" fullWidth onClick={close} />
    </Dialog>
  );
};

export default PrivacyPolicyModal;
