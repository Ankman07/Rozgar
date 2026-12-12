import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ArrowUp, ArrowUpRight, Blocks, Bolt, Cable, ChevronDown, Construction, Hammer, Menu, Wrench } from 'lucide-react';
import { useAuth, homeFor } from '../../auth/AuthContext';
import Brand from '../../components/Brand';
import BrandFilm from '../../components/BrandFilm';
import WorksitePlate from '../../components/WorksitePlate';
import FieldGuide from './FieldGuide';
import TradePortrait from './TradePortrait';
import styles from './home.module.css';

const trades = [
  ['Plumbing', Wrench], ['Electrical', Cable], ['Masonry', Blocks],
  ['Construction', Construction], ['Welding', Bolt], ['Carpentry', Hammer],
];
const tradePath = name => '/jobs?q=' + name.toLowerCase();

const Overline = ({ children }) => <span className={styles.eyebrow}><i aria-hidden="true" />{children}</span>;

function Navigation({ dashboard }) {
  const [open, setOpen] = useState(false);
  const header = useRef(null);
  const menu = useRef(null);
  const toggle = useRef(null);
  const close = () => setOpen(false);
  useEffect(() => {
    if (!open) return;
    menu.current.querySelector('a').focus({ preventScroll: true });
    const dismiss = e => { if (!header.current?.contains(e.target)) setOpen(false); };
    document.addEventListener('pointerdown', dismiss);
    return () => document.removeEventListener('pointerdown', dismiss);
  }, [open]);
  return <header className={styles.navbar} id="top" ref={header} onKeyDown={e => {
    if (e.key === 'Escape' && open) { close(); toggle.current.focus(); }
  }} onBlur={e => { if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) close(); }}>
    <div className={styles.navInner}>
      <Brand />
      <nav id="home-menu" ref={menu} className={styles.primaryNav} data-open={open} aria-label="Main" onClick={close}>
        <Link to="/jobs">Browse jobs</Link>
        <a href="#trades">Trades <ChevronDown size={14}/></a>
        <a href="#pathways">How it works</a>
        {!dashboard && <Link className={styles.mobileSignup} to="/signup">Sign up <ArrowUpRight size={17}/></Link>}
      </nav>
      <div className={styles.account}>
        {dashboard ? <Link className={styles.navButton} to={dashboard}>Dashboard <ArrowUpRight size={17}/></Link>
          : <><Link className={styles.login} to="/login">Log in</Link><Link className={styles.navButton} to="/signup">Sign up <ArrowUpRight size={17}/></Link></>}
        <button type="button" ref={toggle} className={styles.menu} aria-expanded={open}
          aria-controls="home-menu" aria-label={open ? 'Close menu' : 'Open menu'}
          onClick={() => setOpen(!open)}><Menu aria-hidden="true" /></button>
      </div>
    </div>
  </header>;
}

export default function Home() {
  const { user } = useAuth();
  const dashboard = user ? homeFor(user.role) : null;
  const contractorEntry = user?.role === 'contractor' ? '/dashboard?section=jobs' : dashboard || '/signup?role=contractor';
  const contractorAction = user && user.role !== 'contractor' ? (user.role === 'admin' ? 'Open admin panel' : 'My dashboard') : 'Post a job';
  const [cinema, setCinema] = useState(true);
  return <div className={styles.root}>
    <a className={styles.skip} href="#work-main">Skip to content</a>
    <Navigation dashboard={dashboard} />
    <main id="work-main" tabIndex="-1">
      <TradePortrait onMode={setCinema}>
        <div className={styles.heroCopy} data-film={cinema}>
          <Overline>India’s work exchange</Overline>
          <h1 id="hero-title">
            <span><b>Good work.</b></span>{' '}
            <span><b>Within reach<i>.</i></b></span>
          </h1>
          <p className={styles.lead}>Find work by trade, location and pay. Or post a job and hire skilled workers.</p>
          <div className={styles.heroButtons}>
            <Link className={styles.primary} to="/jobs">Find work <ArrowRight size={21}/></Link>
            <Link className={styles.secondary} to={contractorEntry}>{contractorAction} <ArrowUpRight size={20}/></Link>
          </div>
        </div>
      </TradePortrait>
      <section id="trades" className={styles.directory} aria-labelledby="directory-title">
        <div className={styles.inner}>
          <div className={styles.sectionHead}>
            <div><Overline>Trade index</Overline><h2 id="directory-title">Browse by trade<i>.</i></h2></div>
            <Link to="/jobs">All jobs <ArrowUpRight size={20}/></Link>
          </div>
          <nav className={styles.trades} aria-label="Browse jobs by trade">
            {trades.map(([trade, Icon], i) => <Link key={trade} to={tradePath(trade)}>
              <span className={styles.digits} aria-hidden="true">0{i+1}<ArrowUpRight size={18}/></span>
              <Icon className={styles.tool} size={44} strokeWidth={1.4} />
              <span className={styles.roll}>
                <span>{trade}</span><span aria-hidden="true">{trade}</span>
              </span>
            </Link>)}
          </nav>
          <p className={styles.note}>No account needed to browse jobs.</p>
        </div>
      </section>
      <section className={styles.pathways} id="pathways" aria-labelledby="paths-title">
        <div className={styles.inner}>
          <Overline>Field guide</Overline><h2 id="paths-title">How it works<i>.</i></h2>
          <div className={styles.guide}>
            <FieldGuide contractorEntry={contractorEntry} contractorAction={contractorAction} />
            <WorksitePlate />
          </div>
        </div>
      </section>
      <section className={styles.filmBand} aria-labelledby="film-title">
        <div className={styles.filmInner}>
          <div className={styles.filmCopy}>
            <h2 id="film-title">Two sides.<br/>One mark<i>.</i></h2>
            <p>One part for the worker. One for the contractor. Our R takes shape when they meet.</p>
            <Link className={styles.primary} to={dashboard || '/signup'}>{dashboard ? 'Dashboard' : 'Get started'} <ArrowUpRight size={20}/></Link>
          </div><BrandFilm />
        </div>
      </section>
    </main>
    <footer className={styles.footer}>
      <div className={styles.footerInner}><Brand inverse/>
        <p>A job-matching portfolio demo. Use fictional details when registering.</p>
        <nav aria-label="Footer"><Link to="/jobs">Browse jobs</Link><Link to={dashboard || '/login'}>{user ? 'Dashboard' : 'Log in'}</Link><a href="#top" aria-label="Back to top"><ArrowUp /></a></nav>
      </div>
    </footer>
  </div>;
}
