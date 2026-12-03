import { request } from './http.js';

const a = (path, opts = {}) => request(path, { as: 'admin', ...opts });
const json = (path, method, body) => a(path, { method, json: body });

async function downloadBlob(res, filename) {
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  try {
    const el = document.createElement('a');
    el.href = url;
    el.download = filename;
    document.body.appendChild(el);
    el.click();
    el.remove();
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

export const adminApi = {
  /* organisation */
  org: (signal) => a('/api/org', { signal }), // { plan, usage }
  analytics: (signal) => a('/api/admin/analytics', { signal }),

  /* staff */
  staff: async (signal) => (await a('/api/admin/staff', { signal })).staff || [],
  saveStaff: ({ email, fullName, roleKey, password }) => json('/api/admin/staff', 'POST', { email, fullName, roleKey, password }),
  updateStaff: (email, patch) => json(`/api/admin/staff/${encodeURIComponent(email)}`, 'PATCH', patch),
  removeStaff: (email) => a(`/api/admin/staff/${encodeURIComponent(email)}`, { method: 'DELETE' }),
  setStaffActive: (email, active) => a(`/api/admin/staff/${encodeURIComponent(email)}/${active ? 'activate' : 'deactivate'}`, { method: 'POST' }),
  resetStaffPassword: (email, password) => json(`/api/admin/staff/${encodeURIComponent(email)}/reset-password`, 'PATCH', { password }),

  /* organisation settings */
  updateOrg: (patch) => json('/api/org', 'PATCH', patch),

  /* per-person overrides */
  rolePolicies: async (signal) => (await a('/api/admin/role-policies', { signal })).policies || [],
  saveRolePolicy: (email, permissions) => json(`/api/admin/role-policies/${encodeURIComponent(email)}`, 'POST', { permissions }),

  /* roles */
  roles: (signal) => a('/api/admin/roles', { signal }), // { roles, permissions }
  createRole: ({ key, name, permissions }) => json('/api/admin/roles', 'POST', { key, name, permissions }),
  deleteRole: (key) => a(`/api/admin/roles/${encodeURIComponent(key)}`, { method: 'DELETE' }),

  /* students */
  students: async (signal) => (await a('/api/admin/students', { signal })).students || [],
  deleteStudent: (regNo) => a(`/api/admin/students/${encodeURIComponent(regNo)}`, { method: 'DELETE' }),
  deleteStudents: (regNos) => json('/api/admin/students/bulk-delete', 'POST', { regNos }),
  deleteAllStudents: (confirmText) => json('/api/admin/students', 'DELETE', { confirmText }),
  importStudents: ({ file, stream, section, manualStudents }) => {
    const form = new FormData();
    if (file) form.append('file', file);
    if (stream) form.append('stream', stream);
    if (section) form.append('section', section);
    if (manualStudents) form.append('manualStudents', manualStudents);
    return a('/api/admin/students/import', { method: 'POST', body: form });
  },
  downloadTemplate: async () => downloadBlob(await a('/api/admin/students/template', { raw: true }), 'students-import-template.xlsx'),

  /* subjects + assignments */
  subjects: async (signal) => (await a('/api/admin/subjects', { signal })).subjects || [],
  createSubject: ({ code, name }) => json('/api/admin/subjects', 'POST', { code, name }),
  updateSubject: (id, patch) => json(`/api/admin/subjects/${id}`, 'PATCH', patch),
  matrix: async (signal) => (await a('/api/admin/assignments/matrix', { signal })).assignments || [],
  assignBulk: (body) => json('/api/admin/assign/bulk', 'POST', body), // mode: assign | unassign | assign-subject | unassign-subject
  assignStaffSubject: (staffEmail, subjectId) => json('/api/admin/assign/staff-subject', 'POST', { staffEmail, subjectId }),

  /* passwords */
  studentPasswords: (q, signal) => a('/api/superadmin/student-passwords', { params: { q }, signal }), // { students, summary }
  resetStudentPassword: (regNo, password) => json(`/api/superadmin/student-passwords/${encodeURIComponent(regNo)}/reset`, 'POST', { password }),
  changeOwnPassword: ({ currentPassword, newPassword, confirmPassword }) =>
    json('/api/superadmin/password/change', 'POST', { currentPassword, newPassword, confirmPassword }),

  /* operations */
  dbStatus: (signal) => a('/api/superadmin/db-status', { signal }),
  liveUsers: (signal) => a('/api/superadmin/active-users/live', { signal }),
  audit: async (limit, signal) => (await a('/api/superadmin/audit-logs', { params: { limit }, signal })).logs || [],
  backups: async (signal) => (await a('/api/superadmin/database/backups', { signal })).backups || [],
  restoreBackup: (backupId) => json('/api/superadmin/database/restore', 'POST', { backupId, confirmation: 'RESTORE DATABASE' }),
  wipeData: () => json('/api/superadmin/database/wipe', 'POST', { confirmation: 'WIPE DATABASE' }),
  forceLogout: (token) => json('/api/superadmin/active-users/force-logout', 'POST', { token }),
  createBackup: async () => (await json('/api/superadmin/database/backup', 'POST', {})).backup,
  downloadBackup: async (backup) => downloadBlob(await a(`/api/superadmin/database/backup/${backup.id}/download`, { raw: true }), backup.file_name || 'backup.json'),
};
