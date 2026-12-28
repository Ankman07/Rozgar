import { useEffect, useRef, useState } from 'react';
import { useAuth } from '../../auth/AuthContext';
import Button from '../../components/Button';
import DistrictPicker from '../../components/DistrictPicker';
import Inputs from '../../components/Inputs';
import { contractorJobs, jobs as jobsApi } from '../../services/api';
import { placeName } from '../../utils/helpers/districts';
import { formatPay, splitSkills } from '../../utils/helpers/jobs';
import { useDistricts } from '../../utils/hooks/useDistricts';
import ListingProof from './ListingProof';
import proofStyles from './listingProof.module.css';
import styles from './dashboard.module.css';
import transactionStyles from './transaction.module.css';

const EMPTY_FORM = { title: '', description: '', skills: '', payMin: '', payMax: '', payPeriod: 'day', location: '' };
// Most jobs are where the contractor works, so a new listing starts with the contractor's own district.
const newForm = (profile) => ({ ...EMPTY_FORM, districtCode: profile?.districtCode ?? '' });
const PAGE_SIZE = 10;

const PAY_PERIODS = [
  { value: 'day', label: 'per day' },
  { value: 'month', label: 'per month' },
];

// The API names fields like "pay.max" or "skills.2"; the form uses payMax and skills.
const toFormField = (field) => {
  if (field.startsWith('skills')) return 'skills';
  if (field.startsWith('pay.')) return `pay${field.slice(4).charAt(0).toUpperCase()}${field.slice(5)}`;
  return field;
};

