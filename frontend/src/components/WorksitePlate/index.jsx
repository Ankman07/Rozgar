import styles from './WorksitePlate.module.css';

/** Hand-drawn field illustration. Embedded CSS settles into a still within 3.1s.
 * No JS timeline, font, canvas, tracking, web request to a third party, or gesture
 * is needed to see the scene. Reduced-motion users see the complete still. */
export default function WorksitePlate() {
  return (
    <img
      className={styles.plate}
      src="/brand/worksite-plate.svg"
      width="620"
      height="520"
      decoding="async"
      alt="Worksite in section: a crane lowers a saffron beam above two builders at work."
    />
  );
}
