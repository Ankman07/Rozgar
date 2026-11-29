import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth, homeFor } from '../../auth/AuthContext';
import Brand from '../../components/Brand';
import BrandFilm from '../../components/BrandFilm';
import FieldIcon from '../../components/FieldIcon';
import WorksitePlate from '../../components/WorksitePlate';
import styles from './home.module.css';

const paths = [
  { id: '01', role: 'For workers', icon: 'worker', title: 'Find your next job.', description: 'Browse openings by skill, location and pay. When a role fits, apply from your dashboard.', action: 'Explore jobs', to: '/jobs' },
  { id: '02', role: 'For contractors', icon: 'contractor', title: 'Find your next hire.', description: 'Post a job with the details that matter. Review applicants and manage your postings in one place.', action: 'Post a job', to: '/signup?role=contractor' },
];
const trades = ['Masonry', 'Welding', 'Electrical', 'Carpentry'];
const Overline = ({ children }) => <span className={styles.eyebrow}><i aria-hidden="true" />{children}</span>;

export default function Home() {
  const [detail, setDetail] = useState(false);
  const { user } = useAuth();
  const dashboard = user ? homeFor(user.role) : null;
  const contractorEntry = user?.role === 'contractor' ? '/dashboard?section=jobs' : dashboard || '/signup?role=contractor';
  const contractorAction = user && user.role !== 'contractor' ? (user.role === 'admin' ? 'Open admin panel' : 'My dashboard') : 'Post a job';
  return <div className={styles.root}>
    <a className={styles.skip} href="#work-main">Skip to content</a>
    <header className={styles.navbar}>
      <div className={styles.navInner}>
        <Brand />
        <nav className={styles.primaryNav} aria-label="Main">
          <Link to="/jobs">Browse jobs</Link><a href="#pathways">How it works</a>
        </nav>
        <div className={styles.account}>
          {user ? <Link className={styles.navButton} to={dashboard}>Dashboard <FieldIcon name="diagonal" size={15}/></Link>
            : <><Link className={styles.login} to="/login">Log in</Link><Link className={styles.navButton} to="/signup">Sign up <FieldIcon name="diagonal" size={15}/></Link></>}
        </div>
      </div>
    </header>
    <main id="work-main" tabIndex="-1">
      <section className={styles.hero} aria-labelledby="hero-title">
        <div className={styles.heroCopy}>
          <Overline>The work exchange</Overline>
          <h1 id="hero-title">Good work.<br/><em>Within reach.</em></h1>
          <p className={styles.lead}>Browse work by trade, location and pay. Hiring? Post a job and review the people who apply.</p>
          <div className={styles.heroButtons}>
            <Link className={styles.primary} to="/jobs">Find work <FieldIcon name="arrow"/></Link>
            <Link className={styles.secondary} to={contractorEntry}>{contractorAction} <FieldIcon name="diagonal" size={17}/></Link>
          </div>
          <div className={styles.browseNote}><span className={styles.cross} aria-hidden="true">+</span> No account needed to browse jobs.</div>
        </div>
        <figure className={styles.heroArtwork}>
          <div className={`${styles.heroImage} ${detail ? styles.detail : ''}`} id="worksite-figure"><WorksitePlate /></div>
          <figcaption><span><b>FIG. 01</b> / The worksite</span><i aria-hidden="true" />
            <button type="button" aria-pressed={detail} aria-controls="worksite-figure" className={styles.lens} onClick={() => setDetail(v => !v)}>
              <FieldIcon name="search" size={14}/> Detail view
            </button>
          </figcaption>
        </figure>
      </section>
      <div className={styles.tradeBand}>
        <nav className={styles.tradeInner} aria-label="Browse jobs by trade">
          <span className={styles.tradeLabel}><FieldIcon name="search" size={15}/> Search by trade</span>
          <div className={styles.trades}>{trades.map(trade => <Link key={trade} to={`/jobs?q=${encodeURIComponent(trade.toLowerCase())}`}>{trade}<FieldIcon name="diagonal" size={12}/></Link>)}</div>
        </nav>
      </div>
      <section className={styles.pathways} id="pathways" aria-labelledby="paths-title">
        <header className={styles.sectionHead}>
          <div><Overline>How it works</Overline><h2 id="paths-title">Two ways <em>in.</em></h2></div>
          <span className={styles.indexTag} aria-hidden="true">FIELD GUIDE <i/> 01 / 02</span>
        </header>
        <div className={styles.routeGrid}>{paths.map(p => <article className={styles.route} key={p.id}>
          <div className={styles.routeMeta}><span>{p.id} / {p.role}</span><FieldIcon name={p.icon} size={31}/></div>
          <h3>{p.title}</h3><p>{p.description}</p>
          <Link to={p.id === '02' ? contractorEntry : p.to} className={styles.textLink}>{p.id === '02' ? contractorAction : p.action}<FieldIcon name="arrow" size={17}/></Link>
        </article>)}</div>
      </section>
      <section className={styles.filmBand} aria-labelledby="film-title">
        <div className={styles.filmInner}>
          <div className={styles.filmCopy}><Overline>Behind the mark</Overline>
            <h2 id="film-title">Two sides.<br/><em>One mark.</em></h2>
            <p>One part for the worker. One for the contractor. Our R takes shape when they meet.</p>
            <span className={styles.filmCaption}><i/> MOTION STUDY / 05 SEC</span>
          </div><BrandFilm />
        </div>
      </section>
    </main>
    <footer className={styles.footer}>
      <div className={styles.footerInner}><Brand/>
        <p>A job-matching portfolio demo. Use fictional details when registering.</p>
        <nav aria-label="Footer"><Link to="/jobs">Browse jobs</Link><Link to={dashboard || '/login'}>{user ? 'Dashboard' : 'Log in'}</Link></nav>
      </div>
    </footer>
  </div>;
}
