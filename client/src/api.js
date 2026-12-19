// One small wrapper around fetch so every call handles the token and errors the same way.
let token = localStorage.getItem('token');

export const setToken = (t) => {
  token = t;
  if (t) localStorage.setItem('token', t);
  else localStorage.removeItem('token');
};
export const getToken = () => token;

export async function api(path, { method = 'GET', body } = {}) {
  const res = await fetch(`/api${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (res.status === 204) return null;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    // Show the first field-level message if the server sent one.
    const detail = data.details?.[0]?.message;
    const error = new Error(detail || data.error || 'Request failed');
    error.status = res.status;
    throw error;
  }
  return data;
}
