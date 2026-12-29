const BASE = import.meta.env.DEV
  ? import.meta.env.VITE_API_URL || 'http://localhost:5000/api'
  : '/api';

export async function api(path, { method = 'GET', body, blob } = {}) {
  const token = localStorage.getItem('token');
  const headers = {};
  const isFormData =
    typeof FormData !== 'undefined' && body instanceof FormData;
  if (body !== undefined && !isFormData) {
    headers['Content-Type'] = 'application/json';
  }
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(BASE + path, {
    method,
    headers,
    body:
      body === undefined ? undefined : isFormData ? body : JSON.stringify(body),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    const error = new Error(err.error || 'Request failed');
    error.status = res.status;
    throw error;
  }

  return blob ? res.blob() : res.json();
}
