import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { loadTurnstile } from '../../utils/loadTurnstile';
import Button from '../Button';
import styles from './turnstile.module.css';

// The site key is public (it ships to the browser). In development it is Cloudflare's published test key.
const SITE_KEY = import.meta.env.VITE_TURNSTILE_SITE_KEY;

// Cloudflare Turnstile, rendered explicitly. Props:
//   action    'login' or 'register'. The server requires the same value, so a token earned on one form cannot be
//             replayed on the other.
//   onToken   called with a fresh token when the challenge is solved
//   onExpire  called when the token is no longer usable (expired, or the widget is being removed)
// The parent reaches `reset()` through a ref. A token works once, so the form resets the widget after EVERY
// submit, successful or not; otherwise the second submit would send a spent token.
const TurnstileWidget = forwardRef(({ action, onToken, onExpire }, ref) => {
  const container = useRef(null);
  const widgetId = useRef(null);
  const [state, setState] = useState(SITE_KEY ? 'loading' : 'unavailable'); // loading | ready | unavailable
  const [attempt, setAttempt] = useState(0); // bumped by "Try again" to run the effect again

  // The latest callbacks, without making the effect depend on them (that would rebuild the widget on every render).
  const handlers = useRef({ onToken, onExpire });
  handlers.current = { onToken, onExpire };

  useImperativeHandle(ref, () => ({
    reset: () => {
      if (widgetId.current !== null && window.turnstile) window.turnstile.reset(widgetId.current);
    },
  }));

  useEffect(() => {
    if (!SITE_KEY) return undefined;
    // React StrictMode runs this effect, cleans up, and runs it again in development. `cancelled` makes the first
    // run's late result harmless, so only one widget ever exists.
    let cancelled = false;
    setState('loading');

    loadTurnstile()
      .then((turnstile) => {
        if (cancelled || !container.current) return;
        const narrow = container.current.clientWidth > 0 && container.current.clientWidth < 300; // "flexible" needs 300 px
        widgetId.current = turnstile.render(container.current, {
          sitekey: SITE_KEY,
          action,
          theme: 'light', // the app has a single, light theme
          language: 'auto',
          size: narrow ? 'compact' : 'flexible',
          callback: (token) => handlers.current.onToken?.(token),
          'expired-callback': () => handlers.current.onExpire?.(),
          'error-callback': () => {
            handlers.current.onExpire?.();
            setState('unavailable');
          },
        });
        setState('ready');
      })
      .catch(() => {
        if (!cancelled) setState('unavailable');
      });

    return () => {
      cancelled = true;
      if (widgetId.current !== null && window.turnstile) window.turnstile.remove(widgetId.current);
      widgetId.current = null;
      handlers.current.onExpire?.(); // whatever token the form held belonged to this widget
    };
  }, [action, attempt]);

  return (
    <div className={styles.wrapper}>
      {/* Always in the page, so the widget has somewhere to draw. Hidden while a message is shown. */}
      <div ref={container} className={styles.widget} hidden={state === 'unavailable'} />
      {state === 'loading' && <p className={styles.note}>Loading verification...</p>}
      {state === 'unavailable' && (
        <div role="alert" className={styles.problem}>
          <p>
            {SITE_KEY
              ? 'The verification could not be loaded. Check your connection, or whether a browser extension or privacy setting is blocking it.'
              : 'Verification is not set up (the site key is missing), so this form cannot be submitted.'}
          </p>
          {SITE_KEY && (
            <Button variant="secondary" small onClick={() => setAttempt((n) => n + 1)}>
              Try again
            </Button>
          )}
        </div>
      )}
    </div>
  );
});

TurnstileWidget.displayName = 'TurnstileWidget';
export default TurnstileWidget;
