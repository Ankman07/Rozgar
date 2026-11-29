import { useEffect, useRef } from 'react';
import styles from './film.module.css';

const MARK = '/brand/rozgar-mark.png';

export default function BrandFilm() {
  const plate = useRef(null);

  useEffect(() => {
    const element = plate.current;
    const preference = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (!preference || !window.requestAnimationFrame) return undefined;

    let frame;
    let listening = false;
    let previous;
    const measure = () => {
      frame = undefined;
      const { top, height } = element.getBoundingClientRect();
      const viewport = window.innerHeight;
      const travel = document.documentElement.scrollHeight - viewport;
      const start = viewport * .95;
      // The last section has less scrolling room on tall screens. Put its
      // final alignment inside the space the visitor can naturally reach.
      const lowestTop = top + window.scrollY - travel;
      const end = Math.min(start - 28, Math.max(viewport * .42, lowestTop + 16));
      const next = travel > 0 && height > 0
        ? Math.min(1, Math.max(0, (start - top) / (start - end)))
        : 1;
      const rounded = Math.round(next * 10000) / 10000;
      if (rounded !== previous) {
        element.style.setProperty('--join', rounded);
        previous = rounded;
      }
      if (!element.hasAttribute('data-scrubbing')) element.setAttribute('data-scrubbing', '');
    };
    const schedule = () => { if (frame === undefined) frame = window.requestAnimationFrame(measure); };
    // The component has an exact static mark without JS. Scroll only
    // enqueues a frame; it never scrolls, blocks input, or rerenders React.
    const disconnect = () => {
      if (frame !== undefined) {
        window.cancelAnimationFrame(frame);
        frame = undefined;
      }
      if (!listening) return;
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      window.visualViewport?.removeEventListener('resize', schedule);
      listening = false;
    };
    const updatePreference = () => {
      if (preference.matches) {
        disconnect();
        element.removeAttribute('data-scrubbing');
        element.style.removeProperty('--join');
        previous = undefined;
        return;
      }
      if (!listening) {
        window.addEventListener('scroll', schedule, { passive: true });
        window.addEventListener('resize', schedule);
        window.visualViewport?.addEventListener('resize', schedule);
        listening = true;
      }
      schedule();
    };

    updatePreference();
    preference.addEventListener?.('change', updatePreference);
    return () => {
      disconnect();
      preference.removeEventListener?.('change', updatePreference);
    };
  }, []);

  return (
    <div className={styles.plate} ref={plate} role="img" aria-label="The orange and navy halves of the Rozgar mark join into an R">
      <div className={styles.register} aria-hidden="true" />
      <div className={styles.mark} aria-hidden="true">
        <img src={MARK} alt="" width="504" height="541" loading="lazy" decoding="async" />
        <img className={`${styles.leaf} ${styles.orange}`} src={MARK} alt="" width="504" height="541" loading="lazy" decoding="async" />
        <img className={`${styles.leaf} ${styles.navy}`} src={MARK} alt="" width="504" height="541" loading="lazy" decoding="async" />
      </div>
    </div>
  );
}
