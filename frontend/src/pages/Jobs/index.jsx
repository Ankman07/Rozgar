import { Link, useSearchParams } from 'react-router-dom';
import { homeFor, useAuth } from '../../auth/AuthContext';
import JobSearch from '../../components/JobSearch';
import { WorkMasthead } from '../../components/WorkPages';
import styles from './jobs.module.css';

// Public job search: anyone can look, without logging in. Applying needs a laborer login.
const Jobs = () => {
  const { user } = useAuth();
  const [searchParams] = useSearchParams();

  const browseSearch = new URLSearchParams(searchParams);
  browseSearch.set('section', 'browse');

  const action = (job) => {
    if (user?.role === 'laborer') return <Link to={`/dashboard?${browseSearch}`}>Apply in your dashboard</Link>;
    if (user) return null; // contractors and admins do not apply
    return <Link to="/login">Log in to apply</Link>;
  };

  return (
    <div className={styles.root}>
      <WorkMasthead links={[{ to: '/', label: 'Home' }, user ? { to: homeFor(user.role), label: user.role === 'admin' ? 'Admin panel' : 'Dashboard' } : { to: '/login', label: 'Log in' }]} />
      <main className={styles.main}>
        <header className={styles.header}>
          <div>
            <p className={styles.label}>The work exchange <span aria-hidden="true">/</span> Job board</p>
            <h1>Find a job</h1>
            <p className={styles.intro}>Look for work by trade, location and pay. No account needed to browse.</p>
          </div>
          <svg className={styles.map} viewBox="0 0 260 120" fill="none" aria-hidden="true" focusable="false">
            <g stroke="currentColor" strokeWidth="1">
              <path d="M4 88 46 57l23 13 51-35 33 13 25-15h65M7 99l40-28 22 12 52-36 32 12 27-14h62M18 111l30-22 20 11 55-35 33 11 29-15h59M28 119l22-14 18 10 55-34 35 10 29-15h57" opacity=".55" />
              <path d="m6 42 27-17 32 17 45-27 35 11 39-20h52m-220 48 18-12 32 16 47-28 35 12 39-20h52" opacity=".45" />
              <path d="M2 4h8M6 0v8m242 108h8m-4-4v8M11 111h29m-29-3v6m15-6v6m14-6v6" />
            </g>
            <path d="m28 76 19-13 22 13 52-36 32 13 26-15h44" stroke="var(--color-action)" strokeWidth="2.6" />
            <g fill="var(--color-action)" stroke="var(--color-ink)" strokeWidth="1.5"><circle cx="28" cy="76" r="4" /><circle cx="223" cy="38" r="4" /></g>
          </svg>
        </header>
        <JobSearch renderAction={action} />
      </main>
    </div>
  );
};

export default Jobs;
