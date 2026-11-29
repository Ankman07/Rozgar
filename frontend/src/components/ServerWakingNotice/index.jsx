import { useEffect, useState } from 'react';
import { isServerSlow, onServerSlowChange } from '../../services/api';
import styles from './notice.module.css';

// Shown when a request to the API has been waiting for more than 3 seconds, which on a free hosting plan usually
// means the server was asleep and is starting. It goes away by itself when the answer arrives. It does not retry
// anything and does not claim to know the cause: it says what is probably happening and how long it can take.
const ServerWakingNotice = () => {
  const [slow, setSlow] = useState(isServerSlow);
  useEffect(() => onServerSlowChange(setSlow), []);

  if (!slow) return null;
  return (
    <p
      role="status"
      className={styles.notice}
    >
      The server is waking up. This can take up to a minute.
    </p>
  );
};

export default ServerWakingNotice;
