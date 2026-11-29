import styles from './WorksitePlate.module.css';

/** Hand-drawn field illustration. Embedded CSS settles into a still within 3.4s.
 * No JS timeline, font, canvas, tracking, web request to a third party, or gesture
 * is needed to see the scene. Reduced-motion users see the complete still. */
export default function WorksitePlate({ detail = false }) {
  return (
    <picture className={styles.frame}>
      {/* Some browsers evaluate a referenced SVG's media queries independently. Choose the
          animation-free drawing here, using the actual page's motion preference. */}
      <source media="(prefers-reduced-motion: reduce)" srcSet="/brand/worksite-plate-still.svg" />
      <img
        className={styles.plate}
        src="/brand/worksite-plate.svg"
        width="620"
        height="520"
        decoding="async"
        alt={detail
          ? 'Close-up of a tower crane trolley, its slings and a suspended steel beam above the roof.'
          : 'Worksite in section: a crane lowers a saffron steel beam above three workers.'}
      />
    </picture>
  );
}
