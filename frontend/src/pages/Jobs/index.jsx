import { Link, useSearchParams } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import { homeFor, useAuth } from '../../auth/AuthContext';
import JobSearch from '../../components/JobSearch';
import { WorkMasthead } from '../../components/WorkPages';
import styles from './jobs.module.css';

// Public searches and the signed-in board share one URL contract.
const Jobs = () => {
  const { user } = useAuth();
  const [searchParams] = useSearchParams();
  const browseSearch = new URLSearchParams(searchParams);
  browseSearch.set('section', 'browse');

  const action = () => {
    if (user?.role === 'laborer') return <Link to={`/dashboard?${browseSearch}`}>Apply in your dashboard <ArrowUpRight size={18}/></Link>;
    if (user) return null;
    return <Link to="/login">Log in to apply <ArrowUpRight size={18}/></Link>;
  };

  return (
    <div className={styles.root}>
      <WorkMasthead links={[{ to: '/', label: 'Home' }, user ? { to: homeFor(user.role), label: user.role === 'admin' ? 'Admin panel' : 'Dashboard' } : { to: '/login', label: 'Log in' }]} />
      <main className={styles.main}>
        <header className={styles.header}>
          <div>
            <p className={styles.label}>India’s work exchange <span aria-hidden="true">/</span> Job board</p>
            <h1>Find a job<span aria-hidden="true">.</span></h1>
            <p className={styles.intro}>Look for work by trade, location and pay. No account needed to browse.</p>
          </div>
          <div className={styles.print} aria-hidden="true" />
        </header>
        <JobSearch renderAction={action} />
      </main>
    </div>
  );
};

export default Jobs;
