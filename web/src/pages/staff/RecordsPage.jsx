import { useMemo, useState } from 'react';
import PageHeader from '../../components/layout/PageHeader.jsx';
import Button from '../../components/ui/Button.jsx';
import EmptyState from '../../components/ui/EmptyState.jsx';
import { ConfirmDialog } from '../../components/ui/Modal.jsx';
import { SkeletonCard } from '../../components/ui/Skeleton.jsx';
import { useToast } from '../../components/ui/Toast.jsx';
import SubjectSwitcher from '../../components/staff/SubjectSwitcher.jsx';
import SubjectGate from '../../components/staff/SubjectGate.jsx';
import PasswordModal from '../../components/staff/PasswordModal.jsx';
import RosterFilters, { useRosterFilter } from '../../components/staff/RosterFilters.jsx';
import { SubmissionStatus, groupByStudent, scoreText } from '../../components/staff/bits.jsx';
import { useStaff } from '../../context/StaffContext.jsx';
import { staffApi } from '../../services/api.js';
import { formatDate, initials } from '../../utils/format.js';
import '../student/StudentPages.css';
import '../../components/staff/staff.css';

export default function RecordsPage() {
  const toast = useToast();
  const { roster, students, submissions, all } = useStaff();
  const [filters, setFilters] = useState({ stream: 'all', section: 'all', query: '' });
  const [toDelete, setToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [pwFor, setPwFor] = useState(null);

  const history = useMemo(() => groupByStudent(all), [all]);
  const rows = useRosterFilter(roster, filters);
  const loading = students.loading || submissions.loading;

  const confirmDelete = async () => {
    setDeleting(true);
    try {
      await staffApi.deleteSubmission(toDelete.id);
      toast.success('Test submission deleted');
      setToDelete(null);
      submissions.reload();
    } catch (err) {
      toast.error(err.message || 'Failed to delete submission');
    } finally {
      setDeleting(false);
    }
  };

  const changePw = async (pw) => {
    await staffApi.changeStudentPassword(pwFor.reg_no, pw);
    toast.success(`Password updated for ${pwFor.reg_no}`);
    setPwFor(null);
  };

  return (
    <>
      <PageHeader title="Records" subtitle="Every test each student has submitted, including cleared ones." actions={<SubjectSwitcher />} />
      <SubjectGate>
        <RosterFilters roster={roster} value={filters} onChange={setFilters} search />
        {loading && <div className="item-list"><SkeletonCard /><SkeletonCard /></div>}
        {(students.error || submissions.error) && <p className="field-error" role="alert">{(students.error || submissions.error).message}</p>}
        {!loading && !rows.length && !students.error && (
          <div className="card"><EmptyState icon="table" title={roster.length ? 'No students match' : 'No students assigned'}>{roster.length ? 'Try a different search or filter.' : 'Students appear here once an administrator assigns them to this subject.'}</EmptyState></div>
        )}
        <div className="item-list">
          {!loading && rows.map((st) => {
            const tests = history.get(st.reg_no) || [];
            return (
              <article className="card rec-card" key={st.reg_no}>
                <header className="rec-head">
                  <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
                    <span className="avatar" aria-hidden="true">{initials(st.full_name)}</span>
                    <div><h3>{st.full_name || 'Unknown'}</h3><small>{st.reg_no}{st.section ? ` · Section ${st.section}` : ''}{st.stream ? ` · ${st.stream}` : ''}</small></div>
                  </div>
                  <Button size="sm" variant="secondary" icon="key" className="mini" onClick={() => setPwFor(st)}>Change password</Button>
                </header>
                {tests.length === 0 ? (
                  <p className="muted">No tests submitted yet.</p>
                ) : (
                  <div className="rec-tests">
                    {tests.map((t) => (
                      <div className={`rec-test${t.archived ? ' archived' : ''}`} key={t.id}>
                        <div>
                          <strong>{t.testTitle}</strong>
                          <div className="meta">{formatDate(t.submittedAt)} · {scoreText(t)}{t.archived ? ' · cleared from tracker' : ''}</div>
                        </div>
                        <div className="row-actions">
                          <SubmissionStatus status={t.status} />
                          <Button size="sm" variant="secondary" className="mini" to={`/staff/grade/${encodeURIComponent(t.id)}`}>Open</Button>
                          <Button size="sm" variant="ghost" className="mini" icon="trash" aria-label={`Delete ${t.testTitle}`} onClick={() => setToDelete(t)} />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      </SubjectGate>
      <ConfirmDialog
        open={Boolean(toDelete)}
        title="Delete this test submission?"
        message={toDelete ? `${toDelete.studentName}'s "${toDelete.testTitle}" will be permanently removed.` : ''}
        confirmLabel="Delete"
        danger
        loading={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setToDelete(null)}
      />
      <PasswordModal
        open={Boolean(pwFor)}
        title="Change student password"
        intro={pwFor ? `Set a new password for ${pwFor.full_name || pwFor.reg_no} (${pwFor.reg_no}). The student will use it on their next sign-in.` : ''}
        initial={pwFor?.reg_no || ''}
        onSubmit={changePw}
        onClose={() => setPwFor(null)}
      />
    </>
  );
}
