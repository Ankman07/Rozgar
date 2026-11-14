// Cloudflare's script must be fetched from this exact address (it must not be proxied or cached by us).
// render=explicit: the widget is created by our code with turnstile.render(), not by scanning the page.
const SCRIPT_URL = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
const SCRIPT_ID = 'cloudflare-turnstile-script';

let pending = null;

// Loads the script once and resolves with window.turnstile. Every caller shares one request. If the load fails
// (offline, blocked by an extension or a privacy setting), the failure is forgotten, so calling this again
// tries again: that is what the "Try again" button relies on.
export const loadTurnstile = () => {
  if (typeof window !== 'undefined' && window.turnstile) return Promise.resolve(window.turnstile);
  if (pending) return pending;

  pending = new Promise((resolve, reject) => {
    const fail = () => {
      document.getElementById(SCRIPT_ID)?.remove();
      pending = null;
      reject(new Error('The verification script could not be loaded'));
    };
    const script = document.createElement('script');
    script.id = SCRIPT_ID;
    script.src = SCRIPT_URL;
    script.async = true;
    script.defer = true;
    script.onload = () => (window.turnstile ? resolve(window.turnstile) : fail());
    script.onerror = fail;
    document.head.appendChild(script);
  });
  return pending;
};
