import { useEffect, useState } from 'react';
import ActingAs from '../../components/ActingAs';
import Button from '../../components/Button';
import { applications, contractorJobs } from '../../services/api';
import styles from './dashboard.module.css';

// Contractor "Application Management" section: each of the chosen contractor's jobs with its applicants.
const Applicants = ({ actingAsId, onActingAsChange }) => {
  const [groups, setGroups] = useState([]); // [{ job, applicants }]
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setError('');
    if (!actingAsId) {
      setGroups([]);
      return undefined;
    }
    let ignore = false; // drop the answer if the contractor was changed while the requests were running
    setLoading(true);
    contractorJobs(actingAsId)
      .then((jobs) =>
        // One request per job; fine at this size, and pagination arrives in a later phase.
        Promise.all(jobs.map(async (job) => ({ job, applicants: await applications.forJob(job._id) })))
      )
      .then((data) => !ignore && setGroups(data))
      .catch((err) => !ignore && setError(err.message))
      .finally(() => !ignore && setLoading(false));
    return () => {
      ignore = true;
    };
  }, [actingAsId]);

  // PATCH only sends `status`. The reply is not populated, so merge its status into what is on screen.
  const decide = async (applicant, status) => {
    setError('');
    try {
      const updated = await applications.setStatus(applicant._id, status);
      setGroups((current) =>
        current.map((group) => ({
          ...group,
          applicants: group.applicants.map((a) => (a._id === updated._id ? { ...a, status: updated.status } : a)),
        }))
      );
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div>
      <h2 className={styles.sectionTitle}>Application Management</h2>
      {error && <div className={styles.error}>{error}</div>}

      <div className={styles.card}>
        <ActingAs role="contractor" value={actingAsId} onChange={onActingAsChange} />
      </div>

      {!actingAsId ? (
        <p className={styles.muted}>Choose a contractor to see applicants for their jobs.</p>
      ) : loading ? (
        <p className={styles.muted}>Loading...</p>
      ) : groups.length === 0 ? (
        <p className={styles.muted}>This contractor has no jobs yet.</p>
      ) : (
        groups.map(({ job, applicants }) => (
          <div key={job._id} className={styles.card}>
            <h3>{job.title}</h3>
            {applicants.length === 0 ? (
              <p className={styles.muted}>No applicants yet.</p>
            ) : (
              <ul className={styles.plainList}>
                {applicants.map((applicant) => (
                  <li key={applicant._id} className={styles.listItem}>
                    <span>
                      <strong>{applicant.laborer?.name ?? 'Laborer no longer available'}</strong>
                      {applicant.laborer?.skills && ` - ${applicant.laborer.skills}`}
                      {applicant.laborer?.currentLocation && ` (${applicant.laborer.currentLocation})`}
                      {` [${applicant.status}]`}
                    </span>
                    <span className={styles.actions}>
                      <Button small variant="success" onClick={() => decide(applicant, 'accepted')}>
                        Accept
                      </Button>
                      <Button small variant="danger" onClick={() => decide(applicant, 'rejected')}>
                        Reject
                      </Button>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ))
      )}
    </div>
  );
};

export default Applicants;
