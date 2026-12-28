import { useEffect, useState } from 'react';
import { formatPay, splitSkills } from '../../utils/helpers/jobs';
import styles from './listingProof.module.css';

const wide = '(min-width: 68rem)';

function payOnProof({ payMin, payMax, payPeriod }) {
  if (payMin === '' && payMax === '') return 'Not listed';
  if (payMin === '') return 'Add a minimum';
  if (payMax === '') return 'Add a maximum';
  const min = Number(payMin), max = Number(payMax);
  if (!Number.isFinite(min) || !Number.isFinite(max) || min < 0 || max < min) return 'Check the range';
  if (!payPeriod) return 'Choose a pay period';
  return formatPay({ min, max, period: payPeriod });
}

// A second view of the current form, not another store for it. Native disclosure
// keeps the mobile form compact and gives keyboard users the same preview.
// `place` is the district and area as they will be shown on the listing.
export default function ListingProof({ draft, place, company }) {
  const [open, setOpen] = useState(() => window.matchMedia?.(wide).matches ?? false);
  useEffect(() => {
    const media = window.matchMedia?.(wide);
    const resize = () => setOpen(media.matches);
    media?.addEventListener?.('change', resize);
    return () => media?.removeEventListener?.('change', resize);
  }, []);

  const title = draft.title.trim();
  const description = draft.description.trim();
  const skills = [...new Set(splitSkills(draft.skills).map(skill => skill.toLowerCase().replace(/\s+/g, ' ')))];

  return <details open={open} onToggle={event => setOpen(event.currentTarget.open)} className={styles.proof}>
    <summary className={styles.summary}>
      <svg width="25" height="28" viewBox="0 0 25 28" fill="none" aria-hidden="true" focusable="false">
        <path d="M4 2.5h11l5.5 5.6v17.4H4zM15 2.5v6h5.5M7.5 12.5h9.5m-9.5 4h9.5m-9.5 4h5" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
      </svg>
      <span>Listing preview</span><i className={styles.chevron} aria-hidden="true" />
    </summary>
    <div className={styles.body}>
      <div className={styles.trim} aria-hidden="true"><i /><span /><i /></div>
      <div className={styles.eyebrow}><span>Job board</span><span className={styles.stamp}>Not published</span></div>
      {company && <p className={styles.company}>{company}</p>}
      <h3 className={styles.title}>{title || 'Add a job title'}</h3>
      <p className={description ? styles.description : styles.placeholder}>
        {description || 'Your description will appear here as you write.'}
      </p>
      <dl className={styles.facts}>
        <div><dt>Location</dt><dd>{place || 'Not specified'}</dd></div>
        <div><dt>Pay (₹)</dt><dd>{payOnProof(draft)}</dd></div>
      </dl>
      {skills.length > 0 && <div className={styles.skills}><p>Skills</p><ul>
        {skills.map(skill => <li key={skill}>{skill}</li>)}
      </ul></div>}
      <div className={styles.folio}>
        <span>Only <strong>Post Job</strong> publishes this listing.</span>
        <i aria-hidden="true" />
      </div>
    </div>
  </details>;
}
