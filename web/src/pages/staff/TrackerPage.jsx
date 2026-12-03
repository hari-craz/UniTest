import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import PageHeader from '../../components/layout/PageHeader.jsx';
import Button from '../../components/ui/Button.jsx';
import EmptyState from '../../components/ui/EmptyState.jsx';
import StatTile from '../../components/ui/StatTile.jsx';
import { ConfirmDialog } from '../../components/ui/Modal.jsx';
import { SkeletonRows } from '../../components/ui/Skeleton.jsx';
import { useToast } from '../../components/ui/Toast.jsx';
import SubjectSwitcher from '../../components/staff/SubjectSwitcher.jsx';
import SubjectGate from '../../components/staff/SubjectGate.jsx';
import RosterFilters, { useRosterFilter } from '../../components/staff/RosterFilters.jsx';
import { NotSubmitted, SubmissionStatus, groupByStudent, scoreText } from '../../components/staff/bits.jsx';
import { useStaff } from '../../context/StaffContext.jsx';
import { staffApi } from '../../services/api.js';
import '../student/StudentPages.css';
import '../../components/staff/staff.css';

export default function TrackerPage() {
  const toast = useToast();
  const { roster, students, submissions, active, subjectId, hasSubject } = useStaff();
  const [filters, setFilters] = useState({ stream: 'all', section: 'all', query: '' });
  const [clearOpen, setClearOpen] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [exporting, setExporting] = useState('');

  const history = useMemo(() => groupByStudent(active), [active]);
  const rows = useRosterFilter(roster, filters);
  const submitted = roster.filter((s) => (history.get(s.reg_no) || []).length).length;
  const loading = students.loading || submissions.loading;

  const run = async (key, fn, okMsg) => {
    setExporting(key);
    try { await fn(); if (okMsg) toast.success(okMsg); } catch (err) { toast.error(err.message || 'Download failed'); } finally { setExporting(''); }
  };

  const clearTracker = async () => {
    setClearing(true);
    try {
      await staffApi.archiveAll();
      toast.success('Tracker cleared. Past tests stay available in Records.');
      setClearOpen(false);
      submissions.reload();
    } catch (err) {
      toast.error(err.message || 'Failed to clear tracker');
    } finally {
      setClearing(false);
    }
  };

  return (
    <>
      <PageHeader
        title="Tracker"
        subtitle="Who has submitted, and who still hasn't."
        actions={(
          <>
            <SubjectSwitcher />
            <Button variant="secondary" icon="download" loading={exporting === 'graded'} onClick={() => run('graded', staffApi.downloadGradedReport, 'Graded report downloaded')}>Graded report</Button>
            <Button variant="secondary" icon="download" loading={exporting === 'marks'} onClick={() => run('marks', () => staffApi.downloadMarksReport(subjectId), 'Marks list downloaded')} disabled={!hasSubject}>Marks list</Button>
            <Button variant="ghost" icon="trash" onClick={() => setClearOpen(true)}>Clear tracker</Button>
          </>
        )}
      />
      <SubjectGate>
        <div className="kpis">
          <StatTile label="Students" value={roster.length} icon="users" loading={loading} />
          <StatTile label="Submitted" value={submitted} icon="check" loading={loading} />
          <StatTile label="Not yet" value={roster.length - submitted} icon="alert" loading={loading} />
        </div>
        <RosterFilters roster={roster} value={filters} onChange={setFilters} search />

        {loading && <SkeletonRows rows={6} cols={5} />}
        {(students.error || submissions.error) && <p className="field-error" role="alert">{(students.error || submissions.error).message}</p>}
        {!loading && !roster.length && !students.error && (
          <div className="card"><EmptyState icon="users" title="No students assigned">Students appear here once an administrator assigns them to this subject.</EmptyState></div>
        )}
        {!loading && roster.length > 0 && !rows.length && (
          <div className="card"><EmptyState icon="filter" title="No students match">Try a different search or filter.</EmptyState></div>
        )}
        {!loading && rows.length > 0 && (
          <div className="table-wrap">
            <table className="table cards">
              <thead>
                <tr><th>#</th><th>Student</th><th>Section</th><th>Status</th><th>Marks</th><th>Grade</th></tr>
              </thead>
              <tbody>
                {rows.map((st, i) => {
                  const tests = history.get(st.reg_no) || [];
                  const latest = tests[0];
                  return (
                    <tr key={st.reg_no}>
                      <td data-label="#">{i + 1}</td>
                      <td className="wide"><div className="name-cell"><strong>{st.full_name || 'Unknown'}</strong><small>{st.reg_no}</small></div></td>
                      <td data-label="Section">{st.section || '–'}</td>
                      <td data-label="Status">{latest ? <SubmissionStatus status={latest.status} /> : <NotSubmitted />}</td>
                      <td className="score" data-label="Marks">{latest ? scoreText(latest) : '–'}</td>
                      <td data-label="Grade">
                        {tests.length ? (
                          <div className="test-chips">
                            {tests.map((t, n) => (
                              <Link key={t.id} className="test-chip" to={`/staff/grade/${encodeURIComponent(t.id)}`} title={t.testTitle} aria-label={`Grade ${st.full_name}, ${t.testTitle || `test ${n + 1}`}`}>Q{n + 1}</Link>
                            ))}
                          </div>
                        ) : <span className="muted">–</span>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </SubjectGate>
      <ConfirmDialog
        open={clearOpen}
        title="Clear the tracker?"
        message="Every current submission, across all your subjects, moves out of the tracker and into Records history. Nothing is deleted."
        confirmLabel="Clear tracker"
        loading={clearing}
        onConfirm={clearTracker}
        onCancel={() => setClearOpen(false)}
      />
    </>
  );
}
