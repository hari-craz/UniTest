import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from './AuthContext.jsx';
import { useFetch } from '../hooks/useFetch.js';
import { useAutoRefresh } from '../hooks/useAutoRefresh.js';
import { useShell } from '../components/layout/AppShell.jsx';
import { staffApi } from '../services/api.js';

const StaffContext = createContext(null);
export const useStaff = () => useContext(StaffContext);

const SUBJECT_KEY = 'unitest_staff_subject';
const readSubject = () => { try { return Number(sessionStorage.getItem(SUBJECT_KEY)) || null; } catch { return null; } };

/**
 * Data shared by every /staff page: the assigned subjects, the selected subject,
 * its students and its submissions (re-fetched gently in the background).
 */
export function StaffProvider({ children }) {
  const { sessions } = useAuth();
  const session = sessions.staff;
  const { setBell } = useShell();
  const navigate = useNavigate();
  const [subjectId, setSubjectState] = useState(readSubject);
  const userPicked = useRef(false);

  const subjects = useFetch(({ signal }) => staffApi.subjects(signal), []);
  const subjectList = useMemo(() => subjects.data || [], [subjects.data]);

  // Pick a valid subject once the list is known.
  useEffect(() => {
    if (!subjects.data) return;
    if (!subjectList.length) { setSubjectState(null); return; }
    if (!subjectList.some((s) => Number(s.id) === Number(subjectId))) setSubjectState(Number(subjectList[0].id));
  }, [subjects.data, subjectList, subjectId]);

  const setSubjectId = useCallback((id) => {
    userPicked.current = true;
    const n = Number(id) || null;
    setSubjectState(n);
    try { if (n) sessionStorage.setItem(SUBJECT_KEY, String(n)); } catch { /* ignore */ }
  }, []);

  const hasSubject = Boolean(subjectId) && subjectList.some((s) => Number(s.id) === Number(subjectId));

  const students = useFetch(async ({ signal }) => {
    let rows = await staffApi.students(subjectId, signal);
    // First load only: if this subject has no students, jump to one that has.
    if (!rows.length && !userPicked.current && subjectList.length > 1) {
      for (const subject of subjectList) {
        const sid = Number(subject.id);
        if (sid === Number(subjectId)) continue;
        const probe = await staffApi.students(sid, signal);
        if (probe.length) { setSubjectState(sid); return probe; }
      }
    }
    return rows;
  }, [subjectId, hasSubject], { enabled: hasSubject });

  const submissions = useFetch(({ signal }) => staffApi.submissions(subjectId, signal), [subjectId, hasSubject], { enabled: hasSubject });

  // Pick up new student uploads without hammering the server.
  useAutoRefresh(() => { if (hasSubject) submissions.reload(); }, 15000, hasSubject);
  useAutoRefresh(() => subjects.reload(), 60000);

  // AL/SSA marks entered by hand are stored as pseudo-submissions (id `manual-…`); they have no files and live in Marks entry.
  const all = useMemo(() => (submissions.data || []).filter((s) => !String(s.id).startsWith('manual-')), [submissions.data]);
  const active = useMemo(() => all.filter((s) => !s.archived), [all]);
  const roster = useMemo(
    () => [...(students.data || [])].sort((a, b) => String(a.reg_no || '').localeCompare(String(b.reg_no || ''))),
    [students.data],
  );
  const subject = subjectList.find((s) => Number(s.id) === Number(subjectId)) || null;

  const pending = active.filter((s) => s.status !== 'graded').length;
  useEffect(() => {
    setBell({
      count: pending,
      label: pending ? `${pending} submissions waiting to be graded` : 'No submissions waiting',
      onClick: () => navigate('/staff/tracker'),
    });
    return () => setBell(null);
  }, [pending, setBell, navigate]);

  const reloadAll = useCallback(() => { subjects.reload(); students.reload(); submissions.reload(); }, [subjects, students, submissions]);

  const value = useMemo(() => ({
    session, subjects, subjectList, subject, subjectId, setSubjectId, hasSubject,
    students, roster, submissions, all, active, reloadAll,
  }), [session, subjects, subjectList, subject, subjectId, setSubjectId, hasSubject, students, roster, submissions, all, active, reloadAll]);

  return <StaffContext.Provider value={value}>{children}</StaffContext.Provider>;
}
