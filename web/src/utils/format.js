import { readSession } from '../services/http.js';

export function formatBytes(bytes) {
  const value = Number(bytes || 0);
  if (!Number.isFinite(value) || value <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let i = 0;
  let v = value;
  while (v >= 1024 && i < units.length - 1) { v /= 1024; i += 1; }
  return `${v.toFixed(v >= 100 ? 0 : v >= 10 ? 1 : 2)} ${units[i]}`;
}

export function formatSpeed(bytesPerSecond) {
  if (!Number.isFinite(bytesPerSecond) || bytesPerSecond <= 0) return '0 KB/s';
  const kb = bytesPerSecond / 1024;
  if (kb < 1024) return `${kb.toFixed(kb >= 100 ? 0 : 1)} KB/s`;
  const mb = kb / 1024;
  return `${mb.toFixed(mb >= 10 ? 1 : 2)} MB/s`;
}

export function formatDate(value, opts = { day: '2-digit', month: 'short', year: 'numeric' }) {
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? '-' : d.toLocaleDateString('en-IN', opts);
}
export function formatDateTime(value) {
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? '-' : d.toLocaleString();
}

export function initials(name = '') {
  return String(name).split(/\s+/).filter(Boolean).map((w) => w[0]).join('').slice(0, 2).toUpperCase() || '?';
}

/** Grade letter, same thresholds as the original portal. */
export function gradeLetter(marks, total) {
  const p = (marks / (total || 100)) * 100;
  if (p >= 90) return 'A+';
  if (p >= 80) return 'A';
  if (p >= 70) return 'B+';
  if (p >= 60) return 'B';
  if (p >= 50) return 'C';
  return 'F';
}

/**
 * Stored files are served from /api/files/<name> and need the bearer token as a
 * query parameter when used in <img>/<a>. Mirrors the old resolveImageUrl().
 */
export function resolveFileUrl(src, role = 'student') {
  let candidate = src;
  if (candidate && typeof candidate === 'object') candidate = candidate.url || candidate.src || candidate.path || '';
  const raw = String(candidate || '').trim();
  if (!raw) return '';
  if (/^(data:|blob:)/i.test(raw)) return raw;

  let url = raw;
  const tail = (str, marker) => str.slice(marker.length).replace(/^\/+/, '');
  if (raw.startsWith('/api/uploads/')) url = `/api/files/${tail(raw, '/api/uploads/')}`;
  else if (raw.startsWith('/uploads/')) url = `/api/files/${tail(raw, '/uploads/')}`;
  else if (raw.startsWith('uploads/')) url = `/api/files/${tail(raw, 'uploads/')}`;
  else if (/^[a-zA-Z]:[\\/]/.test(raw) || raw.includes('\\')) {
    const name = raw.split(/[/\\]/).pop();
    url = name ? `/api/files/${name}` : '';
  } else if (/^https?:\/\//i.test(raw)) {
    try {
      const u = new URL(raw);
      const lower = u.pathname.toLowerCase();
      const f = lower.lastIndexOf('/files/');
      const up = lower.lastIndexOf('/uploads/');
      if (f >= 0) url = `/api/files/${u.pathname.slice(f + 7).replace(/^\/+/, '')}`;
      else if (up >= 0) url = `/api/files/${u.pathname.slice(up + 9).replace(/^\/+/, '')}`;
    } catch { url = raw; }
  }
  if (!url.startsWith('/api/files/')) return url;
  const token = readSession(role)?.token || '';
  return token ? `${url}${url.includes('?') ? '&' : '?'}token=${encodeURIComponent(token)}` : url;
}

export const isPdf = (src) => /\.pdf($|\?)/i.test(String(src || ''));

export function makeSubmissionId() {
  return `CT-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 5).toUpperCase()}`;
}

export function subjectLabel(s) {
  const code = String(s?.code || '').trim();
  const name = String(s?.name || '').trim();
  return code && name ? `${code} - ${name}` : (code || name || 'Subject');
}
