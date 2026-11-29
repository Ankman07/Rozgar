import { useEffect, useRef, useState } from 'react';
import FieldIcon from '../FieldIcon';
import styles from './film.module.css';

// Only fetch the supplied film once it is in view; a deliberate press can override a still preference.
export default function BrandFilm() {
  const panel = useRef(null);
  const player = useRef(null);
  const [load, setLoad] = useState(false);
  const [state, setState] = useState('still');
  const playRequested = useRef(false);
  useEffect(() => {
    if (!window.matchMedia || !window.IntersectionObserver) return undefined;
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const data = window.matchMedia('(prefers-reduced-data: reduce)');
    const connection = navigator.connection;
    const prefersStill = () => motion.matches || data.matches || connection?.saveData;
    const stopIfNeeded = () => { if (prefersStill()) { playRequested.current = false; player.current?.pause(); } };
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        if (!prefersStill()) { playRequested.current = true; setLoad(true); }
        observer.disconnect();
      }
    }, { threshold: .45 });
    observer.observe(panel.current);
    motion.addEventListener?.('change', stopIfNeeded); data.addEventListener?.('change', stopIfNeeded);
    connection?.addEventListener?.('change', stopIfNeeded);
    return () => { observer.disconnect(); motion.removeEventListener?.('change', stopIfNeeded); data.removeEventListener?.('change', stopIfNeeded); connection?.removeEventListener?.('change', stopIfNeeded); };
  }, []);
  const play = () => {
    const video = player.current;
    if (video) video.play()?.catch(() => setState('still'));
  };
  const toggle = () => {
    if (!load) { playRequested.current = true; setLoad(true); return; }
    if (state === 'playing') { playRequested.current = false; player.current.pause(); } else { playRequested.current = true; if (state === 'ended') player.current.currentTime = 0; play(); }
  };
  return <figure className={styles.instrument}>
    <figcaption className={styles.rail}>
      <span className={styles.serial}><span className={styles.chip} aria-hidden="true" />Fig. 02</span>
      <span className={styles.rule} aria-hidden="true" />
      <span className={styles.plateTitle}>The Rozgar mark</span>
    </figcaption>
    <div className={styles.gate}>
      <div ref={panel} className={styles.aperture}>
        <video ref={player} className={styles.video} width="640" height="360" muted playsInline preload={load ? 'auto' : 'none'}
          poster="/brand/rozgar-assembly-poster.webp" src={load ? '/brand/rozgar-assembly.mp4' : undefined}
          aria-label="The two parts of the Rozgar mark assembling"
          onLoadedData={() => { if (playRequested.current) play(); }}
          onPlay={() => setState('playing')} onPause={() => setState(player.current?.ended ? 'ended' : 'paused')}
          onEnded={() => setState('ended')} onError={() => setState('error')} />
      </div>
    </div>
    <div className={styles.deck}>
      <span className={styles.frameCount} aria-hidden="true"><span className={styles.fiducial} />121 frames</span>
      {state !== 'error' && <button className={styles.control} type="button" onClick={toggle}>
        <FieldIcon size={14} name={state === 'playing' ? 'pause' : state === 'ended' ? 'replay' : 'play'}/>
        {state === 'playing' ? 'Pause film' : state === 'ended' ? 'Replay film' : 'Play film'}
      </button>}
    </div>
  </figure>;
}
