import usePrivacyStore from '@/stores/privacyStore';
import styles from './PrivacyPolicyButton.module.css';

// Looks like a link but it is a button: it opens the modal, it goes nowhere.
const PrivacyPolicyButton = () => {
  const open = usePrivacyStore((state) => state.open);

  return (
    <button
      type="button"
      aria-haspopup="dialog"
      className={styles.button}
      onClick={open}
    >
      Privacy Policy
    </button>
  );
};

export default PrivacyPolicyButton;
