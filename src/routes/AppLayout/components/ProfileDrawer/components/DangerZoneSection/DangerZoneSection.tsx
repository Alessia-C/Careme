import Button from '../../../../../../components/Button/Button';
import ProfileSection from '../ProfileSection/ProfileSection';
import styles from './DangerZoneSection.module.css';

interface DangerZoneSectionProps {
  // A form of the profile is open, or the account cannot be deleted from here.
  isDisabled: boolean;
}

// The warning is always on screen, not only in a confirmation. Deleting the
// account is a separate story: until it exists the button does nothing.
const DangerZoneSection = ({ isDisabled }: DangerZoneSectionProps) => (
  <ProfileSection title="Danger zone" isTitleHidden>
    <p className={styles.warning}>
      This action is permanent and cannot be undone. All your data, products,
      and account information will be permanently deleted.
    </p>
    <Button
      label="Delete Account"
      variant="error"
      appearance="outline"
      fullWidth
      disabled={isDisabled}
    />
  </ProfileSection>
);

export default DangerZoneSection;
