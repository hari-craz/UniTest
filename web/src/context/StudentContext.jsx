import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from './AuthContext.jsx';
import { useFetch } from '../hooks/useFetch.js';
import { useShell } from '../components/layout/AppShell.jsx';
import { studentApi } from '../services/api.js';

const StudentContext = createContext(null);
export const useStudent = () => useContext(StudentContext);

/**
 * Data shared by the student pages: own submissions, assigned subjects (with their
 * staff), unread announcements, and the submission currently being edited.
 */
export function StudentProvider({ children }) {
  const { sessions, updateSession } = useAuth();
  const session = sessions.student;
  const { setBell } = useShell();
  const navigate = useNavigate();
  const [editing, setEditing] = useState(null);

  const submissions = useFetch(
    async ({ signal }) => {
      const rows = await studentApi.submissions({ rollNumber: session.regNo, includeArchived: false, signal });
      return rows.filter((s) => s.rollNumber === session.regNo);
    },
    [session.regNo],
  );

  const subjects = useFetch(
    async ({ signal }) => {
      const list = await studentApi.subjects(signal);
      const withStaff = await Promise.all(list.map(async (subject) => {
        const id = Number(subject.id || 0);
        if (!id) return null;
        try {
          const staff = await studentApi.staff(id, signal);
          if (!staff.length) return null; // subjects with no mapped staff cannot receive submissions
          return { ...subject, staff, staff_names: staff.map((m) => String(m.full_name || m.email || '').trim()).filter(Boolean).join(', ') };
        } catch (err) {
          if (err?.name === 'AbortError') throw err;
          return null;
        }
      }));
      return withStaff.filter(Boolean);
    },
    [],
  );

  const announcements = useFetch(({ signal }) => studentApi.announcements(signal), []);
  const emergency = useFetch(({ signal }) => studentApi.emergency(signal), []);

  // Keep the stored name in sync with the database, like the old prefillStudentFields().
  useEffect(() => {
    let live = true;
    studentApi.profile().then((payload) => {
      const st = payload?.student || {};
      const name = String(st.full_name || '').trim();
      if (live && name && name !== session.name) updateSession('student', { name });
    }).catch(() => {});
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const unread = (announcements.data || []).filter((a) => !a.is_read).length + (emergency.data || []).length;
  const bellClick = useCallback(() => navigate('/student/messages'), [navigate]);
  useEffect(() => {
    setBell({ count: unread, label: unread ? `Notifications, ${unread} unread` : 'Notifications', onClick: bellClick });
    return () => setBell(null);
  }, [unread, setBell, bellClick]);

  const subjectLabelById = useMemo(() => {
    const map = new Map();
    (subjects.data || []).forEach((s) => map.set(String(s.id), { code: s.code, name: s.name }));
    return map;
  }, [subjects.data]);

  const value = useMemo(() => ({
    session, submissions, subjects, announcements, emergency, editing, setEditing, subjectLabelById,
  }), [session, submissions, subjects, announcements, emergency, editing, subjectLabelById]);

  return <StudentContext.Provider value={value}>{children}</StudentContext.Provider>;
}
