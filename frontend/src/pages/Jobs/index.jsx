import { Link } from 'react-router-dom';
import { useAuth } from '../../auth/AuthContext';
import JobSearch from '../../components/JobSearch';
import styles from './jobs.module.css';

// Public job search: anyone can look, without logging in. Applying needs a laborer login.
const Jobs = () => {
  const { user } = useAuth();

  const action = (job) => {
    if (user?.role === 'laborer') return <Link to="/dashboard">Apply in your dashboard</Link>;
    if (user) return null; // contractors and admins do not apply
    return <Link to="/login">Log in to apply</Link>;
  };

  return (
    <div className={styles.root}>
      <header className={styles.header}>
        <h1>Find a job</h1>
        <nav className={styles.nav}>
          <Link to="/">Home</Link>
          {user ? <Link to="/dashboard">Dashboard</Link> : <Link to="/login">Log in</Link>}
        </nav>
      </header>
      <JobSearch renderAction={action} />
    </div>
  );
};

export default Jobs;
