import { Link } from 'react-router-dom';
import Brand from '../Brand';
import styles from './workPages.module.css';

export const WorkMasthead = ({ links }) => (
  <header className={styles.masthead}>
    <div className={styles.bar}>
      <Brand />
      <nav className={styles.nav} aria-label="Main navigation">
        {links.map(({ to, label }) => <Link key={to} to={to}>{label}</Link>)}
      </nav>
    </div>
  </header>
);

// A small, original vector instead of another asset to fetch on a mobile-data connection.
// Two hard-edged, separately anchored spans read as a single bridge in elevation.
const BridgeStudy = () => (
  <svg className={styles.bridge} viewBox="0 0 480 228" preserveAspectRatio="xMidYMid meet" aria-hidden="true" focusable="false">
    <defs>
      <pattern id="rz-bridge-grid" width="24" height="24" patternUnits="userSpaceOnUse">
        <path d="M24 0H0V24" fill="none" stroke="currentColor" strokeWidth=".65" />
      </pattern>
      <pattern id="rz-bridge-hatch" width="5" height="5" patternUnits="userSpaceOnUse">
        <path d="M-1 1l2-2m-2 7l7-7m-2 7l2-2" fill="none" stroke="currentColor" strokeWidth=".8" />
      </pattern>
    </defs>
    <rect width="480" height="228" fill="url(#rz-bridge-grid)" opacity=".22" />
    <g fill="none" stroke="currentColor" strokeWidth=".8" opacity=".55">
      <path d="M12 36V24h12m432 0h12v12M12 192v12h12m432 0h12v-12" />
      <path d="M27 176h426M64 30v164m352-164v164" strokeDasharray="2 5" />
    </g>
    <g fill="var(--color-action)" className={styles.sun}>
      <circle cx="312" cy="89" r="47" />
    </g>
    <g fill="none" stroke="currentColor" strokeLinejoin="round">
      <path d="M44 156h389l10-9H54z" fill="var(--color-surface)" strokeWidth="1.5" />
      <path d="m61 147 76-46 63 46 60-46 71 46 69-46 28 46m-367 0h367" strokeWidth="1.35" />
      <path d="m72 147 66-40 53 40m20 0 49-39 60 39m21 0 59-39 24 39" strokeWidth=".8" />
      <path d="M53 156h385v7H53z" fill="currentColor" />
      <path d="M82 163h16v30H82zm157 0h17v30h-17zm141 0h16v30h-16z" fill="url(#rz-bridge-hatch)" strokeWidth="1.4" />
      <path d="m59 151 72-44 63 44 61-44 72 44 69-44 30 44" strokeWidth="3.7" />
      <path d="M131 107v44m63 0v-5m61-39v44m72 0v-6m69-38v44" strokeWidth="1.25" />
      <path d="M69 195h43m115 0h42m100 0h41" strokeWidth="1.25" />
    </g>
    <g fill="currentColor">{[59, 131, 194, 255, 327, 396, 426].map((x, index) =>
      <circle key={x} cx={x} cy={index % 2 && index !== 6 ? 107 : 151} r="2.6" />
    )}</g>
  </svg>
);

const accessEdition = {
  login: {
    number: '01',
    label: 'Member entrance',
    title: 'Back to',
    emphasis: 'the work.',
    detail: 'Your account brings your listings, applications and updates together.',
    caption: 'The return crossing',
  },
  signup: {
    number: '02',
    label: 'New account',
    title: 'Make your',
    emphasis: 'first move.',
    detail: 'Find work as a laborer or post jobs as a contractor.',
    caption: 'The first crossing',
  },
};

const AccessStamp = ({ edition }) => (
  <div className={styles.accessStamp} aria-hidden="true">
    <svg viewBox="0 0 50 30" width="50" height="30" focusable="false">
      <circle cx="34" cy="11" r="7" fill="var(--color-action)" />
      <path d="M2 21h46M6 21l10-11 9 11 9-11 10 11m-33 0v5m28-5v5M7 26h8m20 0h8" fill="none" stroke="var(--color-ink)" strokeWidth="1.45" strokeLinejoin="round" />
    </svg>
    <span>{edition.label}</span>
    <span className={styles.stampNumber}>{edition.number}</span>
  </div>
);

export const AccessLayout = ({ children, signup = false }) => {
  const edition = accessEdition[signup ? 'signup' : 'login'];
  return (
    <div className={styles.shell}>
      <WorkMasthead links={[{ to: '/jobs', label: 'Job board' }, signup ? { to: '/login', label: 'Login' } : { to: '/signup', label: 'Register' }]} />
      <main className={`${styles.spread} ${signup ? styles.registration : ''}`}>
        <aside className={styles.print} aria-label="About Rozgar">
          <div className={styles.printIntro}>
            <span className={styles.folio}><i aria-hidden="true" /> Rozgar field notes</span>
            <h2>{edition.title}<br /><em>{edition.emphasis}</em></h2>
            <p>{edition.detail}</p>
          </div>
          <figure className={styles.figure}>
            <BridgeStudy />
            <figcaption><span>Fig. {edition.number}</span> {edition.caption}<span aria-hidden="true">↗</span></figcaption>
          </figure>
        </aside>
        <div className={styles.formColumn}>
          <AccessStamp edition={edition} />
          {children}
        </div>
      </main>
    </div>
  );
};
