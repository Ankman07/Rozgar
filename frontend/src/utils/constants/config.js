// Empty by default so requests go through the Vite dev proxy; set VITE_API_URL for other environments.
export const API_BASE_URL = import.meta.env.VITE_API_URL ?? '';
