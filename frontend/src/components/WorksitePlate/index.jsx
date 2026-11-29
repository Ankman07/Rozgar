import { useEffect, useReducer, useRef, useState } from 'react';
import FieldIcon from '../FieldIcon';
import styles from './WorksitePlate.module.css';

const trades = [
  { id: 'plumbing', label: 'Plumbing', alt: 'A kneeling plumber turns a wrench on a copper fitting.' },
  { id: 'electrical', label: 'Electrical', alt: 'A technician checks the wiring inside a blue switch cabinet with a test probe.' },
  { id: 'masonry', label: 'Masonry', alt: 'A mason spreads mortar with a trowel along a string line.' },
  { id: 'construction', label: 'Construction', alt: 'A builder signals to a tower crane lifting a steel beam above a scaffold.' },
];
const delay = 4500;
const bit = (index) => 1 << index;
const initial = { active: 0, previous: -1, direction: 'forward', pending: 0, pendingDirection: 'forward', mounted: 1, loaded: 0, failed: 0 };

const show = (state, index, direction) => index === state.active
  ? state
  : { ...state, active: index, previous: state.active, direction };

function deck(state, { type, index, direction = 'forward' }) {
  const mask = bit(index);
  switch (type) {
    case 'prepare':
      return { ...state, mounted: state.mounted | mask };
    case 'select':
      if (state.failed & mask) return state;
      return state.loaded & mask
        ? show({ ...state, pending: index, pendingDirection: direction }, index, direction)
        : { ...state, mounted: state.mounted | mask, pending: index, pendingDirection: direction };
    case 'load':
      return index === state.pending
        ? show({ ...state, loaded: state.loaded | mask }, index, state.pendingDirection)
        : { ...state, loaded: state.loaded | mask };
    case 'fail':
      return { ...state, failed: state.failed | mask, pending: index === state.pending ? state.active : state.pending };
    default:
      return state;
  }
}

function nextAvailable(index, step, failed) {
  for (let offset = 1; offset < trades.length; offset++) {
    const candidate = (index + step * offset + trades.length) % trades.length;
    if (!(failed & bit(candidate))) return candidate;
  }
  return index;
}

const reducedMotion = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** Start with one fast local still. The next still is warmed only in view;
 * an image replaces the current one once it loads, not on a blank timer tick. */
export default function WorksitePlate() {
  const figure = useRef(null);
  const [state, dispatch] = useReducer(deck, initial);
  const [reduced, setReduced] = useState(reducedMotion);
  const [playing, setPlaying] = useState(true);
  const [hovered, setHovered] = useState(false);
  const [present, setPresent] = useState(!document.hidden);
  const [inView, setInView] = useState(() => !('IntersectionObserver' in window));
  const { active, pending, mounted, loaded, failed } = state;
  const next = nextAvailable(active, 1, failed);
  const previous = nextAvailable(active, -1, failed);
  const rotating = playing && !reduced && present && inView && !hovered && (loaded & bit(active)) !== 0 && next !== active;

  useEffect(() => {
    const media = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    const change = () => setReduced(reducedMotion());
    const syncVisibility = () => setPresent(!document.hidden);
    media?.addEventListener('change', change);
    document.addEventListener('visibilitychange', syncVisibility);
    const observer = 'IntersectionObserver' in window
      ? new IntersectionObserver(([entry]) => setInView(entry.isIntersecting && entry.intersectionRatio >= .35), { threshold: [.35] })
      : null;
    if (observer && figure.current) observer.observe(figure.current);
    return () => {
      observer?.disconnect();
      media?.removeEventListener('change', change);
      document.removeEventListener('visibilitychange', syncVisibility);
    };
  }, []);

  useEffect(() => {
    if (!rotating || pending !== active) return undefined;
    const warm = window.setTimeout(() => dispatch({ type: 'prepare', index: next }), 850);
    const turn = window.setTimeout(() => dispatch({ type: 'select', index: next }), delay);
    return () => { window.clearTimeout(warm); window.clearTimeout(turn); };
  }, [active, next, pending, rotating]);

  const choose = (index, direction) => {
    setPlaying(false);
    dispatch({ type: 'select', index, direction });
  };
  const stopForKeyboard = (event) => {
    // Touch/pointer focus doesn't cancel a just-pressed play/pause control; native
    // keyboard and assistive focus stop passive motion before someone reads it.
    if (!event.currentTarget.contains(event.relatedTarget) && event.target.matches(':focus-visible')) setPlaying(false);
  };

  return (
    <figure
      className={styles.deck}
      ref={figure}
      role="region"
      aria-roledescription="carousel"
      aria-label="Trades on Rozgar"
      data-active-trade={trades[active].id}
      onFocusCapture={stopForKeyboard}
      onPointerEnter={(event) => { if (event.pointerType === 'mouse') setHovered(true); }}
      onPointerLeave={(event) => { if (event.pointerType === 'mouse') setHovered(false); }}
    >
      <div className={styles.mat}>
        <div className={styles.stage} id="worksite-figure" data-direction={state.direction}>
          {trades.map(({ id, alt }, index) => (mounted & bit(index)) !== 0 && (
            <img
              key={id}
              src={`/brand/trade-${id}.svg`}
              alt={alt}
              width="620"
              height="520"
              aria-hidden={index !== active}
              data-shot={index === state.previous ? 'out' : index === active && state.previous !== -1 ? 'in' : undefined}
              fetchpriority={index === 0 ? 'high' : 'low'}
              decoding="async"
              onLoad={() => dispatch({ type: 'load', index })}
              onError={() => dispatch({ type: 'fail', index })}
            />
          ))}
        </div>
      </div>
      <figcaption className={styles.rail}>
        <div className={styles.caption} aria-live={rotating ? 'off' : 'polite'} aria-atomic="true">
          <span className={styles.trade}>{trades[active].label}</span>
          <span className={styles.sequence}><span className={styles.sr}>Trade </span>{active + 1} / {trades.length}</span>
        </div>
        <div className={styles.controls}>
          <button type="button" aria-label="Previous trade" aria-controls="worksite-figure" onClick={() => choose(previous, 'back')} disabled={previous === active}><FieldIcon name="arrow" size={19} className={styles.left} /></button>
          {!reduced && <button type="button" aria-label={playing ? 'Pause slideshow' : 'Play slideshow'} aria-controls="worksite-figure" onClick={() => setPlaying(value => !value)} disabled={next === active}><FieldIcon name={playing ? 'pause' : 'play'} size={18} /></button>}
          <button type="button" aria-label="Next trade" aria-controls="worksite-figure" onClick={() => choose(next, 'forward')} disabled={next === active}><FieldIcon name="arrow" size={19} /></button>
        </div>
      </figcaption>
    </figure>
  );
}
