import { API_BASE_URL } from '../utils/constants/Django';

// Django's registration views read request.POST, so send form-encoded data.
const postForm = async (path, data) => {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(data),
  });
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(body.error ?? `Request failed with status ${response.status}`);
  }
  return response.json();
};

export const registerLaborer = (data) => postForm('/registration/api/register-laborer/', data);
export const registerContractor = (data) => postForm('/registration/api/register-contractor/', data);
