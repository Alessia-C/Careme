import wrenchIcon from '@/assets/icons/wrench.svg';
import { MAINTENANCE_MESSAGE, type ServiceMessage } from './messages';
import styles from './ServiceUnavailable.module.css';

interface ServiceUnavailableProps {
  message?: ServiceMessage;
}

// A whole page, not a block of one: it replaces the app when the service is
// down, when a route fails and when the app crashes. It sits outside the
// providers in the last case, so it needs no router, store or query.
const ServiceUnavailable = ({
  message = MAINTENANCE_MESSAGE,
}: ServiceUnavailableProps) => (
  <div className={styles.page}>
    <main className={styles.card}>
      <div className={styles.iconCircle}>
        <img src={wrenchIcon} alt="" />
      </div>
      <div className={styles.text}>
        <p className={styles.eyebrow}>{message.eyebrow}</p>
        <h1 className={styles.title}>{message.title}</h1>
        <p className={styles.description}>{message.text}</p>
      </div>
      {message.note && <p className={styles.note}>{message.note}</p>}
    </main>
  </div>
);

export default ServiceUnavailable;
