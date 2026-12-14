const TOKEN_KEY = 'routeWiseToken';
const API_BASE = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');

export function getToken() {
  return localStorage.getItem(TOKEN_KEY) || null;
}

export function setToken(token) {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

export function clearToken() {
  localStorage.removeItem(TOKEN_KEY);
}

async function request(endpoint, options = {}) {
  const url = `${API_BASE}${endpoint}`;
  const headers = { ...(options.headers || {}) };
  const token = getToken();
  if (token && !headers.Authorization) {
    headers.Authorization = `Bearer ${token}`;
  }
  if (options.body && !(options.body instanceof FormData) && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }

  const res = await fetch(url, { ...options, headers });
  const contentType = res.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await res.json() : await res.text();

  if (!res.ok) {
    const message = (data && typeof data === 'object' && data.message)
      ? data.message
      : `Request failed (HTTP ${res.status})`;
    const err = new Error(message);
    err.status = res.status;
    throw err;
  }
  return data;
}

export const api = {
  health: () => request('/api/health'),
  auth: {
    register: (payload) => request('/api/auth/register', { method: 'POST', body: JSON.stringify(payload) }),
    login: (payload) => request('/api/auth/login', { method: 'POST', body: JSON.stringify(payload) }),
    logout: () => request('/api/auth/logout', { method: 'POST' }),
    getMe: () => request('/api/auth/me'),
    updateProfile: (payload) => request('/api/auth/profile', { method: 'PUT', body: JSON.stringify(payload) }),
    uploadAvatar: (file) => {
      const form = new FormData();
      form.append('avatar', file);
      return request('/api/auth/avatar', { method: 'POST', body: form });
    }
  },
  routes: {
    calculate: (payload) => request('/api/routes/calculate', { method: 'POST', body: JSON.stringify(payload) })
  },
  cities: {
    search: (q = '', limit = 25) => request(`/api/cities?q=${encodeURIComponent(q)}&limit=${limit}`),
    stats: () => request('/api/cities/stats')
  },
  fuelRates: {
    getAll: (search = '') => request(`/api/fuel-rates${search ? `?search=${encodeURIComponent(search)}` : ''}`)
  },
  trips: {
    getAll: ({ page = 1, limit = 20, q = '', fuelType = '' } = {}) => {
      const params = new URLSearchParams({ page: String(page), limit: String(limit) });
      if (q) params.set('q', q);
      if (fuelType && fuelType !== 'all') params.set('fuelType', fuelType);
      return request(`/api/trips?${params.toString()}`);
    },
    getStats: () => request('/api/trips/stats'),
    create: (payload) => request('/api/trips', { method: 'POST', body: JSON.stringify(payload) }),
    update: (id, payload) => request(`/api/trips/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(payload) }),
    remove: (id) => request(`/api/trips/${encodeURIComponent(id)}`, { method: 'DELETE' }),
    uploadAttachment: (id, file) => {
      const form = new FormData();
      form.append('attachment', file);
      return request(`/api/trips/${encodeURIComponent(id)}/attachment`, { method: 'POST', body: form });
    },
    fetchAttachmentBlob: async (id) => {
      const token = getToken();
      const res = await fetch(`${API_BASE}/api/trips/${encodeURIComponent(id)}/attachment`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {}
      });
      if (!res.ok) {
        let msg = `Failed to load receipt (HTTP ${res.status})`;
        try {
          const json = await res.json();
          if (json?.message) msg = json.message;
        } catch {}
        throw new Error(msg);
      }
      const blob = await res.blob();
      return {
        blobUrl: URL.createObjectURL(blob),
        contentType: res.headers.get('content-type') || blob.type || 'application/octet-stream'
      };
    }
  },
  feedback: {
    submit: (payload) => request('/api/feedback', { method: 'POST', body: JSON.stringify(payload) })
  }
};
