// Every network call in the app goes through this file.
// Endpoint paths, payload field names and storage keys are unchanged from the
// original HTML/JS version.

export const SESSION_KEYS = {
  student: 'chemtest_student',
  staff: 'chemtest_staff',
  admin: 'chemtest_superadmin',
  platform: 'unitest_platform',
};

export const ROLES = Object.keys(SESSION_KEYS);

/* ---------- session storage ---------- */
export function readSession(role) {
  try {
    return JSON.parse(sessionStorage.getItem(SESSION_KEYS[role]) || 'null');
  } catch {
    return null;
  }
}

export function writeSession(role, data) {
  const value = role === 'platform' ? data : { ...data, loggedInAt: new Date().toISOString() };
  try {
    sessionStorage.setItem(SESSION_KEYS[role], JSON.stringify(value));
  } catch { /* storage unavailable */ }
  return value;
}

export function clearSession(role) {
  try { sessionStorage.removeItem(SESSION_KEYS[role]); } catch { /* ignore */ }
}

export const UNAUTHORIZED_EVENT = 'unitest:unauthorized';

/* ---------- core request ---------- */
export class ApiError extends Error {
  constructor(message, { status, code, body } = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.body = body;
  }
}

function buildUrl(path, params) {
  if (!params) return path;
  const qs = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') qs.set(k, String(v));
  });
  const s = qs.toString();
  return s ? `${path}${path.includes('?') ? '&' : '?'}${s}` : path;
}

/**
 * request(path, { as: 'student'|'staff'|'admin'|'platform'|null, method, params, json, body, headers, raw, signal, token })
 * - `as` picks the stored session whose bearer token is sent
 * - `json` is serialised as the request body
 * - `raw: true` returns the Response (for blob downloads)
 */
export async function request(path, opts = {}) {
  const { as, method = 'GET', params, json, body, headers = {}, raw = false, signal, token } = opts;
  const bearer = token || (as ? readSession(as)?.token : null);
  const init = {
    method,
    signal,
    headers: { ...(bearer ? { Authorization: `Bearer ${bearer}` } : {}), ...headers },
  };
  if (json !== undefined) {
    init.headers['Content-Type'] = 'application/json';
    init.body = JSON.stringify(json);
  } else if (body !== undefined) {
    init.body = body;
  }
  if (method === 'GET') init.cache = 'no-store';

  let res;
  try {
    res = await fetch(buildUrl(path, params), init);
  } catch (err) {
    if (err?.name === 'AbortError') throw err;
    throw new ApiError('Network error. Check your connection and try again.', { status: 0, code: 'NETWORK' });
  }

  if (raw && res.ok) return res;

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && as && !token) {
      clearSession(as);
      window.dispatchEvent(new CustomEvent(UNAUTHORIZED_EVENT, { detail: { role: as } }));
    }
    throw new ApiError(data?.error || `Request failed (${res.status})`, {
      status: res.status,
      code: data?.code,
      body: data,
    });
  }
  return data;
}

/* ---------- small helpers shared by pages ---------- */
export const remember = {
  get: (key, fallback = '') => {
    try { return localStorage.getItem(key) ?? fallback; } catch { return fallback; }
  },
  set: (key, value) => {
    try { if (value) localStorage.setItem(key, value); else localStorage.removeItem(key); } catch { /* ignore */ }
  },
};
