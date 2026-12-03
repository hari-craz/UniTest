import StatusPill from '../ui/StatusPill.jsx';

const STATUS = {
  graded: { tone: 'success', label: 'Graded' },
  review: { tone: 'neutral', label: 'Under review' },
  pending: { tone: 'warning', label: 'Pending' },
};

export function SubmissionStatus({ status }) {
  const s = STATUS[status] || STATUS.pending;
  return <StatusPill tone={s.tone}>{s.label}</StatusPill>;
}

export function NotSubmitted() {
  return <StatusPill tone="danger">Not submitted</StatusPill>;
}

export const byNewest = (a, b) => new Date(b.submittedAt) - new Date(a.submittedAt);

export function percent(s) {
  if (s.marks === null || s.marks === undefined || s.marks === '') return null;
  return Math.round((Number(s.marks) / (Number(s.totalMarks) || 100)) * 100);
}

export function scoreText(s) {
  if (s.status !== 'graded' || s.marks === null || s.marks === undefined || s.marks === '') return '–';
  return `${s.marks}/${s.totalMarks || 100}`;
}

/** Group submissions by student register number, newest first. */
export function groupByStudent(list) {
  const map = new Map();
  list.forEach((s) => {
    const arr = map.get(s.rollNumber) || [];
    arr.push(s);
    map.set(s.rollNumber, arr);
  });
  map.forEach((arr) => arr.sort(byNewest));
  return map;
}
