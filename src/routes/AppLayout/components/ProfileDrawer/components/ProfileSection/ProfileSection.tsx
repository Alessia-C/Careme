import { useId, type ReactNode } from 'react';
import VisuallyHidden from '../../../../../../components/VisuallyHidden/VisuallyHidden';
import styles from './ProfileSection.module.css';

interface ProfileSectionProps {
  title: string;
  // The heading is for assistive technology only (the design has none).
  isTitleHidden?: boolean;
  children: ReactNode;
}

// One block of the profile drawer, named by its heading for assistive
// technology (the title of the drawer is the h2).
const ProfileSection = ({
  title,
  isTitleHidden = false,
  children,
}: ProfileSectionProps) => {
  const titleId = useId();

  return (
    <section aria-labelledby={titleId} className={styles.section}>
      {isTitleHidden ? (
        <VisuallyHidden as="h3" id={titleId}>
          {title}
        </VisuallyHidden>
      ) : (
        <h3 id={titleId} className={styles.title}>
          {title}
        </h3>
      )}
      {children}
    </section>
  );
};

export default ProfileSection;
