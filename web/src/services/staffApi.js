import { request, readSession, ApiError } from './http.js';

const s = (path, opts = {}) => request(path, { as: 'staff', ...opts });

/** Fetch an authenticated file and hand it to the browser as a download. */
async function download(endpoint, filename, params) {
  const res = await s(endpoint, { params, raw: true });
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  try {
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

export const staffApi = {
  /* roster */
  subjects: async (signal) => (await s('/api/staff/subjects', { signal })).subjects || [],
  students: async (subjectId, signal) => (await s('/api/staff/students', { params: { subjectId }, signal })).students || [],

  /* submissions */
  submissions: async (subjectId, signal) =>
    (await s('/api/submissions', { params: { includeArchived: 'true', subjectId }, signal })).submissions || [],
  submission: async (id, signal) => (await s(`/api/submissions/${encodeURIComponent(id)}`, { signal })).submission,
  updateSubmission: async (id, updates) =>
    (await s(`/api/submissions/${encodeURIComponent(id)}`, { method: 'PATCH', json: updates })).submission,
  deleteSubmission: (id) => s(`/api/submissions/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  archiveAll: () => s('/api/submissions/archive-all', { method: 'POST' }),

  /* communication */
  announce: (body) => s('/api/staff/messages/announcement', { method: 'POST', json: body }),
  emergency: ({ title, message }) => s('/api/staff/messages/emergency', { method: 'POST', json: { title, message } }),
  materials: async (signal) => (await s('/api/staff/materials', { signal })).materials || [],
  uploadMaterial: ({ subjectId, title, description, file }) => {
    const form = new FormData();
    form.append('subjectId', String(subjectId));
    form.append('title', title);
    if (description) form.append('description', description);
    form.append('file', file);
    return s('/api/staff/materials', { method: 'POST', body: form });
  },
  materialFile: (id) => s(`/api/materials/${encodeURIComponent(id)}/file`, { raw: true }),

  /* student presentations */
  studentPpts: async (subjectId, signal) =>
    (await s('/api/staff/student-ppts', { params: { subjectId }, signal })).ppts || [],
  deletePpt: (storedName) => s(`/api/staff/student-ppts/${encodeURIComponent(storedName)}`, { method: 'DELETE' }),

  /* marks entry (AL / SSA) */
  marksEntry: async (subjectId, signal) => (await s('/api/staff/uhv-marks-entry', { params: { subjectId }, signal })).rows || [],
  saveMarksRow: ({ subjectId, regNo, al1, al2, ssa1, ssa2 }) =>
    s('/api/staff/uhv-marks-entry', { method: 'POST', json: { subjectId, regNo, al1, al2, ssa1, ssa2 } }),

  /* passwords */
  changeOwnPassword: (newPassword) => s('/api/auth/staff/password', { method: 'POST', json: { newPassword } }),
  changeStudentPassword: (regNo, newPassword) =>
    s('/api/auth/staff/student-password', { method: 'POST', json: { regNo, newPassword } }),

  /* reports */
  downloadGradedReport: () => download('/api/reports/graded.xlsx', 'graded-report.xlsx'),
  downloadMarksReport: (subjectId) => download('/api/reports/uhv-marks.xlsx', 'uhv-marks-list.xlsx', { subjectId }),
  downloadStudentList: () => download('/api/reports/students-list.xlsx', 'students-list.xlsx'),
};

/** URL for a student-uploaded presentation, with the staff token appended for /api/files links. */
export function pptUrl(url) {
  const raw = String(url || '').trim();
  if (!raw) return '';
  let out = raw;
  const base = () => encodeURIComponent(raw.split('/').pop() || '');
  if (raw.startsWith('/uploads/') || raw.startsWith('uploads/') || raw.startsWith('/api/uploads/')) out = `/api/files/${base()}`;
  if (/^https?:\/\//i.test(out)) return out;
  if (!out.startsWith('/')) return '';
  if (!out.startsWith('/api/files/')) return out;
  const token = readSession('staff')?.token;
  return token ? `${out}${out.includes('?') ? '&' : '?'}token=${encodeURIComponent(token)}` : out;
}

export { ApiError };
