import type { ReactNode } from 'react';
import styles from './FieldValue.module.css';

interface FieldValueProps {
  label: string;
  children: ReactNode;
}

// A read-only field of the profile. It goes inside a <dl>.
const FieldValue = ({ label, children }: FieldValueProps) => (
  <div className={styles.row}>
    <dt className={styles.label}>{label}</dt>
    <dd className={styles.value}>{children}</dd>
  </div>
);

export default FieldValue;
