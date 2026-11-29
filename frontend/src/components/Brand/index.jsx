import { Link } from 'react-router-dom';
import styles from './brand.module.css';

export default function Brand({ inverse = false }) {
  return (
    <Link to="/" className={`${styles.brand} ${inverse ? styles.inverse : ''}`} aria-label="Rozgar home">
      <span className={styles.mark}><img src="/brand/rozgar-mark-128.png" alt="" width="34" height="36" /></span>
      <span className={styles.name}>Rozgar<span className={styles.hindi} lang="hi">रोज़गार</span></span>
    </Link>
  );
}
