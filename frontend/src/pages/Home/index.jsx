import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth, homeFor } from '../../auth/AuthContext';
import Brand from '../../components/Brand';
import BrandFilm from '../../components/BrandFilm';
import FieldIcon from '../../components/FieldIcon';
import WorksitePlate from '../../components/WorksitePlate';
import FieldGuide from './FieldGuide';
import styles from './home.module.css';

const trades = ['Masonry', 'Welding', 'Electrical', 'Carpentry'];
const studies = [
  { id: 'all', label: 'Full scene', caption: 'One street, four trades' },
  { id: 'plumbing', number: '01', label: 'Plumbing', caption: 'A valve opens and water runs' },
  { id: 'electrical', number: '02', label: 'Electrical', caption: 'An electrician switches on a new light' },
  { id: 'masonry', number: '03', label: 'Masonry', caption: 'A mason lays the next brick' },
  { id: 'construction', number: '04', label: 'Construction', caption: 'A steel beam is guided into place' },
];
const Overline = ({ children }) => <span className={styles.eyebrow}><i aria-hidden="true" />{children}</span>;

export default function Home() {
  const [study, setStudy] = useState(studies[0]);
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
          <div className={styles.editorialLine}><Overline>The work exchange</Overline><span aria-hidden="true" /></div>
          <h1 id="hero-title"><span>Good work.</span><br/><em>Within <span className={styles.signature}>reach.<svg viewBox="0 0 190 20" aria-hidden="true" preserveAspectRatio="none" focusable="false"><path d="M3 14C52 2 126 0 185 8c-55-2-130 2-182 9z"/><path className={styles.inkTrace} d="M11 18C62 10 130 7 178 10"/></svg></span></em></h1>
          <p className={styles.lead}>Find work in many trades, from plumbing to construction. Browse by location and pay, or post a job to hire.</p>
          <div className={styles.heroButtons}>
            <Link className={styles.primary} to="/jobs">Find work <FieldIcon name="arrow"/></Link>
            <Link className={styles.secondary} to={contractorEntry}>{contractorAction} <FieldIcon name="diagonal" size={17}/></Link>
          </div>
          <div className={styles.browseNote}><span className={styles.cross} aria-hidden="true">+</span> No account needed to browse jobs.</div>
        </div>
        <figure className={styles.heroArtwork}>
          <div className={styles.heroMat}>
            <div className={styles.folioHead} aria-hidden="true"><span>Rozgar <i /> Field atlas</span><span>Plate Nº 01</span></div>
            <div className={styles.heroImage} data-study={study.id} id="worksite-figure">
              <WorksitePlate />
              {study.number && <span className={styles.apertureTag} aria-hidden="true">
                {study.label} <i /> {study.number}
              </span>}
            </div>
          </div>
          <figcaption>
            <div className={styles.studyCaption}><b>Trade index</b><span aria-hidden="true">/</span><span role="status">{study.caption}</span></div>
            <div className={styles.studyKey} role="group" aria-label="Explore the trades in this illustration">
              {studies.map((item) => <button
                key={item.id}
                type="button"
                className={styles.studyButton}
                aria-controls="worksite-figure"
                aria-pressed={study.id === item.id}
                onClick={() => setStudy(item)}
              >
                {item.number && <span aria-hidden="true">{item.number}</span>}{item.label}
              </button>)}
            </div>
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
        <FieldGuide contractorEntry={contractorEntry} contractorAction={contractorAction} />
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
