import { useId } from 'react';
import Button from '../../../../../../components/Button/Button';
import ProfileSection from '../ProfileSection/ProfileSection';
import styles from './DangerZoneSection.module.css';

interface DangerZoneSectionProps {
  // An admin cannot delete their own account: the API refuses it too.
  isAdmin: boolean;
  // A form of the profile is open.
  isDisabled: boolean;
  onDelete: () => void;
}

// The warning is always on screen, not only in the confirmation.
const DangerZoneSection = ({
  isAdmin,
  isDisabled,
  onDelete,
}: DangerZoneSectionProps) => {
  const adminNoteId = useId();

  return (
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
        disabled={isAdmin || isDisabled}
        aria-describedby={isAdmin ? adminNoteId : undefined}
        onClick={onDelete}
      />
      {isAdmin && (
        <p id={adminNoteId} className={styles.warning}>
          Admin accounts cannot be self-deleted.
        </p>
      )}
    </ProfileSection>
  );
};

export default DangerZoneSection;
