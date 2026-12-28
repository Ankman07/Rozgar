import { getToken } from '../auth/session';
import { API_BASE_URL } from '../utils/constants/config';

// Called when the API answers 401 to a request that carried a token (it expired, or the user was deleted).
// AuthContext registers a function here that clears the session, which sends the user to /login.
let onUnauthorized = null;
export const setUnauthorizedHandler = (handler) => {
  onUnauthorized = handler;
};

// ?a=1&skill=x&skill=y from { a: 1, skill: ['x', 'y'] }. Empty values and empty lists are left out.
export const toQueryString = (params = {}) => {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    for (const item of [].concat(value ?? [])) {
      if (item !== '' && item !== null && item !== undefined) query.append(key, item);
    }
  }
  const text = query.toString();
  return text ? `?${text}` : '';
};

// A free hosting plan puts the API to sleep when nobody has used it for a while, and the first request after that
// can take up to a minute. A request that is still waiting after 3 seconds marks the server as "slow", and the app
// shows a calm message (see ServerWakingNotice). Nothing is retried: the request just keeps waiting.
export const SLOW_AFTER_MS = 3000;
let slowRequests = 0; // requests that have been waiting longer than SLOW_AFTER_MS right now
const slowListeners = new Set();
const notifySlow = () => slowListeners.forEach((listener) => listener(slowRequests > 0));

export const isServerSlow = () => slowRequests > 0;
// Calls `listener(true or false)` whenever the "server is slow" state changes. Returns a function that stops listening.
export const onServerSlowChange = (listener) => {
  slowListeners.add(listener);
  return () => slowListeners.delete(listener);
};

// Small fetch wrapper: sends/receives JSON and turns error responses into thrown Errors.
// `signal` (an AbortController signal) lets a caller cancel the request; fetch then rejects with an AbortError.
const request = async (method, path, body, { signal } = {}) => {
  const token = getToken();
  const headers = {};
  if (body) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;

  let markedSlow = false;
  const slowTimer = setTimeout(() => {
    markedSlow = true;
    slowRequests += 1;
    if (slowRequests === 1) notifySlow();
  }, SLOW_AFTER_MS);

  let response;
  try {
    response = await fetch(`${API_BASE_URL}/api${path}`, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
      signal,
    });
  } catch (err) {
    // A cancelled request stays an AbortError: callers check for it and stay quiet.
    if (err.name === 'AbortError') throw err;
    // fetch's own message ("Failed to fetch") differs between browsers and tells a user nothing to do.
    // No automatic retry: a POST may have reached the server even though its answer never came back.
    throw Object.assign(new Error('Could not reach the server. Check your connection and try again.'), { code: 'network' });
  } finally {
    // The answer came (or the request failed or was cancelled): stop the timer, and clear the "slow" state if this
    // request was the one that had set it.
    clearTimeout(slowTimer);
    if (markedSlow) {
      slowRequests -= 1;
      if (slowRequests === 0) notifySlow();
    }
  }
  if (response.status === 204) return null; // DELETE: success, no body
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    if (response.status === 401 && token) onUnauthorized?.();
    const error = new Error(data.error ?? `Request failed with status ${response.status}`);
    error.status = response.status; // lets callers react to a specific case, e.g. 409 "already applied"
    error.details = data.details; // [{ field, message }] from validation errors (400)
    error.code = data.code; // a stable machine-readable reason, e.g. 'captcha_failed'. Read this, not the message.
    if (response.status === 429) {
      // Seconds until the rate limit allows another try. The header is the standard source; the body repeats it
      // because a browser on another origin can only read headers the API exposes.
      error.retryAfter = Number(response.headers.get('Retry-After')) || data.retryAfter || undefined;
    }
    throw error;
  }
  return data;
};

export const auth = {
  register: (data) => request('POST', '/auth/register', data),
  login: (data) => request('POST', '/auth/login', data),
  me: () => request('GET', '/auth/me'),
};

// The laborer or contractor profile behind a login. Only its owner may change it. PATCH sends just the changed fields.
export const profiles = {
  update: (role, id, changes) => request('PATCH', `/${role === 'contractor' ? 'contractors' : 'laborers'}/${id}`, changes),
};

// Jobs: search and get are public; create, update and delete need the right login.
// search takes q, district, nearby, location, skill (a list), minPay, maxPay, period, sort, page, limit and answers
// { data, page, limit, total, totalPages }.
export const jobs = {
  search: (params, options) => request('GET', `/jobs${toQueryString(params)}`, undefined, options),
  get: (id) => request('GET', `/jobs/${id}`),
  create: (data) => request('POST', '/jobs', data),
  update: (id, data) => request('PATCH', `/jobs/${id}`, data),
  remove: (id) => request('DELETE', `/jobs/${id}`),
};

// Jobs of one contractor: GET /api/contractors/:contractorId/jobs. Takes the same parameters as jobs.search,
// plus status (open, closed or all), which only the contractor who owns the list is given. Paginated.
export const contractorJobs = (contractorId, params, options) =>
  request('GET', `/contractors/${contractorId}/jobs${toQueryString(params)}`, undefined, options);

// Applications are created and listed under their parent, and changed by their own id.
export const applications = {
  apply: (jobId, data) => request('POST', `/jobs/${jobId}/applications`, data),
  forJob: (jobId) => request('GET', `/jobs/${jobId}/applications`),
  forLaborer: (laborerId) => request('GET', `/laborers/${laborerId}/applications`),
  setStatus: (id, status) => request('PATCH', `/applications/${id}`, { status }),
  remove: (id) => request('DELETE', `/applications/${id}`),
};
