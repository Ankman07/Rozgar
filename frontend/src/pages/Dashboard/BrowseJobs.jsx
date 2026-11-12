import { useState } from 'react';
import Button from '../../components/Button';
import JobSearch from '../../components/JobSearch';
import { applications } from '../../services/api';
import styles from './dashboard.module.css';

// Laborer "Browse Jobs" section: the job search, with an Apply button on each result for the logged-in laborer.
const BrowseJobs = () => {
  const [status, setStatus] = useState(null); // { type: 'success' | 'error', message }

  const apply = async (job) => {
    setStatus(null);
    try {
      await applications.apply(job._id, {}); // the API knows who is applying from the login token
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
        <JobSearch
          renderAction={(job) => (
            <Button small onClick={() => apply(job)}>
              Apply
            </Button>
          )}
        />
      </div>
    </div>
  );
};

export default BrowseJobs;
