import { getToken } from '../auth/session';
import { API_BASE_URL } from '../utils/constants/config';

// Called when the API answers 401 to a request that carried a token (it expired, or the user was deleted).
// AuthContext registers a function here that clears the session, which sends the user to /login.
let onUnauthorized = null;
export const setUnauthorizedHandler = (handler) => {
  onUnauthorized = handler;
};

// Small fetch wrapper: sends/receives JSON and turns error responses into thrown Errors.
const request = async (method, path, body) => {
  const token = getToken();
  const headers = {};
  if (body) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;

  const response = await fetch(`${API_BASE_URL}/api${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  if (response.status === 204) return null; // DELETE: success, no body
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    if (response.status === 401 && token) onUnauthorized?.();
    const error = new Error(data.error ?? `Request failed with status ${response.status}`);
    error.status = response.status; // lets callers react to a specific case, e.g. 409 "already applied"
    error.details = data.details; // [{ field, message }] from validation errors (400)
    throw error;
  }
  return data;
};

export const auth = {
  register: (data) => request('POST', '/auth/register', data),
  login: (data) => request('POST', '/auth/login', data),
  me: () => request('GET', '/auth/me'),
};

// Jobs: list and get are public; create, update and delete need the right login.
export const jobs = {
  list: () => request('GET', '/jobs'),
  get: (id) => request('GET', `/jobs/${id}`),
  create: (data) => request('POST', '/jobs', data),
  update: (id, data) => request('PATCH', `/jobs/${id}`, data),
  remove: (id) => request('DELETE', `/jobs/${id}`),
};

// Jobs of one contractor: GET /api/contractors/:contractorId/jobs
export const contractorJobs = (contractorId) => request('GET', `/contractors/${contractorId}/jobs`);

// Applications are created and listed under their parent, and changed by their own id.
export const applications = {
  apply: (jobId, data) => request('POST', `/jobs/${jobId}/applications`, data),
  forJob: (jobId) => request('GET', `/jobs/${jobId}/applications`),
  forLaborer: (laborerId) => request('GET', `/laborers/${laborerId}/applications`),
  setStatus: (id, status) => request('PATCH', `/applications/${id}`, { status }),
  remove: (id) => request('DELETE', `/applications/${id}`),
};
