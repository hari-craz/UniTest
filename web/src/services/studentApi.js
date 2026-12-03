import { request, readSession } from './http.js';

const s = (path, opts = {}) => request(path, { as: 'student', ...opts });

export const studentApi = {
  /* submissions */
  submissions: async ({ rollNumber, includeArchived = false, signal } = {}) =>
    (await s('/api/submissions', { params: { rollNumber, includeArchived: String(includeArchived) }, signal })).submissions || [],
  createSubmission: (submission) => s('/api/submissions', { method: 'POST', json: submission }),
  updateSubmission: (id, updates) => s(`/api/submissions/${encodeURIComponent(id)}`, { method: 'PATCH', json: updates }),
  deleteSubmission: (id) => s(`/api/submissions/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  /* profile + subjects */
  profile: (signal) => s('/api/student/profile', { signal }),
  subjects: async (signal) => (await s('/api/student/subjects', { signal })).subjects || [],
  staff: async (subjectId, signal) => (await s('/api/student/staff', { params: { subjectId }, signal })).staff || [],

  /* communication */
  emergency: async (signal) => (await s('/api/student/messages/emergency', { signal })).banners || [],
  announcements: async (signal) => (await s('/api/student/messages/announcements', { signal })).announcements || [],
  markRead: (id) => s(`/api/student/messages/${encodeURIComponent(id)}/read`, { method: 'POST' }),
  threads: async (signal) => (await s('/api/student/qa/threads', { signal })).threads || [],
  createThread: ({ subjectId, staffEmail, title, message }) =>
    s('/api/student/qa/threads', { method: 'POST', json: { subjectId, staffEmail, title, message } }),
  threadMessages: async (id) => (await s(`/api/student/qa/threads/${encodeURIComponent(id)}/messages`)).messages || [],

  /* materials, notes, presentations */
  materials: async (subjectId, signal) => (await s('/api/student/materials', { params: { subjectId }, signal })).materials || [],
  materialFile: (id) => s(`/api/materials/${encodeURIComponent(id)}/file`, { raw: true }),
  notes: (signal) => s('/api/student/notes', { signal }), // { notes, quota }
  uploadNotes: (files) => {
    const form = new FormData();
    files.forEach((f) => form.append('files', f));
    return s('/api/student/notes', { method: 'POST', body: form });
  },
  deleteNote: (storedName) => s(`/api/student/notes/${encodeURIComponent(storedName)}`, { method: 'DELETE' }),
  ppts: async (subjectId, signal) => (await s('/api/student/ppts', { params: { subjectId }, signal })).ppts || [],
  uploadPpt: ({ subjectId, title, file }) => {
    const form = new FormData();
    form.append('subjectId', String(subjectId));
    if (title) form.append('title', title);
    form.append('file', file);
    return s('/api/student/ppts', { method: 'POST', body: form });
  },

  /** Upload answer-sheet files with progress. Resolves to the list of stored file URLs. */
  uploadFiles(files, onProgress, subjectId) {
    const token = readSession('student')?.token;
    if (!token) return Promise.reject(new Error('Unauthorized'));
    const form = new FormData();
    // subjectId must come before the files so the server can tag them; staff can only open files tagged with their subject.
    if (/^\d+$/.test(String(subjectId ?? ''))) form.append('subjectId', String(subjectId));
    files.forEach((f) => form.append('files', f));
    const fallbackTotal = files.reduce((sum, f) => sum + (Number(f.size) || 0), 0);

    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', '/api/upload', true);
      xhr.setRequestHeader('Authorization', `Bearer ${token}`);
      let lastLoaded = 0;
      let lastTs = Date.now();
      xhr.upload.onprogress = (e) => {
        const loaded = Number(e.loaded) || 0;
        const total = e.lengthComputable && e.total > 0 ? Number(e.total) : fallbackTotal;
        const now = Date.now();
        const dt = Math.max((now - lastTs) / 1000, 0.001);
        const bytesPerSecond = Math.max(0, loaded - lastLoaded) / dt;
        lastLoaded = loaded;
        lastTs = now;
        onProgress?.(total > 0 ? (loaded / total) * 100 : 0, bytesPerSecond);
      };
      xhr.onerror = () => reject(new Error('Upload failed - network error'));
      xhr.onload = () => {
        if (xhr.status < 200 || xhr.status >= 300) {
          let message = 'Upload failed';
          try { message = JSON.parse(xhr.responseText)?.error || message; } catch { message = xhr.responseText || message; }
          reject(new Error(message));
          return;
        }
        try {
          resolve((JSON.parse(xhr.responseText || '{}').files || []).map((f) => f.url));
        } catch {
          reject(new Error('Invalid upload response'));
        }
      };
      xhr.send(form);
    });
  },
};
