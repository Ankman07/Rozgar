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
          <h1 id="hero-title">Good work.<br/><em>Within <span className={styles.signature}>reach.<svg viewBox="0 0 190 20" aria-hidden="true" preserveAspectRatio="none" focusable="false"><path d="M3 14C52 2 126 0 185 8c-55-2-130 2-182 9z"/></svg></span></em></h1>
          <p className={styles.lead}>Browse work by trade, location and pay. Hiring? Post a job and review the people who apply.</p>
          <div className={styles.heroButtons}>
            <Link className={styles.primary} to="/jobs">Find work <FieldIcon name="arrow"/></Link>
            <Link className={styles.secondary} to={contractorEntry}>{contractorAction} <FieldIcon name="diagonal" size={17}/></Link>
          </div>
          <div className={styles.browseNote}><span className={styles.cross} aria-hidden="true">+</span> No account needed to browse jobs.</div>
        </div>
        <figure className={styles.heroArtwork}>
          <div className={styles.heroMat}>
            <div className={`${styles.heroImage} ${detail ? styles.detail : ''}`} id="worksite-figure">
              <WorksitePlate detail={detail} />
              {!detail && <span className={styles.apertureTag} aria-hidden="true">STRUCTURE STUDY <i/> 01</span>}
              {detail && <div className={styles.detailNote} aria-hidden="true">
                <svg viewBox="0 0 620 520" preserveAspectRatio="none" focusable="false">
                  <path d="M250 121l59-65" pathLength="1"/>
                  <circle cx="315" cy="49" r="8"/>
                </svg>
                <span className={styles.detailTag}>Crane trolley</span>
              </div>}
            </div>
          </div>
          <figcaption><span><b>FIG. 01</b> / {detail ? 'Beam and rigging' : 'Steel lift at dusk'}</span><i aria-hidden="true" />
            <button type="button" aria-expanded={detail} aria-controls="worksite-figure" className={styles.lens} onClick={() => setDetail(v => !v)}>
              <FieldIcon name={detail ? 'arrow' : 'search'} size={14}/> {detail ? 'Full worksite' : 'Detail view'}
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
