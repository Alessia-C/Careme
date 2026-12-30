import PrivacyPolicyButton from '@/components/PrivacyPolicyButton/PrivacyPolicyButton';
import styles from './LegalFooter.module.css';

const LegalFooter = () => (
  <footer className={styles.footer}>
    <PrivacyPolicyButton />
  </footer>
);

export default LegalFooter;
