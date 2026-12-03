import { request } from './http.js';

// Sign-in, sign-up and session probes.
export const authApi = {
  studentLogin: (regNo, password, orgSlug) =>
    request('/api/auth/student/login', { method: 'POST', json: { regNo, password, orgSlug: orgSlug || undefined } }),
  staffLogin: (email, password) =>
    request('/api/auth/staff/login', { method: 'POST', json: { email, password } }),
  platformLogin: (email, password) =>
    request('/api/auth/platform/login', { method: 'POST', json: { email, password } }),
  studentChangePassword: (newPassword, token) =>
    request('/api/auth/student/password', { method: 'POST', json: { newPassword }, token }),
  me: (role) => request('/api/auth/me', { as: role }),
  orgConfig: () => request('/api/orgs/config'),
  orgSignup: (payload) => request('/api/orgs/signup', { method: 'POST', json: payload }),
  recoverAdminPassword: ({ token, email, newPassword, confirmPassword }) =>
    request('/api/superadmin/password/recover', {
      method: 'POST',
      headers: { 'x-resync-token': token },
      json: { email, newPassword, confirmPassword },
    }),
  // Used to validate a stored session before auto-redirecting from /login.
  probe: {
    student: (s) => request('/api/submissions', { as: 'student', params: { rollNumber: s.regNo, includeArchived: 'false' } }),
    staff: () => request('/api/submissions', { as: 'staff', params: { includeArchived: 'true' } }),
    admin: () => request('/api/admin/staff', { as: 'admin' }),
  },
};

