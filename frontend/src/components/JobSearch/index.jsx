import { useEffect, useId, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import Button from '../Button';
import DistrictPicker from '../DistrictPicker';
import Inputs from '../Inputs';
import { jobs as jobsApi } from '../../services/api';
import { placeName } from '../../utils/helpers/districts';
import { formatPay, splitSkills } from '../../utils/helpers/jobs';
import { useCountdown } from '../../utils/hooks/useCountdown';
import { useDistricts } from '../../utils/hooks/useDistricts';
import { ActiveFilters, TradeShortcuts } from './SearchTools';
import styles from './jobSearch.module.css';
import desk from './searchDesk.module.css';

const DEBOUNCE_MS = 300;

const PERIODS = [
  { value: 'day', label: 'per day' },
  { value: 'month', label: 'per month' },
];

// The text fields that are debounced, and how each one is written in the URL.
const readText = (searchParams) => ({
  q: searchParams.get('q') ?? '',
  location: searchParams.get('location') ?? '', // old links only: it can be removed as a chip, but not typed any more
  skill: searchParams.getAll('skill').join(', '), // ?skill=welding&skill=masonry <-> "welding, masonry"
  minPay: searchParams.get('minPay') ?? '',
  maxPay: searchParams.get('maxPay') ?? '',
});

// The typed text as it will appear in the URL: trimmed, skills split and rejoined.
const normalizeText = (draft) => ({
  q: draft.q.trim(),
  location: draft.location.trim(),
  skill: splitSkills(draft.skill).join(', '),
  minPay: draft.minPay,
  maxPay: draft.maxPay,
});

// Searches the jobs and shows one page of results. Public: no login is needed to look.
// The whole search lives in the URL (?q=welder&district=490&nearby=true&page=3), so it survives a reload and can be
// shared.
// `renderAction(job)` adds a button or link to each result, for example "Apply".
const JobSearch = ({ renderAction }) => {
  const resultsId = useId();
  const resultsHeading = useRef(null);
  const [searchParams, setSearchParams] = useSearchParams();
  const urlText = readText(searchParams);
  const { index: districts, failed: districtsFailed } = useDistricts();
  const districtText = searchParams.get('district') ?? '';
  const district = Number(districtText) || '';
  const nearby = searchParams.get('nearby') === 'true';
  const period = searchParams.get('period') ?? '';
  const sort = searchParams.get('sort') ?? '';
  const page = Number(searchParams.get('page')) || 1;

  // What is typed, before it reaches the URL. The URL is only updated 300 ms after typing stops.
  const [draft, setDraft] = useState(urlText);
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  // A 429 means "searching too fast". The search is not repeated by itself (no retry loop): the user presses
  // Try again once the countdown is over.
  const [limited, setLimited] = useState(false);
  const [retryKey, setRetryKey] = useState(0);
  const wait = useCountdown();

  // The debounce timer runs later, so it must read the URL as it is then, not as it was when the timer started.
  const latestParams = useRef(searchParams);
  latestParams.current = searchParams;

  // Writes changes into the URL. Any change except a page change sends the search back to page 1.
  // Filter changes replace the history entry (so typing does not fill the back button); page changes add one.
  const update = (changes, { replace = true } = {}) => {
    const next = new URLSearchParams(latestParams.current);
    if (!('page' in changes)) next.delete('page');
    for (const [key, value] of Object.entries(changes)) {
      next.delete(key);
      for (const item of [].concat(value)) if (item !== '' && item !== undefined && item !== null) next.append(key, item);
    }
    // "Nearby" is relative to a district, so it goes away with it.
    if (!next.get('district')) next.delete('nearby');
    // Two sorts only make sense with their partner field. Without a keyword there is nothing to rank by,
    // and "highest pay" is only comparable within one period.
    if (!next.get('q') && next.get('sort') === 'relevance') next.delete('sort');
    if (!next.get('period') && next.get('sort') === 'payHigh') next.delete('sort');
    setSearchParams(next, { replace });
  };

  const textKey = JSON.stringify(urlText);
  // Back and forward buttons, or a pasted URL, change the URL: show it in the boxes. A draft that already
  // matches the URL once trimmed is left alone, so a space the user just typed is not taken away.
  useEffect(() => {
    setDraft((current) => (JSON.stringify(normalizeText(current)) === textKey ? current : JSON.parse(textKey)));
  }, [textKey]);

  // Debounce: wait for 300 ms without typing before putting the text into the URL. Without this, every
  // keystroke would be a request.
  useEffect(() => {
    if (JSON.stringify(normalizeText(draft)) === textKey) return undefined;
    const timer = setTimeout(() => {
      const text = normalizeText(draft);
      update({ ...text, skill: splitSkills(draft.skill) });
    }, DEBOUNCE_MS);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft]);

  // Load the page whenever the URL changes. The previous request is cancelled, so a slow old answer can never
  // arrive after a newer one and overwrite it. (Debouncing alone does not prevent that: it only spaces requests out.)
  const queryKey = searchParams.toString();
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');
    setLimited(false);
    jobsApi
      .search(
        {
          q: searchParams.get('q'),
          district: searchParams.get('district'),
          nearby: searchParams.get('nearby'),
          location: searchParams.get('location'),
          skill: searchParams.getAll('skill'),
          minPay: searchParams.get('minPay'),
          maxPay: searchParams.get('maxPay'),
          period: searchParams.get('period'),
          sort: searchParams.get('sort'),
          page: searchParams.get('page'),
        },
        { signal: controller.signal }
      )
      .then((data) => {
        setResult(data);
        setLoading(false);
      })
      .catch((err) => {
        if (err.name === 'AbortError') return; // cancelled on purpose: a newer request is on its way
        if (err.status === 429) {
          setLimited(true);
          wait.start(err.retryAfter);
        } else {
          // A validation error carries the useful sentences in `details` ("minPay needs a period...").
          setError(err.details?.length ? err.details.map((detail) => detail.message).join('. ') : err.message);
        }
        setLoading(false);
      });
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queryKey, retryKey]);

  const onText = (e) => setDraft({ ...draft, [e.target.name]: e.target.value });
  const goToPage = (next) => update({ page: next > 1 ? String(next) : '' }, { replace: false });
  // Apply explicit filter changes immediately, including any text the user typed less than
  // 300 ms ago. Using the same URL writer preserves pagination reset and sort dependencies.
  const editFilter = (fields, extras = {}) => {
    const next = { ...draft, ...fields };
    const text = normalizeText(next);
    setDraft(next);
    update({ ...text, skill: splitSkills(text.skill), ...extras });
  };

  // Nearby starts switched on: jobs next door are usually worth seeing, and one click turns it off. An old text
  // location would still narrow the search although its box is gone, so choosing a district replaces it.
  const chooseDistrict = (code) => editFilter({ location: '' }, { district: code, nearby: code ? 'true' : '' });
  // For a control that disappears when it is used: the keyboard focus it held moves to the results.
  const editAndFocusResults = (fields, extras) => {
    editFilter(fields, extras);
    resultsHeading.current?.focus({ preventScroll: true });
  };
  // A code without a name (an edited link, or the list did not load) still gets a chip, so that it can be removed.
  const noName = districts || districtsFailed ? `code ${districtText}` : '…';
  const districtName = districtText && (placeName(districts, district) || noName);
  const place = districtName && (nearby ? `${districtName} and nearby districts` : districtName);
  const placeOf = (job) => placeName(districts, job.districtCode, job.location);
  // In words, never in kilometres: only the distance between two district centres is known, and a number would look
  // more exact than that.
  const nearOf = (job) => district && nearby && (job.districtCode === district ? 'In your district' : 'Nearby district');

  const jobs = result?.data ?? [];
  const pastEnd = result && result.data.length === 0 && result.total > 0;
  const activeRefinements = [draft.skill, draft.minPay, draft.maxPay, period, sort].filter(Boolean).length;
  // A shared URL with an advanced filter should show that control the first time the page opens.
  const [expanded, setExpanded] = useState(() => activeRefinements > 0);
  const settled = !loading && !error && !limited && Boolean(result);

  return (
    <div className={desk.sheet}>
      <div className={desk.layout}>
        <form role="search" aria-label="Job search" className={`${styles.filters} ${desk.filters}`} onSubmit={(e) => e.preventDefault()}>
          <div className={desk.panelTitle}>
            <i aria-hidden="true" /><h2>Search jobs</h2>
            <a href={`#${resultsId}`} className={desk.jump}>Jump to listings <span aria-hidden="true">↓</span></a>
          </div>
          <div className={styles.primaryFields}>
            <Inputs label="Search:" id="q" type="search" placeholder="e.g. welder" value={draft.q} onChange={onText} />
            <DistrictPicker id="district" stateLabel="State:" districtLabel="District:" value={district} onChange={chooseDistrict} />
            <label className={styles.check}>
              <input
                type="checkbox"
                name="nearby"
                checked={nearby}
                disabled={!district}
                onChange={(e) => editFilter({}, { nearby: e.target.checked ? 'true' : '' })}
              />
              Include nearby districts
            </label>
          </div>
          <TradeShortcuts onSelect={(keyword) => editFilter({ q: keyword })} />
          <details open={expanded} onToggle={(event) => setExpanded(event.currentTarget.open)} className={styles.refine}>
            <summary>Filters and sort <span>{activeRefinements ? `${activeRefinements} active` : 'Skills, pay & order'}</span></summary>
            <div className={styles.extra}>
              <Inputs
                label="Skills (comma-separated, all needed):"
                id="skill"
                type="text"
                placeholder="e.g. welding, steel fixing"
                value={draft.skill}
                onChange={onText}
              />
              <Inputs label="Pay from:" id="minPay" type="number" min="0" value={draft.minPay} onChange={onText} />
              <Inputs label="Pay up to:" id="maxPay" type="number" min="0" value={draft.maxPay} onChange={onText} />
              <Inputs
                label="Pay period:"
                id="period"
                options={PERIODS}
                placeholder="Any"
                value={period}
                onChange={(e) => update({ period: e.target.value })}
              />
              <div className={styles.group}>
                <label htmlFor="sort">Sort by:</label>
                <select id="sort" name="sort" value={sort === 'relevance' ? '' : sort} onChange={(e) => update({ sort: e.target.value })}>
                  <option value="">{draft.q ? 'Best match' : 'Newest'}</option>
                  {draft.q && <option value="newest">Newest</option>}
                  <option value="payHigh" disabled={!period}>
                    Highest pay{period ? '' : ' (choose a pay period)'}
                  </option>
                </select>
              </div>
            </div>
          </details>
        </form>
        <div className={desk.results}>
          <header className={desk.resultsHead}>
            <div className={desk.titleRow}>
              <h2 id={resultsId} ref={resultsHeading} tabIndex="-1">Job listings</h2>
              <div className={styles.summary} aria-live="polite">
                {loading ? 'Searching...' : settled && (
                  <span key={result.total}>{`${result.total} ${result.total === 1 ? 'job' : 'jobs'} found`}</span>
                )}
              </div>
            </div>
          </header>
          <ActiveFilters text={urlText} place={place} period={period} sort={sort} onEdit={editAndFocusResults} />

          {error && (
            <p role="alert" className={styles.error}>
              {error} <Button small variant="secondary" onClick={() => setRetryKey((key) => key + 1)}>Retry search</Button>
            </p>
          )}

          {limited && (
            <p role="status" className={styles.muted}>
              You are searching a little fast. Please wait
              {wait.remaining > 0 ? ` ${wait.remaining} ${wait.remaining === 1 ? 'second' : 'seconds'}` : ' a moment'}, then{' '}
              <Button small variant="secondary" disabled={wait.remaining > 0} onClick={() => setRetryKey((key) => key + 1)}>
                Try again
              </Button>
            </p>
          )}

          {settled && jobs.length === 0 && !pastEnd && (
            <div className={desk.empty}>
              <span className={desk.emptyIcon} aria-hidden="true" />
              <strong>No jobs match your search.</strong>
              <p>{Object.values(urlText).some(Boolean) || district || period || sort
                ? 'Try a different trade, broaden the location, or remove a filter.'
                : 'New openings will appear here when contractors post them.'}</p>
              {district && (
                <Button small variant="secondary" onClick={() => editAndFocusResults({}, nearby ? { district: '', nearby: '' } : { nearby: 'true' })}>
                  {nearby ? 'Search all districts' : 'Include nearby districts'}
                </Button>
              )}
            </div>
          )}
          {settled && pastEnd && (
            <p className={styles.muted}>
              There are no jobs on page {page}. <Button small variant="secondary" onClick={() => goToPage(1)}>Go to page 1</Button>
            </p>
          )}

          <ul className={styles.list}>
            {settled && jobs.map((job) => (
              <li key={job._id} className={styles.item}>
                <div className={styles.cardBody}>
                  {job.postedBy?.companyName && <div className={styles.company}>{job.postedBy.companyName}</div>}
                  <strong className={styles.title}>{job.title}</strong>
                  {(placeOf(job) || nearOf(job) || job.pay) && (
                    <dl className={styles.facts}>
                      {job.pay && <div className={styles.pay}><dt>Pay</dt><dd><span>₹</span>{formatPay(job.pay)}</dd></div>}
                      {(placeOf(job) || nearOf(job)) && (
                        <div>
                          <dt>Location</dt>
                          {placeOf(job) && <dd>{placeOf(job)}</dd>}
                          {nearOf(job) && <dd className={styles.near}>{nearOf(job)}</dd>}
                        </div>
                      )}
                    </dl>
                  )}
                  <div className={styles.description}>{job.description}</div>
                  {job.skills?.length > 0 && (
                    <div className={styles.skills}>
                      <span aria-hidden="true">Skills</span>
                      <ul aria-label="Skills" role="list">
                        {job.skills.map((skill, index) => <li key={index}>{skill}</li>)}
                      </ul>
                    </div>
                  )}
                </div>
                {renderAction && <div className={styles.action}>{renderAction(job)}</div>}
              </li>
            ))}
          </ul>

          {settled && result.totalPages > 1 && (
            <div className={styles.pager}>
              <Button small variant="secondary" disabled={page <= 1 || loading} onClick={() => goToPage(page - 1)}>
                Previous
              </Button>
              <span>
                Page {Math.min(page, result.totalPages)} of {result.totalPages}
              </span>
              <Button small variant="secondary" disabled={page >= result.totalPages || loading} onClick={() => goToPage(page + 1)}>
                Next
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default JobSearch;
