import { Link } from 'react-router-dom';
import { WorkMasthead } from '../components/WorkPages';
import FieldIcon from '../components/FieldIcon';
import styles from './missingPage.module.css';

export default function MissingPage() {
  return <div className={styles.page}>
    <WorkMasthead links={[{ to: '/', label: 'Home' }, { to: '/jobs', label: 'Job board' }]} />
    <main className={styles.print}>
      <p className={styles.code}>Route finder <span aria-hidden="true">/</span> 404</p>
      <h1>Page not found.</h1>
      <p>This link may have changed, or the address may be incomplete. The job board is open to everyone.</p>
      <div className={styles.actions}>
        <Link to="/jobs">Browse jobs <FieldIcon name="arrow" size={18} /></Link>
        <Link to="/">Go to homepage</Link>
      </div>
    </main>
  </div>;
}
