import { useEffect, useReducer, useRef, useState } from 'react';
import TradeMotion from './TradeMotion';
import styles from './WorksitePlate.module.css';

const trades = [
  { id: 'plumbing', alt: 'A plumber kneels beside a copper pipe and tightens a fitting with a wrench.' },
  { id: 'electrical', alt: 'An electrician in safety glasses checks a breaker panel with a test probe.' },
  { id: 'masonry', alt: 'A mason places a brick alongside a trowel and fresh mortar.' },
  { id: 'construction', alt: 'A builder signals as a tower crane lifts a steel beam.' },
];
const bit = (index) => 1 << index;
const initial = { active: 0, outgoing: -1, waiting: null, mounted: 1, loaded: 0, failed: 0 };
const sizes = '(max-width: 660px) calc(91.2vw - 14px), (min-width: 1480px) 620px, calc(46vw - 36px)';
const lowMotion = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

const show = (state, index) => ({ ...state, active: index, outgoing: state.active, waiting: null });

function deck(state, { type, index, allowed = true }) {
  const mask = bit(index);
  switch (type) {
    case 'warm':
      return { ...state, mounted: state.mounted | mask };
    case 'advance':
      return (state.loaded & mask)
        ? show(state, index)
        : { ...state, waiting: index, mounted: state.mounted | mask };
    case 'load': {
      const loaded = { ...state, loaded: state.loaded | mask };
      return allowed && index === state.waiting ? show(loaded, index) : loaded;
    }
    case 'fail':
      return { ...state, failed: state.failed | mask, waiting: state.waiting === index ? null : state.waiting };
    case 'cancel':
      return state.waiting === null ? state : { ...state, waiting: null };
    default:
      return state;
  }
}

function nextAvailable(index, failed) {
  for (let step = 1; step < trades.length; step++) {
    const candidate = (index + step) % trades.length;
    if (!(failed & bit(candidate))) return candidate;
  }
  return index;
}

/** The frame exposes one picture at a time. Readiness and playback are separate
 * so an image finishing in the background never pushes a paused picture aside. */
export default function WorksitePlate() {
  const figure = useRef(null);
  const [state, dispatch] = useReducer(deck, initial);
  const [reduced, setReduced] = useState(lowMotion);
  const [stopped, setStopped] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [keyboard, setKeyboard] = useState(false);
  const [present, setPresent] = useState(!document.hidden);
  const [inView, setInView] = useState(() => !('IntersectionObserver' in window));
  const { active, outgoing, waiting, mounted, loaded, failed } = state;
  const next = nextAvailable(active, failed);
  const activeFailed = (failed & bit(active)) !== 0;
  const canRotate = !reduced && !stopped && !keyboard && !hovered && present && inView && next !== active;
  const rotating = canRotate && ((loaded & bit(active)) !== 0 || activeFailed);

  useEffect(() => {
    const media = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    const change = () => setReduced(lowMotion());
    const syncVisibility = () => setPresent(!document.hidden);
    media?.addEventListener?.('change', change);
    document.addEventListener('visibilitychange', syncVisibility);
    const observer = 'IntersectionObserver' in window
      ? new IntersectionObserver(([entry]) => setInView(entry.isIntersecting && entry.intersectionRatio >= .35), { threshold: [.35] })
      : null;
    if (observer && figure.current) observer.observe(figure.current);
    return () => {
      observer?.disconnect();
      media?.removeEventListener?.('change', change);
      document.removeEventListener('visibilitychange', syncVisibility);
    };
  }, []);

  useEffect(() => {
    if (!rotating) {
      if (waiting !== null) dispatch({ type: 'cancel' });
      return undefined;
    }
    if (waiting !== null) return undefined;
    const warm = window.setTimeout(() => dispatch({ type: 'warm', index: next }), activeFailed ? 0 : 1400);
    const turn = window.setTimeout(() => dispatch({ type: 'advance', index: next }), activeFailed ? 120 : 4500);
    return () => { window.clearTimeout(warm); window.clearTimeout(turn); };
  }, [active, activeFailed, next, rotating, waiting]);

  return (
    <figure
      className={styles.deck}
      ref={figure}
      role="region"
      aria-roledescription="carousel"
      aria-label="Trades on Rozgar"
      data-active-trade={trades[active].id}
      onPointerEnter={(event) => { if (event.pointerType === 'mouse') setHovered(true); }}
      onPointerLeave={(event) => { if (event.pointerType === 'mouse') setHovered(false); }}
    >
      <div className={styles.mat}>
        <div className={styles.stage} id="worksite-figure" aria-live="off">
          {trades.map(({ id, alt }, index) => (mounted & bit(index)) !== 0 && (
            <div
              key={id}
              className={styles.shot}
              data-active={index === active}
              data-shot={index === outgoing ? 'out' : index === active && outgoing !== -1 ? 'in' : undefined}
            >
              <img
                src={`/brand/trade-${id}-640.webp`}
                srcSet={`/brand/trade-${id}-640.webp 640w, /brand/trade-${id}-1240.webp 1240w`}
                sizes={sizes}
                alt={alt}
                width="640"
                height="533"
                aria-hidden={index !== active}
                fetchpriority={index === 0 ? 'high' : 'low'}
                decoding="async"
                onLoad={() => dispatch({ type: 'load', index, allowed: canRotate && !document.hidden })}
                onError={() => dispatch({ type: 'fail', index })}
              />
              {!reduced && (index === active || index === outgoing) && <TradeMotion trade={id} playing={canRotate && (loaded & bit(index)) !== 0 && index === active} />}
            </div>
          ))}
        </div>
        {!reduced && <button
          type="button"
          className={styles.pause}
          aria-label="Pause automatic image changes"
          aria-controls="worksite-figure"
          aria-pressed={stopped}
          onFocus={() => setKeyboard(true)}
          onBlur={() => setKeyboard(false)}
          // A press is an explicit choice, so it replaces the "paused because focused" state. Without this, a
          // mouse or touch user who presses again to resume would stay paused while the button keeps focus.
          onClick={() => { setStopped((value) => !value); setKeyboard(false); }}
        />}
      </div>
    </figure>
  );
}
