import { useCallback, useEffect, useRef, useState } from 'react';
import FieldIcon from '../FieldIcon';
import styles from './film.module.css';

const FILM = '/brand/rozgar-assembly.mp4';
const REVEAL_THRESHOLD = .45;
const RUN_TIME = 5;

const controls = {
  still: ['play', 'Play film'], loading: ['pause', 'Cancel load'],
  playing: ['pause', 'Pause film'], buffering: ['pause', 'Pause film'], paused: ['play', 'Play film'],
  ended: ['replay', 'Replay film'], error: ['replay', 'Retry film'],
};

export default function BrandFilm() {
  const panel = useRef(null);
  const player = useRef(null);
  const [state, setState] = useState('still');
  const [elapsed, setElapsed] = useState(0);
  // Separate intent from media events: a late response must not undo a pause,
  // consume the reveal out of view, or issue a second automatic request.
  const film = useRef({ attempted: false, source: false, ready: false, started: false, ticket: 0, intent: null, visibility: null });

  const releaseMedia = useCallback((next) => {
    const video = player.current;
    const current = film.current;
    Object.assign(current, { source: false, ready: false, started: false, intent: null, ticket: current.ticket + 1 });
    video.removeAttribute('src');
    video.preload = 'none';
    video.load(); // Reset the failed or abandoned media so the original poster stays visible.
    setElapsed(0);
    setState(next);
  }, []);

  const startPlayback = useCallback((gesture = false) => {
    const video = player.current;
    const current = film.current;
    if (!video || !current.intent || !current.source || current.started || document.hidden) return;
    if (!gesture && (!current.ready || !(current.visibility >= REVEAL_THRESHOLD))) return;
    current.started = true;
    const ticket = ++current.ticket;
    video.play()?.catch((error) => {
      if (ticket !== current.ticket || !player.current) return;
      if (error?.name === 'NotSupportedError') {
        releaseMedia('error');
        return;
      }
      current.started = false;
      current.intent = null;
      setState('paused'); // Browser audio/autoplay policies still leave a deliberate Play action.
    });
  }, [releaseMedia]);

  const requestMedia = useCallback((intent) => {
    const video = player.current;
    Object.assign(film.current, { attempted: true, source: true, intent });
    setState('loading');
    video.preload = 'auto';
    video.src = FILM;
    // Keep a manual start inside the gesture. Some browsers delay loadeddata
    // when saving data and some reject play() called after the gesture ends.
    if (intent === 'manual') startPlayback(true);
  }, [startPlayback]);

  const suspendPlayback = useCallback((forgetIntent = false) => {
    const current = film.current;
    if (forgetIntent) current.intent = null;
    if (!current.started) return;
    current.started = false;
    current.ticket += 1;
    player.current?.pause();
    setState('paused');
  }, []);

  useEffect(() => {
    const motion = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    const data = window.matchMedia?.('(prefers-reduced-data: reduce)');
    const connection = navigator.connection;
    const prefersStill = () => !motion || motion.matches || data?.matches || connection?.saveData;
    const stopIfNeeded = () => {
      if (!prefersStill()) return;
      if (film.current.source && !film.current.ready) releaseMedia('still');
      else suspendPlayback(true);
    };
    const inView = () => {
      if (document.hidden || film.current.visibility < REVEAL_THRESHOLD) return;
      if (!film.current.attempted && !prefersStill()) requestMedia('auto');
      else startPlayback();
    };
    const observer = window.IntersectionObserver ? new window.IntersectionObserver(([entry]) => {
      const current = film.current;
      current.visibility = entry.isIntersecting ? entry.intersectionRatio : 0;
      if (current.visibility >= REVEAL_THRESHOLD) inView();
      else if (current.visibility === 0 || current.intent === 'auto') suspendPlayback();
    }, { threshold: [0, REVEAL_THRESHOLD] }) : null;
    const tabVisibility = () => { if (document.hidden) suspendPlayback(); else inView(); };

    observer?.observe(panel.current);
    document.addEventListener('visibilitychange', tabVisibility);
    motion?.addEventListener?.('change', stopIfNeeded);
    data?.addEventListener?.('change', stopIfNeeded);
    connection?.addEventListener?.('change', stopIfNeeded);
    return () => {
      observer?.disconnect();
      document.removeEventListener('visibilitychange', tabVisibility);
      motion?.removeEventListener?.('change', stopIfNeeded);
      data?.removeEventListener?.('change', stopIfNeeded);
      connection?.removeEventListener?.('change', stopIfNeeded);
    };
  }, [releaseMedia, requestMedia, startPlayback, suspendPlayback]);

  const readyToPlay = () => {
    if (!film.current.source) return;
    film.current.ready = true;
    startPlayback();
  };
  const toggle = () => {
    if (state === 'loading') { releaseMedia('still'); return; }
    if (state === 'playing' || state === 'buffering') { suspendPlayback(true); return; }
    if (!film.current.source) { requestMedia('manual'); return; }
    if (state === 'ended') {
      player.current.currentTime = 0;
      setElapsed(0);
    }
    film.current.intent = 'manual';
    setState('loading');
    startPlayback(true);
  };
  const finish = () => {
    Object.assign(film.current, { started: false, intent: null });
    setElapsed(RUN_TIME);
    setState('ended');
  };
  const observePause = () => {
    const video = player.current;
    if (!film.current.source || !video?.paused) return;
    if (video.ended) { finish(); return; }
    film.current.started = false;
    setState('paused');
  };
  const status = state === 'error' ? 'Film unavailable' : state === 'loading' ? 'Film loading' : state === 'buffering' ? 'Film buffering' : '';
  const [icon, label] = controls[state];

  return <figure className={styles.instrument}>
    <figcaption className={styles.rail}>
      <span className={styles.serial}><span className={styles.chip} aria-hidden="true" />Fig. 02</span>
      <span className={styles.rule} aria-hidden="true" />
      <span className={styles.plateTitle}>The Rozgar mark</span>
    </figcaption>
    <div className={styles.gate} data-running={(state === 'playing' || state === 'buffering') || undefined}>
      <div ref={panel} className={styles.aperture}>
        <video ref={player} className={styles.video} width="640" height="360" muted playsInline preload="none"
          poster="/brand/rozgar-assembly-poster.webp"
          aria-label="The two parts of the Rozgar mark assembling"
          onLoadedData={readyToPlay} onCanPlay={readyToPlay}
          onPlaying={() => { if (film.current.started) setState('playing'); }} onPause={observePause}
          onWaiting={() => { if (film.current.started) setState((previous) => previous === 'playing' ? 'buffering' : previous); }}
          onTimeUpdate={(event) => { if (film.current.source) setElapsed(Math.min(RUN_TIME, Math.floor(event.currentTarget.currentTime))); }}
          onEnded={finish} onError={() => { if (film.current.source) releaseMedia('error'); }} />
      </div>
    </div>
    <div className={styles.deck}>
      <div className={styles.readout}>
        <span role="status" className={styles.status}>{status}</span>
        {!status && <span className={styles.frameCount} aria-hidden="true">
          <span className={styles.fiducial} style={{ '--film-elapsed': elapsed / RUN_TIME }} />
          {state === 'still' ? '121 frames' : `${`0${elapsed}`.slice(-2)} / 05 sec`}
        </span>}
      </div>
      <button className={styles.control} type="button" onClick={toggle}>
        <FieldIcon size={14} name={icon}/>{label}
      </button>
    </div>
  </figure>;
}
