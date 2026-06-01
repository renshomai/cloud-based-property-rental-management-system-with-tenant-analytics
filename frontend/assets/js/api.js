/* PropRMS — API Fetch Wrapper */

const API_BASE = '/api/v1';

async function apiFetch(endpoint, options = {}) {
  const token = localStorage.getItem('prms_token');
  const isFormData = options.body instanceof FormData;

  const res = await fetch(`${API_BASE}${endpoint}`, {
    ...options,
    headers: {
      ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
  });

  if (res.status === 401) {
    localStorage.removeItem('prms_token');
    localStorage.removeItem('prms_role');
    localStorage.removeItem('prms_user');
    window.location.href = '/login';
    return;
  }

  const data = await res.json();
  if (!data.success) throw new Error(data.message || 'Request failed');
  return data;
}

const api = {
  get:    (path)       => apiFetch(path, { method: 'GET' }),
  post:   (path, body) => apiFetch(path, { method: 'POST',   body: JSON.stringify(body) }),
  put:    (path, body) => apiFetch(path, { method: 'PUT',    body: JSON.stringify(body) }),
  patch:  (path, body) => apiFetch(path, { method: 'PATCH',  body: JSON.stringify(body) }),
  delete: (path)       => apiFetch(path, { method: 'DELETE' }),
  upload: (path, fd)   => apiFetch(path, { method: 'POST',   body: fd }),
};
