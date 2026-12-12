import { useRef, useState } from 'react';
import Button from '../../components/Button';
import JobSearch from '../../components/JobSearch';
import { applications } from '../../services/api';
import styles from './dashboard.module.css';
import transactionStyles from './transaction.module.css';

// Laborer "Browse Jobs" section: the job search, with an Apply button on each result for the logged-in laborer.
const BrowseJobs = () => {
  const [outcomes, setOutcomes] = useState(() => new Map());
  // A ref prevents repeated input before React has painted the disabled state.
  const locked = useRef(new Set());
  const record = (id, outcome) => setOutcomes((current) => new Map(current).set(id, outcome));

  const apply = async (job) => {
    if (locked.current.has(job._id)) return;
    locked.current.add(job._id);
    record(job._id, { type: 'pending', message: 'Sending your application…' });
    try {
      await applications.apply(job._id, {}); // the API knows who is applying from the login token
      record(job._id, { type: 'applied', submitted: true, message: `Applied to "${job.title}".` });
    } catch (err) {
      // A previous visit or another device may have submitted this application.
      if (err.status === 409) {
        record(job._id, { type: 'applied', message: `You have already applied to "${job.title}".` });
      } else {
        locked.current.delete(job._id);
        record(job._id, { type: 'error', message: err.message || 'Could not confirm your application. Try again.' });
      }
    }
  };

  return (
    <div>
      <h1 className={styles.sectionTitle}>Browse Jobs</h1>
      <div className={styles.card}>
        <JobSearch
          renderAction={(job) => {
            const result = outcomes.get(job._id);
            const applied = result?.type === 'applied';
            const pending = result?.type === 'pending';
            return (
              <div className={transactionStyles.application}>
                <Button small variant={applied ? 'success' : 'primary'} disabled={applied || pending} onClick={() => apply(job)}>
                  {result?.submitted && (
                    <svg className={transactionStyles.check} aria-hidden="true" viewBox="0 0 24 24" width="17" height="17"
                      fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M4 12l5 5L20 6" pathLength="1" />
                    </svg>
                  )}
                  {applied ? 'Applied' : pending ? 'Applying…' : 'Apply'}
                </Button>
                <p
                  role="status"
                  className={`${transactionStyles.cardStatus} ${transactionStyles[result?.type] || ''}`}
                >
                  {result?.message}
                </p>
              </div>
            );
          }}
        />
      </div>
    </div>
  );
};

export default BrowseJobs;