// Contractor "Job Posting" section: the CRUD demo, talking to the Express jobs API as the logged-in contractor.
const JobPostings = () => {
  const { user, profile } = useAuth();
  const [jobs, setJobs] = useState([]);
  const [paging, setPaging] = useState({ page: 1, totalPages: 0, total: 0 });
  const { index: districts } = useDistricts();
  // A posted job and the draft in the form both have these two fields, so both are shown the same way.
  const placeOf = ({ districtCode, location }) => placeName(districts, districtCode, location);
  const [form, setForm] = useState(() => newForm(profile));
  const [fieldErrors, setFieldErrors] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [submitError, setSubmitError] = useState('');
  const [posting, setPosting] = useState(false);
  const [postedTitle, setPostedTitle] = useState(null);
  const [refreshState, setRefreshState] = useState(null);
  const publishing = useRef(false);
  const listRequest = useRef(0);
  const refreshController = useRef(null);

  // Read: one page of this contractor's jobs. status=all is honoured because the logged-in contractor owns the
  // list; without it the API would return open jobs only.
  const loadPage = async (page, { signal } = {}) => {
    const request = ++listRequest.current;
    const result = await contractorJobs(user.profile, { status: 'all', page, limit: PAGE_SIZE }, { signal });
    if (signal?.aborted || request !== listRequest.current) return result;
    setJobs(result.data);
    setPaging({ page: result.page, totalPages: result.totalPages, total: result.total });
    return result;
  };

  useEffect(() => {
    const controller = new AbortController();
    loadPage(1, { signal: controller.signal })
      .catch((err) => {
        if (err.name !== 'AbortError') setError(err.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => {
      controller.abort();
      refreshController.current?.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user.profile]);

  // Runs an API call and shows its error (if any) instead of crashing.
  const run = async (action) => {
    setError('');
    try {
      await action();
    } catch (err) {
      setError(err.message);
    }
  };

  const setField = (name, value) => {
    setForm({ ...form, [name]: value });
    if (fieldErrors[name]) setFieldErrors({ ...fieldErrors, [name]: undefined });
  };
  const onChange = (e) => setField(e.target.name, e.target.value);

  // Builds the request body: skills as a list, pay as numbers. Returns null (and sets errors) if pay is half filled
  // or there is no district.
  const toPayload = () => {
    const payload = { title: form.title, description: form.description, districtCode: form.districtCode, location: form.location };
    const skills = splitSkills(form.skills);
    if (skills.length > 0) payload.skills = skills;

    const hasMin = form.payMin !== '';
    const hasMax = form.payMax !== '';
    const errors = {};
    if (hasMin !== hasMax) errors[hasMin ? 'payMax' : 'payMin'] = 'Enter both a minimum and a maximum, or leave both empty';
    // The browser already asks for this, except when the list did not load. A job without a district would be posted
    // but never found by a place search, and there is no screen to add it later, so it is refused here.
    if (form.districtCode === '') errors.districtCode = 'Choose the district where the work is';
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return null;
    }
    if (hasMin) payload.pay = { min: Number(form.payMin), max: Number(form.payMax), period: form.payPeriod };
    return payload;
  };

  // Reload page 1 after publishing. A failed read must not be reported as a failed write.
  const refreshListings = async () => {
    refreshController.current?.abort();
    const controller = new AbortController();
    refreshController.current = controller;
    setRefreshState('loading');
    try {
      await loadPage(1, { signal: controller.signal });
      if (!controller.signal.aborted) setRefreshState(null);
    } catch {
      if (!controller.signal.aborted) setRefreshState('failed');
    }
  };

  // Create: the API sets the owner from the login. Confirm only after the write responds.
  const onSubmit = async (e) => {
    e.preventDefault();
    if (publishing.current) return;
    setSubmitError('');
    setFieldErrors({});
    const payload = toPayload();
    if (!payload) return;

    publishing.current = true;
    setPosting(true);
    setPostedTitle(null);
    try {
      const created = await jobsApi.create(payload);
      setPostedTitle(created?.title || payload.title);
      setForm(newForm(profile));
      void refreshListings();
    } catch (err) {
      if (err.details?.length) {
        // Show the API's complaints beside the fields they belong to.
        setFieldErrors(Object.fromEntries(err.details.map(({ field, message }) => [toFormField(field), message])));
      } else {
        setSubmitError(err.status ? err.message : 'Could not confirm your listing. Check Your Job Listings before posting again.');
      }
    } finally {
      publishing.current = false;
      setPosting(false);
    }
  };

  // Update: PATCH only the status field. The reply is not populated, so keep the job on screen
  // (with its company name) and take just the new status from the reply.
  const toggleStatus = (job) =>
    run(async () => {
      const updated = await jobsApi.update(job._id, { status: job.status === 'open' ? 'closed' : 'open' });
      setJobs((list) => list.map((j) => (j._id === updated._id ? { ...j, status: updated.status } : j)));
    });

  // Delete: DELETE, then reload the page (and step back one page if that was the last job on it).
  const remove = (job) => {
    if (!window.confirm(`Delete "${job.title}"?`)) return;
    run(async () => {
      await jobsApi.remove(job._id);
      await loadPage(jobs.length === 1 && paging.page > 1 ? paging.page - 1 : paging.page);
    });
  };

  const goToPage = (page) => run(() => loadPage(page));

  return (
    <div>
      <h1 className={styles.sectionTitle}>Job Posting</h1>
      {error && <div role="alert" className={styles.error}>{error}</div>}

      <div className={styles.card}>
        <h2>Create New Job Listing</h2>
        <form className={proofStyles.compose} onSubmit={onSubmit}>
          <fieldset disabled={posting} className={`${proofStyles.fields} ${transactionStyles.fields}`}>
          <Inputs label="Job Title:" id="title" type="text" value={form.title} onChange={onChange} error={fieldErrors.title} required />
          <Inputs
            label="Job Description:"
            id="description"
            multiline
            value={form.description}
            onChange={onChange}
            error={fieldErrors.description}
            required
          />
          <Inputs
            label="Required Skills (comma-separated):"
            id="skills"
            type="text"
            value={form.skills}
            onChange={onChange}
            error={fieldErrors.skills}
            hint="For example: welding, masonry. Up to 15 skills."
          />
          <Inputs label="Minimum Pay:" id="payMin" type="number" min="0" value={form.payMin} onChange={onChange} error={fieldErrors.payMin} />
          <Inputs label="Maximum Pay:" id="payMax" type="number" min="0" value={form.payMax} onChange={onChange} error={fieldErrors.payMax} />
          <Inputs
            label="Pay Period:"
            id="payPeriod"
            options={PAY_PERIODS}
            placeholder="Choose a period"
            value={form.payPeriod}
            onChange={onChange}
            error={fieldErrors.payPeriod}
          />
          <DistrictPicker
            stateLabel="State:"
            districtLabel="District:"
            value={form.districtCode}
            onChange={(code) => setField('districtCode', code)}
            error={fieldErrors.districtCode}
            required
          />
          <Inputs
            label="Area or landmark (optional):"
            id="location"
            type="text"
            placeholder="e.g. Hinjewadi"
            value={form.location}
            onChange={onChange}
            error={fieldErrors.location}
          />
          </fieldset>
          <ListingProof draft={form} place={placeOf(form)} company={profile?.companyName} />
          <div className={proofStyles.publish}>
            {submitError && <p role="alert" className={styles.error}>{submitError}</p>}
            <Button type="submit" disabled={posting}>{posting ? 'Posting…' : 'Post Job'}</Button>
            <div role="status" className={transactionStyles.publishStatus}>
              {posting ? (
                <p>Sending your listing…</p>
              ) : postedTitle && (
                <p className={transactionStyles.receipt}><strong>Job posted</strong><span>{postedTitle}</span></p>
              )}
            </div>
          </div>
        </form>
      </div>

      <div className={styles.card}>
        <h2>Your Job Listings{paging.total > 0 && ` (${paging.total})`}</h2>
        <div role="status">
          {refreshState === 'loading' && <p className={styles.muted}>Refreshing your listings…</p>}
          {refreshState === 'failed' && <p>Your job was posted, but this list couldn’t refresh.</p>}
        </div>
        {refreshState === 'failed' && (
          <div className={transactionStyles.refreshRetry}>
            <Button small variant="secondary" onClick={refreshListings}>Refresh listings</Button>
          </div>
        )}
        {loading ? (
          <p className={styles.muted}>Loading...</p>
        ) : jobs.length === 0 ? (
          !refreshState && <p className={styles.muted}>No jobs posted yet.</p>
        ) : (
          <ul className={styles.plainList}>
            {jobs.map((job) => (
              <li key={job._id} className={styles.listItem}>
                <span className={job.status === 'closed' ? styles.closed : undefined}>
                  <strong>{job.title}</strong>
                  {job.postedBy?.companyName && ` - ${job.postedBy.companyName}`}
                  {placeOf(job) && ` - ${placeOf(job)}`}
                  {job.pay && ` (₹${formatPay(job.pay)})`}
                  {job.status === 'closed' && ' [closed]'}
                </span>
                <span className={styles.actions}>
                  <Button small variant="secondary" disabled={refreshState === 'loading'} onClick={() => toggleStatus(job)}>
                    {job.status === 'open' ? 'Close' : 'Reopen'}
                  </Button>
                  <Button small variant="danger" disabled={refreshState === 'loading'} onClick={() => remove(job)}>
                    Delete
                  </Button>
                </span>
              </li>
            ))}
          </ul>
        )}
        {paging.totalPages > 1 && (
          <div className={styles.actions}>
            <Button small variant="secondary" disabled={paging.page <= 1 || refreshState === 'loading'} onClick={() => goToPage(paging.page - 1)}>
              Previous
            </Button>
            <span>
              Page {paging.page} of {paging.totalPages}
            </span>
            <Button small variant="secondary" disabled={paging.page >= paging.totalPages || refreshState === 'loading'} onClick={() => goToPage(paging.page + 1)}>
              Next
            </Button>
          </div>
        )}
      </div>
    </div>
  );
};

export default JobPostings;
