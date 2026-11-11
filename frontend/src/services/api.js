import { API_BASE_URL } from '../utils/constants/config';

// Small fetch wrapper: sends/receives JSON and turns error responses into thrown Errors.
const request = async (method, path, body) => {
  const response = await fetch(`${API_BASE_URL}/api${path}`, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  if (response.status === 204) return null; // DELETE: success, no body
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.error ?? `Request failed with status ${response.status}`);
    error.status = response.status; // lets callers react to a specific case, e.g. 409 "already applied"
    throw error;
  }
  return data;
};

// CRUD for one resource, e.g. resource('jobs') -> GET/POST /api/jobs, GET/PATCH/DELETE /api/jobs/:id
const resource = (name) => ({
  list: () => request('GET', `/${name}`),
  get: (id) => request('GET', `/${name}/${id}`),
  create: (data) => request('POST', `/${name}`, data),
  update: (id, data) => request('PATCH', `/${name}/${id}`, data),
  remove: (id) => request('DELETE', `/${name}/${id}`),
});

export const laborers = resource('laborers');
export const contractors = resource('contractors');
export const jobs = resource('jobs');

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
