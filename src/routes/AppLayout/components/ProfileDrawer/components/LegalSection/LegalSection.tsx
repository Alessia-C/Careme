import PrivacyPolicyButton from '@/components/PrivacyPolicyButton/PrivacyPolicyButton';
import ProfileSection from '../ProfileSection/ProfileSection';
import styles from './LegalSection.module.css';

const LegalSection = () => (
  <ProfileSection title="Legal">
    <div className={styles.row}>
      <PrivacyPolicyButton />
    </div>
  </ProfileSection>
);

export default LegalSection;
