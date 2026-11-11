import { useEffect, useState } from 'react';
import { useAuth } from '../../auth/AuthContext';
import Button from '../../components/Button';
import Inputs from '../../components/Inputs';
import { contractorJobs, jobs as jobsApi } from '../../services/api';
import styles from './dashboard.module.css';

const EMPTY_FORM = { title: '', description: '', skills: '', payScale: '', location: '' };

// Contractor "Job Posting" section: the CRUD demo, talking to the Express jobs API as the logged-in contractor.
const JobPostings = () => {
  const { user } = useAuth();
  const [jobs, setJobs] = useState([]);
  const [form, setForm] = useState(EMPTY_FORM);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Read: load this contractor's jobs once when the section opens.
  useEffect(() => {
    contractorJobs(user.profile)
      .then(setJobs)
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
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

  const onChange = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  // Create: POST the form (the API sets the owner from the login), then reload the list. The reply carries
  // only the contractor's id, so reloading is how the new job gets its populated company name.
  const onSubmit = (e) => {
    e.preventDefault();
    run(async () => {
      await jobsApi.create(form);
      setJobs(await contractorJobs(user.profile));
      setForm(EMPTY_FORM);
    });
  };

  // Update: PATCH only the status field. The reply is not populated, so keep the job on screen
  // (with its company name) and take just the new status from the reply.
  const toggleStatus = (job) =>
    run(async () => {
      const updated = await jobsApi.update(job._id, { status: job.status === 'open' ? 'closed' : 'open' });
      setJobs((list) => list.map((j) => (j._id === updated._id ? { ...j, status: updated.status } : j)));
    });

  // Delete: DELETE, then drop the job from the list.
  const remove = (job) => {
    if (!window.confirm(`Delete "${job.title}"?`)) return;
    run(async () => {
      await jobsApi.remove(job._id);
      setJobs((list) => list.filter((j) => j._id !== job._id));
    });
  };

  return (
    <div>
      <h2 className={styles.sectionTitle}>Job Posting</h2>
      {error && <div className={styles.error}>{error}</div>}

      <div className={styles.card}>
        <h3>Create New Job Listing</h3>
        <form className={styles.form} onSubmit={onSubmit}>
          <Inputs label="Job Title:" id="title" type="text" value={form.title} onChange={onChange} required />
          <Inputs
            label="Job Description:"
            id="description"
            multiline
            value={form.description}
            onChange={onChange}
            required
          />
          <Inputs
            label="Required Skills (comma-separated):"
            id="skills"
            type="text"
            value={form.skills}
            onChange={onChange}
          />
          <Inputs label="Pay Scale:" id="payScale" type="text" value={form.payScale} onChange={onChange} />
          <Inputs label="Location:" id="location" type="text" value={form.location} onChange={onChange} />
          <div>
            <Button type="submit">Post Job</Button>
          </div>
        </form>
      </div>

      <div className={styles.card}>
        <h3>Your Job Listings</h3>
        {loading ? (
          <p className={styles.muted}>Loading...</p>
        ) : jobs.length === 0 ? (
          <p className={styles.muted}>No jobs posted yet.</p>
        ) : (
          <ul className={styles.plainList}>
            {jobs.map((job) => (
              <li key={job._id} className={styles.listItem}>
                <span className={job.status === 'closed' ? styles.closed : undefined}>
                  <strong>{job.title}</strong>
                  {job.postedBy?.companyName && ` - ${job.postedBy.companyName}`}
                  {job.location && ` - ${job.location}`}
                  {job.payScale && ` (${job.payScale})`}
                  {job.status === 'closed' && ' [closed]'}
                </span>
                <span className={styles.actions}>
                  <Button small variant="secondary" onClick={() => toggleStatus(job)}>
                    {job.status === 'open' ? 'Close' : 'Reopen'}
                  </Button>
                  <Button small variant="danger" onClick={() => remove(job)}>
                    Delete
                  </Button>
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
};

export default JobPostings;
