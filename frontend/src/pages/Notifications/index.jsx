import { useEffect, useRef, useState } from 'react';
import { homeFor, useAuth } from '../../auth/AuthContext';
import { WorkMasthead } from '../../components/WorkPages';
import Button from '../../components/Button';
import Inputs from '../../components/Inputs';
import styles from './notifications.module.css';

const ALERT_TYPES = [
  { value: 'sms', label: 'SMS' },
  { value: 'email', label: 'Email' },
];

const SAMPLE_MESSAGES = [
  'New job match: Construction Worker needed in New York',
  'Your application for Plumber position has been viewed',
  'Reminder: Complete your safety training course',
  'New message from employer regarding your application',
  'Job alert: 5 new positions match your skills',
];

const EMPTY_ALERT = { type: '', recipient: '', message: '' };

const randomNotification = (id) => ({
  id,
  message: SAMPLE_MESSAGES[Math.floor(Math.random() * SAMPLE_MESSAGES.length)],
  time: new Date().toLocaleTimeString(),
});

const Notifications = () => {
  const { user } = useAuth();
  const nextId = useRef(0);
  const [alertForm, setAlertForm] = useState(EMPTY_ALERT);
  const [status, setStatus] = useState(null); // { sent: boolean, text: string }
  const [notifications, setNotifications] = useState(() =>
    Array.from({ length: 3 }, () => randomNotification(nextId.current++))
  );

  // Simulated real-time notifications: every 10-20s, 70% chance of a new one.
  useEffect(() => {
    let timer;
    const schedule = () => {
      timer = setTimeout(() => {
        if (Math.random() < 0.7) {
          setNotifications((list) => [randomNotification(nextId.current++), ...list]);
        }
        schedule();
      }, 10000 + Math.random() * 10000);
    };
    schedule();
    return () => clearTimeout(timer);
  }, []);

  // Clear the pending "sent" confirmation if we leave the page mid-send.
  const sendTimer = useRef();
  useEffect(() => () => clearTimeout(sendTimer.current), []);

  const onChange = (e) => setAlertForm({ ...alertForm, [e.target.name]: e.target.value });

  const onSubmit = (e) => {
    e.preventDefault();
    const { type, recipient, message } = alertForm;
    setStatus({ sent: false, text: `Sending ${type.toUpperCase()} alert...` });
    // Simulated send.
    sendTimer.current = setTimeout(() => {
      setStatus({ sent: true, text: `${type.toUpperCase()} alert sent to ${recipient}: "${message}"` });
      setAlertForm(EMPTY_ALERT);
    }, 1000);
  };

  return (
    <div className={styles.root}>
      <WorkMasthead links={[{ to: '/', label: 'Home' }, { to: homeFor(user.role), label: user.role === 'admin' ? 'Admin panel' : 'Dashboard' }]} />
      <main className={styles.main}>
        <header className={styles.pageHeader}>
          <p className={styles.label}>Workspace / Updates</p>
          <h1>Notifications and alerts</h1>
          <p className={styles.intro}>Try the demo alert form and explore sample notifications. No real SMS or email is sent.</p>
        </header>
        <div className={styles.container}>
          <div className={styles.card}>
            <h2>SMS and Email Alerts</h2>
            <form onSubmit={onSubmit}>
              <Inputs
                label="Alert Type:"
                id="type"
                options={ALERT_TYPES}
                placeholder="Select an alert type"
                value={alertForm.type}
                onChange={onChange}
                required
              />
              <Inputs label="Recipient:" id="recipient" type="text" value={alertForm.recipient} onChange={onChange} required />
              <Inputs label="Message:" id="message" type="text" value={alertForm.message} onChange={onChange} required />
              <Button type="submit" small>
                Send Alert
              </Button>
            </form>
            {status && (
              <div role="status" className={`${styles.alert} ${status.sent ? styles.alertSuccess : ''}`}>{status.text}</div>
            )}
          </div>

          <div className={styles.card}>
            <h2>
              In-App Notifications
              {notifications.length > 0 && <span className={styles.badge}>{notifications.length}</span>}
            </h2>
            <ul className={styles.list}>
              {notifications.map(({ id, message, time }) => (
                <li key={id} className={styles.item}>
                  {message}
                  <div className={styles.time}>{time}</div>
                </li>
              ))}
            </ul>
            {!notifications.length && <p className={styles.muted}>No notifications to show.</p>}
            <Button small onClick={() => setNotifications([])}>
              Clear All
            </Button>
          </div>
        </div>
      </main>
    </div>
  );
};

export default Notifications;
