import { useRef, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../auth/AuthContext';
import { destinationFor } from '../../auth/destination';
import Button from '../../components/Button';
import Inputs from '../../components/Inputs';
import TurnstileWidget from '../../components/TurnstileWidget';
import { AccessLayout } from '../../components/WorkPages';
import { captchaMessage } from '../../utils/captchaMessages';
import { useCountdown } from '../../utils/hooks/useCountdown';
import styles from './login.module.css';

const Login = () => {
  const navigate = useNavigate();
  const from = useLocation().state?.from; // set by ProtectedRoute when it sent the visitor here
  const { user, login } = useAuth();
  const [form, setForm] = useState({ email: '', password: '' });
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const wait = useCountdown(); // runs after a 429 "too many attempts"
  const [token, setToken] = useState(''); // the captcha proof; empty until the widget has produced one
  const widget = useRef(null);

  // Someone who is already logged in has no reason to see the form.
  if (user) return <Navigate to={destinationFor(from, user.role)} replace />;

  const onChange = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  const onSubmit = async (e) => {
    e.preventDefault();
    if (!token) return; // never send the form without a token (the button is disabled, but Enter can submit too)
    setError('');
    setSubmitting(true);
    try {
      const loggedIn = await login(form.email, form.password, token);
      navigate(destinationFor(from, loggedIn.role), { replace: true });
    } catch (err) {
      if (err.status === 429) {
        // The rate limit says wait: count down instead of letting the user keep pressing the button.
        wait.start(err.retryAfter);
      } else {
        // The server gives the same message for an unknown email and a wrong password on purpose.
        setError(captchaMessage(err) ?? err.message);
      }
      setSubmitting(false);
      // A token works once. Whatever went wrong, ask the widget for a new one.
      setToken('');
      widget.current?.reset();
    }
  };

  return (
    <AccessLayout>
      <header className={styles.header}>
        <p className={styles.kicker}>Member entrance</p>
        <h1>Login</h1>
        <p className={styles.intro}>Sign in to pick up where you left off.</p>
      </header>
      <div className={styles.content}>
        <form onSubmit={onSubmit}>
          <Inputs label="Email" id="email" type="email" autoComplete="email" value={form.email} onChange={onChange} required />
          <Inputs
            label="Password"
            id="password"
            type="password"
            autoComplete="current-password"
            value={form.password}
            onChange={onChange}
            required
          />
          <TurnstileWidget ref={widget} action="login" onToken={setToken} onExpire={() => setToken('')} />
          {wait.remaining > 0 ? (
            <p role="alert" className={styles.error}>
              Too many attempts. Try again in {wait.remaining} {wait.remaining === 1 ? 'second' : 'seconds'}.
            </p>
          ) : (
            error && (
              <p role="alert" className={styles.error}>
                {error}
              </p>
            )
          )}
          <Button type="submit" fullWidth disabled={submitting || wait.remaining > 0 || !token}>
            {submitting ? 'Logging in...' : 'Login'}
          </Button>
        </form>
        <div className={styles.helpLinks}>
          No account yet? <Link to="/signup">Sign up</Link>
        </div>
      </div>
    </AccessLayout>
  );
};

export default Login;
