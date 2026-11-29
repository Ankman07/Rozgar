import { useId } from 'react';
import styles from './tradeMotion.module.css';

// The four plates are composed at 6:5. These coordinates sit on the actual
// jaw, probe, mortar bed and sling, not on the carousel's outer frame.
function Plumbing() {
  return <>
    <g transform="translate(134 265)">
      <g className={styles.spanner}>
        <path d="M-12 18Q-31 15-31 3v-14q0-20 16-25l17-5 7 10-12 6Q-15-23-15-9v23Z" fill="var(--steel-matte)" stroke="var(--shadow-ink)" strokeWidth="2.7" strokeLinejoin="round"/>
        <path d="M-23 10v-19q0-19 19-24L3-35" fill="none" stroke="var(--steel-highlight)" strokeWidth="2.2" strokeLinecap="round"/>
        <path d="m6-38 25-11 9 13-23 12" fill="none" stroke="var(--metal-edge)" strokeWidth="3.4" strokeLinecap="round" />
        <path d="m-15-14 5 1m-5 4 5 1m-5 4 5 1" fill="none" stroke="var(--shadow-ink)" strokeWidth="1.3"/>
      </g>
      <path className={styles.ledger} d="M-47-34Q-28-58-4-59m-39 17q9-12 22-20" fill="none" stroke="var(--metal-shade)" strokeWidth="2" strokeLinecap="round" pathLength="1"/>
      <path className={styles.gripTick} d="M-35-32l-10-11m18 4-3-13M-38-22l-16-3" fill="none" stroke="var(--metal-light)" strokeWidth="2.1" strokeLinecap="round" pathLength="1"/>
    </g>
    <path className={styles.pipeTrace} d="M54 268h70q14 0 30 16 34 0 34 32v14" fill="none" stroke="var(--metal-light)" strokeWidth="4.2" strokeLinecap="round" pathLength="1"/>
    <path className={styles.seal} d="M121 275v16l4 3m24-24v19l-4 4" fill="none" stroke="var(--metal-edge)" strokeWidth="2.1" strokeLinecap="round"/>
  </>;
}

function Electrical() {
  return <>
    <g transform="translate(421 232)">
      <g className={styles.probe}>
        <path d="M3 1-5 5m13-7 20-2 4 2-2 4-22 3" fill="none" stroke="var(--steel-highlight)" strokeWidth="2.2" strokeLinecap="round"/>
        <path d="M28 0l25-4 6 1" stroke="var(--copper-strong)" strokeWidth="2.4" strokeLinecap="round"/>
      </g>
      <path className={styles.meterGlow} d="M1-2 15-4 17 2 2 4Z" fill="var(--signal-light)" opacity="0"/>
      <path className={styles.meterNeedle} d="M3 0 7-1l2 1 3-3 3 2" pathLength="1" stroke="var(--metal-light)" strokeWidth="1.25" strokeLinecap="round" strokeLinejoin="round" fill="none"/>
    </g>
    <path className={styles.currentTrack} d="M480 229l8-1 5-6m-9-36q-1-45 3-57 9-21 36-24l16-7" pathLength="1" fill="none" stroke="var(--signal-light)" strokeWidth="2.6" strokeLinecap="round" />
    <g transform="translate(491 217)">
      <path className={styles.relay} d="M-8 3 4 1m-11 6L4 5" pathLength="1" fill="none" stroke="var(--signal-mid)" strokeWidth="1.8" strokeLinecap="round" opacity="0"/>
      <circle className={styles.relayGlow} cx="-8" cy="11" r="3.5" fill="var(--signal-light)" opacity="0"/>
    </g>
  </>;
}

