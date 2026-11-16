import { useEffect, useState } from 'react';
import { isServerSlow, onServerSlowChange } from '../../services/api';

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
      style={{ position: 'fixed', bottom: '1rem', left: '50%', transform: 'translateX(-50%)', maxWidth: '90vw', margin: 0, padding: '0.75rem 1rem', borderRadius: 6, background: '#fff8e1', border: '1px solid #f0d98c', color: '#5f4b00', zIndex: 1000 }}
    >
      The server is waking up. This can take up to a minute.
    </p>
  );
};

export default ServerWakingNotice;
