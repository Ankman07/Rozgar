import { useEffect, useState } from 'react';
import { useAuth } from '../../auth/AuthContext';
import { applications } from '../../services/api';
import styles from './dashboard.module.css';

// Laborer "Applications" section: the logged-in laborer's applications with job, company and status.
const MyApplications = () => {
  const { user } = useAuth();
  const [list, setList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    applications
      .forLaborer(user.profile)
      .then(setList)
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [user.profile]);

  return (
    <div>
      <h2 className={styles.sectionTitle}>Job Application Tracking</h2>
      {error && <div className={styles.error}>{error}</div>}

      <div className={styles.card}>
        <h3>Your Applications</h3>
        {loading ? (
          <p className={styles.muted}>Loading...</p>
        ) : list.length === 0 ? (
          <p className={styles.muted}>No applications yet.</p>
        ) : (
          <ul className={styles.plainList}>
            {list.map((application) => (
              <li key={application._id} className={styles.listItem}>
                <span>
                  <strong>{application.job?.title ?? 'Job no longer available'}</strong>
                  {application.job?.postedBy?.companyName && ` - ${application.job.postedBy.companyName}`}
                </span>
                <span>{application.status}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
};

export default MyApplications;