const mortarGrit = [[-59,0,1.5],[-51,3,2.4],[-43,4,1.4],[-36,7,2.7],[-29,8,1.6],[-24,9,2.6],[-17,12,1.3],[-9,16,2],[1,20,1.5],[8,23,2.3],[14,24,1.2],[22,28,1.5]];
function Masonry() {
  return <g transform="translate(216 386)">
    <path className={styles.mortar} d="M-68-14Q-50-7-32 4l14 10 24 8 18 11" stroke="var(--mortar-mid)" strokeWidth="7" strokeLinecap="round" fill="none" pathLength="1"/>
    <path className={styles.mortar} d="M-67-17Q-49-10-32 1l14 10 24 8 18 11" stroke="var(--mortar-light)" strokeWidth="2.3" strokeLinecap="round" fill="none" pathLength="1"/>
    <g className={styles.trowel}>
      <path d="M-61-88Q-38-93-18-90-10-89-7-80L7-7q1 16-13 7l-84-61q-10-9 2-13Z" fill="var(--trowel-sand)" stroke="var(--trowel-outline)" strokeWidth="2.1" strokeLinejoin="round" />
      <path d="M-84-68q21-17 60-18m-55 25 70 50m-13-22 10 15m-31-24 12 14m-21-6 10 10" stroke="var(--mortar-light)" strokeWidth="1.45" strokeLinecap="round" fill="none"/>
    </g>
    {mortarGrit.map(([x,y,r], i) => <path key={x} className={styles.dust} style={{'--drift':`${9 + (i - 4) * 4}px`, '--lift':`${-13 - i % 4 * 6}px`, '--lag':`${i * .044}s`}} d={`M${x} ${y-r}l${r} ${r} ${-r} ${r} ${-r} ${-r}Z`} fill={i % 3 === 0 ? 'var(--mortar-shadow)' : 'var(--mortar-light)'} opacity="0"/>)}
  </g>;
}

function Construction() {
  const sky = useId();
  return <>
    <defs>
      <linearGradient id={sky} x1="0" y1="48" x2="0" y2="238" gradientUnits="userSpaceOnUse">
        <stop offset="0" stopColor="rgb(35 55 107)"/>
        <stop offset=".43" stopColor="rgb(40 62 114)"/>
        <stop offset=".70" stopColor="rgb(45 66 118)"/>
        <stop offset="1" stopColor="rgb(54 73 124)"/>
      </linearGradient>
    </defs>
    <g className={styles.liftScene}>
      {/* A narrow clean-sky cel lets the rig travel without a second copy
          underneath it. The builder and arm are outside both silhouettes. */}
      <path d="M429 47h8l79 113-7 6-76-108-89 133-9-6Zm-165 154 315-49 15 10-1 36-319 40-14-8 8-8Z" fill={`url(#${sky})`} />
      <path className={styles.takeup} d="M433 47v14" stroke="var(--sling-bronze)" fill="none" strokeWidth="2.3"/>
      <g transform="translate(433 53)">
        <g className={styles.slungSteel}>
          <path d="M0 0-91 135M0 0l74 107" fill="none" stroke="var(--shadow-ink)" strokeWidth="4.2" strokeLinecap="round"/>
          <path d="M0 0-91 135M0 0l74 107" fill="none" stroke="var(--sling-bronze)" strokeWidth="2.15" strokeLinecap="round"/>
          <path d="m-163 153 312-50 8 6-15 4-297 47Z" fill="var(--steel-highlight)" stroke="var(--shadow-ink)" strokeWidth="2.6" strokeLinejoin="round"/>
          <path d="m-158 159 301-48v28l-304 36Z" fill="var(--steel-plane)" stroke="var(--shadow-ink)" strokeWidth="2.7" strokeLinejoin="round"/>
          <path d="m-166 174 309-39 14 8-318 40Z" fill="var(--shadow-ink)" stroke="var(--shadow-ink)" strokeWidth="1.9" strokeLinejoin="round"/>
          <path d="M-162 174 143 135m-273 31 57-13 32-13 114-14 16 7 43-7" fill="none" stroke="var(--steel-matte)" strokeWidth="4" strokeLinecap="round"/>
          <path d="M-164 154 150 104m-314 72 317-36" fill="none" stroke="var(--sling-bronze)" strokeWidth="2.1" strokeLinecap="round"/>
          <path d="M-90 134q-7 2-4 14l-1 22m169-63q-6 3-2 14l-1 26" fill="none" stroke="var(--sling-bronze)" strokeWidth="3.4" strokeLinecap="round"/>
          <path className={styles.rimLight} d="M-160 154 148 105" pathLength="1" fill="none" stroke="var(--metal-light)" strokeWidth="3.2" strokeLinecap="round"/>
        </g>
      </g>
      <path className={styles.liftRush} d="M281 192v-18m-13 22v-20m300-2v-17" stroke="var(--steel-highlight)" strokeWidth="2.05" fill="none" strokeLinecap="round" opacity="0"/>
    </g>
  </>;
}

const scenes = { plumbing: Plumbing, electrical: Electrical, masonry: Masonry, construction: Construction };

export default function TradeMotion({ trade, playing }) {
  const Scene = scenes[trade];
  if (!Scene) return null;
  return <svg className={styles.ink} viewBox="0 0 600 500" aria-hidden="true" focusable="false" data-playing={playing} data-trade-motion={trade}>
    <Scene />
  </svg>;
}
