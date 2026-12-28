import { useEffect, useState } from 'react';
import { useAuth } from '../../auth/AuthContext';
import Button from '../../components/Button';
import { applications, contractorJobs } from '../../services/api';
import { placeName } from '../../utils/helpers/districts';
import { useDistricts } from '../../utils/hooks/useDistricts';
import styles from './dashboard.module.css';

// Contractor "Application Management" section: each of the logged-in contractor's jobs with its applicants.
const Applicants = () => {
  const { user } = useAuth();
  const { index: districts } = useDistricts();
  const placeOf = (laborer) => placeName(districts, laborer?.districtCode, laborer?.currentLocation);
  const [groups, setGroups] = useState([]); // [{ job, applicants }]
  const [totalJobs, setTotalJobs] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    // The job list is paginated now, so this screen shows the newest 50 jobs (the largest page the API allows).
    contractorJobs(user.profile, { status: 'all', limit: 50 })
      .then(({ data: jobs, total }) => {
        setTotalJobs(total);
        // One request per job; fine at this size.
        return Promise.all(jobs.map(async (job) => ({ job, applicants: await applications.forJob(job._id) })));
      })
      .then(setGroups)
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [user.profile]);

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
      <h1 className={styles.sectionTitle}>Application Management</h1>
      {error && <div className={styles.error}>{error}</div>}
      {totalJobs > groups.length && (
        <p className={styles.muted}>
          Showing the newest {groups.length} of your {totalJobs} jobs.
        </p>
      )}

      {loading ? (
        <p className={styles.muted}>Loading...</p>
      ) : groups.length === 0 ? (
        <p className={styles.muted}>You have not posted any jobs yet.</p>
      ) : (
        groups.map(({ job, applicants }) => (
          <div key={job._id} className={styles.card}>
            <h2>{job.title}</h2>
            {applicants.length === 0 ? (
              <p className={styles.muted}>No applicants yet.</p>
            ) : (
              <ul className={styles.plainList}>
                {applicants.map((applicant) => (
                  <li key={applicant._id} className={styles.listItem}>
                    <span>
                      <strong>{applicant.laborer?.name ?? 'Laborer no longer available'}</strong>
                      {applicant.laborer?.skills && ` - ${applicant.laborer.skills}`}
                      {placeOf(applicant.laborer) && ` (${placeOf(applicant.laborer)})`}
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
