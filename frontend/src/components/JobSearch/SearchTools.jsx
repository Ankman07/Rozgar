import styles from './searchDesk.module.css';

const TRADES = [['Welding', 'welder'], ['Masonry', 'mason'], ['Electrical', 'electrician']];
const SORT_LABELS = new Map([['payHigh', 'Highest pay'], ['newest', 'Newest'], ['relevance', 'Best match']]);

export function TradeShortcuts({ onSelect }) {
  return (
    <div className={styles.suggestions} role="group" aria-label="Example trade searches">
      <span>Try a trade</span>
      <div className={styles.tradeButtons}>
        {TRADES.map(([label, keyword]) => (
          <button type="button" key={keyword} onClick={() => onSelect(keyword)}>{label}</button>
        ))}
      </div>
    </div>
  );
}

// `place` is the chosen district in words, or ''. The district and "nearby" are one choice to the user, so they are
// one chip, and removing it removes both.
export function ActiveFilters({ text, place, period, sort, onEdit }) {
  const pay = [
    text.minPay && `from ${text.minPay}`, text.maxPay && `up to ${text.maxPay}`, period && `per ${period}`,
  ].filter(Boolean).join(' ');
  const fields = [
    ['Search', text.q, { q: '' }],
    ['District', place, {}, { district: '', nearby: '' }],
    ['Location', text.location, { location: '' }], // only from an old link: the form no longer has this box
    ['Skills', text.skill, { skill: '' }],
    ['Pay', pay, { minPay: '', maxPay: '' }, { period: '' }],
    ['Sort', SORT_LABELS.get(sort) ?? sort, {}, { sort: '' }],
  ].filter(([, value]) => value);
  if (!fields.length) return null;
  return (
    <div className={styles.applied} role="group" aria-label="Applied filters">
      <div className={styles.appliedHead}>
        <strong>Active filters</strong>
        <button type="button" className={styles.clear}
          onClick={() => onEdit({ q: '', location: '', skill: '', minPay: '', maxPay: '' }, { district: '', nearby: '', period: '', sort: '' })}>
          Clear all filters
        </button>
      </div>
      <div className={styles.chips}>
        {fields.map(([key, value, draft, params]) => (
          <button type="button" key={key} onClick={() => onEdit(draft, params)}
            aria-label={`Remove ${key.toLowerCase()} filter: ${value}`}>
            <span><b>{key}:</b> {value}</span><span className={styles.cross} aria-hidden="true">×</span>
          </button>
        ))}
      </div>
    </div>
  );
}
