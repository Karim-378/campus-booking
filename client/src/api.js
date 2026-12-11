export const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:4000';
const BASE = `${API_URL}/api/v1`;

const store = {
  get access() { return localStorage.getItem('accessToken'); },
  get refresh() { return localStorage.getItem('refreshToken'); },
  set(a, r) { localStorage.setItem('accessToken', a); localStorage.setItem('refreshToken', r); },
  clear() { localStorage.removeItem('accessToken'); localStorage.removeItem('refreshToken'); },
};
export const tokens = store;

let refreshing = null;
async function refreshTokens() {
  if (!store.refresh) throw new Error('No refresh token');
  if (!refreshing) {
    refreshing = fetch(`${BASE}/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken: store.refresh }),
    })
      .then(async (r) => {
        if (!r.ok) throw new Error('Session expired');
        const d = await r.json();
        store.set(d.accessToken, d.refreshToken);
      })
      .finally(() => { refreshing = null; });
  }
  return refreshing;
}

export class ApiError extends Error {
  constructor(status, message, details) { super(message); this.status = status; this.details = details; }
}

export async function api(path, { method = 'GET', body, form, params, retry = true } = {}) {
  const url = new URL(`${BASE}${path}`);
  if (params) Object.entries(params).forEach(([k, v]) => v !== '' && v != null && url.searchParams.set(k, v));
  const headers = {};
  if (store.access) headers.Authorization = `Bearer ${store.access}`;
  let payload;
  if (form) payload = form;
  else if (body) { headers['Content-Type'] = 'application/json'; payload = JSON.stringify(body); }

  const res = await fetch(url, { method, headers, body: payload });
  if (res.status === 401 && retry && store.refresh && !path.startsWith('/auth/')) {
    try {
      await refreshTokens();
      return api(path, { method, body, form, params, retry: false });
    } catch {
      store.clear();
      window.dispatchEvent(new Event('auth:logout'));
    }
  }
  if (res.status === 204) return null;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, data.error || 'Request failed', data.details);
  return data;
}
