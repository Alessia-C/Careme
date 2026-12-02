import { useId, type ReactNode } from 'react';
import styles from './ProfileSection.module.css';

interface ProfileSectionProps {
  title: string;
  children: ReactNode;
}

// One block of the profile drawer, named by its heading for assistive
// technology (the title of the drawer is the h2).
const ProfileSection = ({ title, children }: ProfileSectionProps) => {
  const titleId = useId();

  return (
    <section aria-labelledby={titleId} className={styles.section}>
      <h3 id={titleId} className={styles.title}>
        {title}
      </h3>
      {children}
    </section>
  );
};

export default ProfileSection;
