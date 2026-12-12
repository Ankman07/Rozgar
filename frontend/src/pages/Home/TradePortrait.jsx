import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Aperture, ArrowDown, ArrowLeft, ArrowRight, ArrowUpRight, Pause, Play } from 'lucide-react';
import CinemaAir from './CinemaAir';
import styles from './portrait.module.css';

const plates = [
  ['plumbing', 'Plumbing', 'A plumber with a pipe wrench over her shoulder'],
  ['electrical', 'Electrical', 'An electrician adjusting his safety glasses'],
  ['masonry', 'Masonry', 'A mason holding a steel trowel'],
  ['construction', 'Construction', 'A site engineer wearing a radio headset and carrying plans'],
];
const asset = (index, cinema) => '/editions/' + plates[index][0] + (cinema ? '-film' : '') + '.webp';
const sizes = '(max-width: 720px) 95vw, 50vw';
const sources = index => '/editions/' + plates[index][0] + '-small.webp 730w, ' + asset(index, false) + ' 1254w';
const interval = 5000;
const motionQuery = '(prefers-reduced-motion: reduce)';
const step = (index, direction) => (index + direction + plates.length) % plates.length;

function usePlayback(stage) {
  const [reduced, setReduced] = useState(() => !!window.matchMedia?.(motionQuery).matches);
  const [visible, setVisible] = useState(!document.hidden);
  const [inView, setInView] = useState(() => !window.IntersectionObserver);
  useEffect(() => {
    const media = window.matchMedia?.(motionQuery);
    const motion = () => setReduced(media.matches);
    const visibility = () => setVisible(!document.hidden);
    const observer = window.IntersectionObserver && new IntersectionObserver(([entry]) => {
      setInView(entry.isIntersecting && entry.intersectionRatio >= .3);
    }, { threshold: .3 });
    observer?.observe(stage.current);
    media?.addEventListener?.('change', motion);
    document.addEventListener('visibilitychange', visibility);
    return () => {
      observer?.disconnect();
      media?.removeEventListener?.('change', motion);
      document.removeEventListener('visibilitychange', visibility);
    };
  }, [stage]);
  return { reduced, active: inView && visible && !reduced };
}

