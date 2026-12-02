import { useId, type ReactNode } from 'react';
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
      <h3
        id={titleId}
        className={isTitleHidden ? styles.hiddenTitle : styles.title}
      >
        {title}
      </h3>
      {children}
    </section>
  );
};

export default ProfileSection;
