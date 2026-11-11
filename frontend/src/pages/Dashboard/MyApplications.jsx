import { useEffect, useState } from 'react';
import ActingAs from '../../components/ActingAs';
import { applications } from '../../services/api';
import styles from './dashboard.module.css';

// Laborer "Applications" section: the chosen laborer's applications with job, company and status.
const MyApplications = ({ actingAsId, onActingAsChange }) => {
  const [list, setList] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setError('');
    if (!actingAsId) {
      setList([]);
      return undefined;
    }
    let ignore = false; // drop the answer if the laborer was changed while the request was running
    setLoading(true);
    applications
      .forLaborer(actingAsId)
      .then((data) => !ignore && setList(data))
      .catch((err) => !ignore && setError(err.message))
      .finally(() => !ignore && setLoading(false));
    return () => {
      ignore = true;
    };
  }, [actingAsId]);

  return (
    <div>
      <h2 className={styles.sectionTitle}>Job Application Tracking</h2>
      {error && <div className={styles.error}>{error}</div>}

      <div className={styles.card}>
        <ActingAs role="laborer" value={actingAsId} onChange={onActingAsChange} />
      </div>

      <div className={styles.card}>
        <h3>Your Applications</h3>
        {!actingAsId ? (
          <p className={styles.muted}>Choose a laborer to see their applications.</p>
        ) : loading ? (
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