export default function TradePortrait({ children, onMode }) {
  const stage = useRef(null);
  const swipe = useRef(null);
  const { active, reduced } = usePlayback(stage);
  const [paused, setPaused] = useState(false);
  const [reading, setReading] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [choice, select] = useState({ index: 0, cinema: true });
  const [frame, setFrame] = useState(choice);
  const [last, setLast] = useState(null);
  const [error, setError] = useState(false);
  const [unavailable, setUnavailable] = useState([]);
  const [id, name] = plates[frame.index];
  const playing = active && !paused && !reading && !hovered;
  const turn = direction => select(prev => ({
    index: step(prev.index, direction), cinema: prev.cinema, direction,
  }));
  const toggle = () => select({ index: frame.index, cinema: !frame.cinema });
  const pending = frame.index !== choice.index || frame.cinema !== choice.cinema;

  // The interval starts again after a successful manual or timed change. The job
  // link must never move under a reader's pointer or keyboard focus.
  useEffect(() => {
    if (!playing || pending) return;
    let index = step(frame.index, 1);
    while (index !== frame.index && unavailable.includes(asset(index, frame.cinema))) index = step(index, 1);
    if (index === frame.index) return;
    const timer = window.setTimeout(() => {
      if (!document.hidden) select({ index, cinema: frame.cinema, direction: 1, automatic: true });
    }, interval);
    return () => window.clearTimeout(timer);
  }, [frame, playing, pending, unavailable]);

  // Only swap the picture and its link together once the incoming file is ready.
  const cancelled = pending && choice.automatic && !playing;
  useEffect(() => {
    if (!pending) return;
    if (cancelled) { select(frame); return; }
    setError(false);
    const { index, cinema } = choice;
    const url = asset(index, cinema);
    const buffer = new Image();
    buffer.onload = () => {
      setLast(reduced ? null : frame);
      setFrame(choice);
      onMode(cinema);
      if (unavailable.includes(url)) setUnavailable(unavailable.filter(path => path !== url));
    };
    buffer.onerror = () => {
      if (choice.automatic) setUnavailable([...unavailable, url]);
      else setError(true);
      select(frame);
    };
    if (!cinema) {
      buffer.sizes = sizes;
      buffer.srcset = sources(index);
    }
    buffer.src = url;
    return () => { buffer.onload = buffer.onerror = null; };
  }, [choice, frame, pending, cancelled, reduced, unavailable, onMode]);

  const start = e => {
    if (!e.isPrimary || e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    swipe.current = { x: e.clientX, y: e.clientY };
  };
  const finish = e => {
    if (!swipe.current || !e.isPrimary) return;
    const { x, y } = swipe.current;
    swipe.current = null;
    if (e.type === 'pointerup' && Math.abs(e.clientX - x) > Math.max(40, Math.abs(e.clientY - y))) {
      turn(e.clientX < x ? 1 : -1);
    }
  };
  const keys = event => {
    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      event.preventDefault();
      turn(event.key === 'ArrowRight' ? 1 : -1);
    }
  };

  const print = (plate, previous) => {
    const url = asset(plate.index, plate.cinema);
    return <div key={url} className={styles.visual} data-old={previous} data-film={plate.cinema}
      aria-hidden={previous} onAnimationEnd={e => { if (previous && e.target === e.currentTarget) setLast(null); }}>
      <img src={url} alt={previous ? '' : plates[plate.index][2]} draggable="false" fetchpriority="high" decoding="async"
        srcSet={plate.cinema ? undefined : sources(plate.index)} sizes={plate.cinema ? undefined : sizes} />
    </div>;
  };

  return <section className={styles.hero} aria-labelledby="hero-title" data-cinema={frame.cinema}>
    <div className={styles.spread}>
      {children}
      <div className={styles.stage} ref={stage} id="trade-scene" onPointerDown={start}
        onPointerUp={finish} onPointerCancel={finish} onLostPointerCapture={finish}>
        <div className={styles.layers} data-direction={frame.direction}>
          {last && print(last, true)}
          {print(frame, false)}
          {frame.cinema && <>{active && !paused && <CinemaAir key={id} />}<div className={styles.atmosphere} /></>}
        </div>
      </div>
    </div>
    <div className={styles.rail}>
      <a href="#trades" className={styles.scroll}><ArrowDown size={18} /> Scroll to explore</a>
      <button type="button" className={styles.mode} onClick={toggle} aria-pressed={frame.cinema} aria-label="Cinema mode">
        <Aperture size={19} strokeWidth={1.7}/><span>Cinema<span> mode</span></span>
        <i aria-hidden="true" />
      </button>
      <div className={styles.controls} role="group" aria-label="Trade portraits" onKeyDown={keys}>
        <div className={styles.meter} aria-hidden="true" style={{ '--interval': interval + 'ms' }}>
          {plates.map(([key], index) => <span key={key} data-selected={index === frame.index}>
            {index === frame.index && playing && <i key={String(frame.cinema)} />}
          </span>)}
        </div>
        <div className={styles.caption} aria-live={playing ? 'off' : 'polite'}
          onFocus={() => setReading(true)} onBlur={() => setReading(false)}
          onPointerEnter={e => { if (e.pointerType === 'mouse') setHovered(true); }}
          onPointerLeave={() => setHovered(false)}>
          <Link to={'/jobs?q=' + id} aria-label={'Browse ' + name.toLowerCase() + ' jobs'}>
            <span key={id}>{name}</span><ArrowUpRight size={15}/>
          </Link>
        </div>
        <div className={styles.arrows}>
          <button type="button" aria-label="Previous trade" onClick={() => turn(-1)}><ArrowLeft /></button>
          {!reduced && <button type="button" className={styles.pause} aria-controls="trade-scene"
            aria-label={paused ? 'Resume trade rotation' : 'Pause trade rotation'} onClick={() => setPaused(value => !value)}>
            {paused ? <Play fill="currentColor" /> : <Pause fill="currentColor" />}
          </button>}
          <button type="button" aria-label="Next trade" onClick={() => turn(1)}><ArrowRight /></button>
        </div>
      </div>
      {error && <span className={styles.error} role="alert">Portrait unavailable. Please try again.</span>}
    </div>
  </section>;
}
