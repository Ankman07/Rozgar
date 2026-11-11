// The only place that touches localStorage. The token is kept here between page loads.
// Every access is wrapped in try/catch because storage can be blocked (private windows, site settings);
// the app then simply behaves as if nobody is logged in after a reload.
//
// Trade-off, stated plainly: any script that runs on the page (XSS) can read localStorage, so a stolen token
// is possible. An httpOnly cookie avoids that but needs CSRF protection (see docs/design/decisions/010).
const KEY = 'rozgar.token';

export const getToken = () => {
  try {
    return window.localStorage.getItem(KEY);
  } catch {
    return null;
  }
};

export const saveToken = (token) => {
  try {
    window.localStorage.setItem(KEY, token);
  } catch {
    // Storage unavailable: the session lasts until the page is closed.
  }
};

export const clearToken = () => {
  try {
    window.localStorage.removeItem(KEY);
  } catch {
    // Nothing to clear.
  }
};
