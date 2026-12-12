import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import Brand from '../Brand';
import styles from './workPages.module.css';

export const WorkMasthead = ({ links }) => (
  <header className={styles.masthead}>
    <div className={styles.bar}>
      <Brand />
      <nav className={styles.nav} aria-label="Main navigation">
        {links.map(({ to, label }, i) => <Link key={to} to={to}>{label}{i === links.length-1 && <ArrowUpRight size={17}/>}</Link>)}
      </nav>
    </div>
  </header>
);

// Keep focus, form values and token expiry in the auth pages. Only the printed
// illustration changes when a user chooses a different account type.
export const AccessLayout = ({ children, signup = false, hiring = false }) => {
  const subject = !signup ? 'electrical' : hiring ? 'construction' : 'masonry';
  return (
    <div className={styles.shell}>
      <WorkMasthead links={[{ to: '/jobs', label: 'Job board' }, signup ? { to: '/login', label: 'Login' } : { to: '/signup', label: 'Register' }]} />
      <main className={styles.spread}>
        <aside className={styles.print} aria-label="About Rozgar">
          <div className={styles.printIntro}>
            <h2>{signup ? <>Make your<br/>first move</> : <>Back to<br/>the work</>}<i>.</i></h2>
            <p>{signup ? 'Find work as a laborer or post jobs as a contractor.' : 'Your account brings your listings, applications and updates together.'}</p>
          </div>
          <div className={styles.figure}>
            <img key={subject} src={'/editions/' + subject + '-small.webp'} width="730" height="730" alt="" />
          </div>
        </aside>
        <div className={styles.formColumn} data-signup={signup}>{children}</div>
      </main>
    </div>
  );
};
