import { useEffect, useState } from 'react';
import ActingAs from '../../components/ActingAs';
import Button from '../../components/Button';
import { applications, jobs as jobsApi } from '../../services/api';
import styles from './dashboard.module.css';

// Laborer "Browse Jobs" section: lists open jobs and applies to one as the chosen laborer.
const BrowseJobs = ({ actingAsId, onActingAsChange }) => {
  const [jobs, setJobs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState(null); // { type: 'success' | 'error', message }

  useEffect(() => {
    jobsApi
      .list()
      .then((list) => setJobs(list.filter((job) => job.status === 'open')))
      .catch((err) => setStatus({ type: 'error', message: err.message }))
      .finally(() => setLoading(false));
  }, []);

  const apply = async (job) => {
    setStatus(null);
    if (!actingAsId) {
      setStatus({ type: 'error', message: 'Choose who you are applying as first.' });
      return;
    }
    try {
      await applications.apply(job._id, { laborer: actingAsId });
      setStatus({ type: 'success', message: `Applied to "${job.title}".` });
    } catch (err) {
      // 409 means the unique index rejected a second application to the same job.
      const message = err.status === 409 ? `You have already applied to "${job.title}".` : err.message;
      setStatus({ type: 'error', message });
    }
  };

  return (
    <div>
      <h2 className={styles.sectionTitle}>Browse Jobs</h2>
      {status && <div className={status.type === 'error' ? styles.error : styles.success}>{status.message}</div>}

      <div className={styles.card}>
        <ActingAs role="laborer" value={actingAsId} onChange={onActingAsChange} />
      </div>

      <div className={styles.card}>
        <h3>Open Jobs</h3>
        {loading ? (
          <p className={styles.muted}>Loading...</p>
        ) : jobs.length === 0 ? (
          <p className={styles.muted}>No open jobs right now.</p>
        ) : (
          <ul className={styles.plainList}>
            {jobs.map((job) => (
              <li key={job._id} className={styles.listItem}>
                <span>
                  <strong>{job.title}</strong>
                  {job.postedBy?.companyName && ` - ${job.postedBy.companyName}`}
                  {job.location && ` (${job.location})`}
                  {job.payScale && `, ${job.payScale}`}
                </span>
                <Button small onClick={() => apply(job)}>
                  Apply
                </Button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
};

export default BrowseJobs;
