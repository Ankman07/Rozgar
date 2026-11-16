// What a production build needs to know, checked when the bundle is built (vite.config.js calls this).
//
// Vite writes every VITE_* variable INTO the JavaScript at build time, as plain text that anyone can read in the
// browser. That has two consequences. A variable that is missing at build time is not "read later": the bundle is
// finished without it, and the deployed site would call the wrong address. And nothing secret may ever be a VITE_*
// variable. So only two are used: the API address and the Turnstile SITE key (which is public by design).
//
// Pure (it only reads the object it is given), so it can be unit-tested. Messages never repeat a value.

// Cloudflare's published test site keys. A production build with one of them would show a widget that always
// passes in the browser while the production server rejects its token: a broken sign-up that looks fine.
const TEST_SITE_KEYS = ['1x00000000000000000000AA', '2x00000000000000000000AB', '1x00000000000000000000BB', '2x00000000000000000000BB', '3x00000000000000000000FF'];

export const productionEnvProblems = (env) => {
  const problems = [];
  const apiUrl = (env.VITE_API_URL ?? '').trim();

  if (apiUrl === '') {
    problems.push('VITE_API_URL is not set. Set it to the address of the API, for example https://your-api.example (no trailing slash). Without it the site would call itself, and every request would fail.');
  } else if (!apiUrl.startsWith('https://')) {
    problems.push('VITE_API_URL must start with https://. A page served over https cannot call an http address (the browser blocks it).');
  } else if (apiUrl.endsWith('/')) {
    problems.push('VITE_API_URL must not end with "/": the app adds "/api/..." itself, so the address would contain "//".');
  }

  const siteKey = (env.VITE_TURNSTILE_SITE_KEY ?? '').trim();
  if (siteKey === '') problems.push('VITE_TURNSTILE_SITE_KEY is not set. Without it the login and sign-up forms stay disabled.');
  else if (TEST_SITE_KEYS.includes(siteKey)) problems.push('VITE_TURNSTILE_SITE_KEY is one of Cloudflare\'s published test keys. Use the site key of your production widget.');

  return problems;
};

export const assertProductionEnv = (env) => {
  const problems = productionEnvProblems(env);
  if (problems.length > 0) {
    throw new Error(`The production build cannot be made with this environment:\n- ${problems.join('\n- ')}`);
  }
};
