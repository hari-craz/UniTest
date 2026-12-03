import { useMemo, useState } from 'react';
import PageHeader from '../../components/layout/PageHeader.jsx';
import Button from '../../components/ui/Button.jsx';
import EmptyState from '../../components/ui/EmptyState.jsx';
import StatTile from '../../components/ui/StatTile.jsx';
import StatusPill from '../../components/ui/StatusPill.jsx';
import { ConfirmDialog } from '../../components/ui/Modal.jsx';
import { SkeletonRows } from '../../components/ui/Skeleton.jsx';
import { useToast } from '../../components/ui/Toast.jsx';
import SubjectSwitcher from '../../components/staff/SubjectSwitcher.jsx';
import SubjectGate from '../../components/staff/SubjectGate.jsx';
import RosterFilters, { useRosterFilter } from '../../components/staff/RosterFilters.jsx';
import { useStaff } from '../../context/StaffContext.jsx';
import { useFetch } from '../../hooks/useFetch.js';
import { pptUrl, staffApi } from '../../services/api.js';
import { formatBytes, formatDateTime } from '../../utils/format.js';
import '../student/StudentPages.css';
import '../../components/staff/staff.css';

export default function PptPage() {
  const toast = useToast();
  const { roster, students, subjectId, hasSubject } = useStaff();
  const ppts = useFetch(({ signal }) => staffApi.studentPpts(subjectId, signal), [subjectId, hasSubject], { enabled: hasSubject });
  const [filters, setFilters] = useState({ stream: 'all', section: 'all', query: '' });
  const [toDelete, setToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const byReg = useMemo(() => {
    const map = new Map();
    (ppts.data || []).forEach((p) => {
      const reg = String(p.owner_reg_no || '').trim();
      if (!reg) return;
      const list = map.get(reg) || [];
      list.push(p);
      map.set(reg, list);
    });
    map.forEach((list) => list.sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0)));
    return map;
  }, [ppts.data]);

  const rows = useRosterFilter(roster, filters);
  const uploaded = roster.filter((s) => (byReg.get(String(s.reg_no || '').trim()) || []).length).length;
  const loading = students.loading || ppts.loading;

  const confirmDelete = async () => {
    setDeleting(true);
    try {
      await staffApi.deletePpt(toDelete.stored_name);
      toast.success('Student presentation deleted');
      setToDelete(null);
      ppts.reload();
    } catch (err) {
      toast.error(err.message || 'Failed to delete presentation');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <>
      <PageHeader title="Presentations" subtitle="Which students have uploaded their presentation for this subject." actions={<SubjectSwitcher />} />
      <SubjectGate>
        <div className="kpis">
          <StatTile label="Students" value={roster.length} icon="users" loading={loading} />
          <StatTile label="Uploaded" value={uploaded} icon="check" loading={loading} />
          <StatTile label="Missing" value={roster.length - uploaded} icon="alert" loading={loading} />
        </div>
        <RosterFilters roster={roster} value={filters} onChange={setFilters} search />
        {loading && <SkeletonRows rows={6} cols={5} />}
        {(students.error || ppts.error) && <p className="field-error" role="alert">{(students.error || ppts.error).message}</p>}
        {!loading && !rows.length && !students.error && (
          <div className="card"><EmptyState icon="layers" title={roster.length ? 'No students match' : 'No students assigned'}>{roster.length ? 'Try a different search or filter.' : 'Assigned students and their presentations show up here.'}</EmptyState></div>
        )}
        {!loading && rows.length > 0 && (
          <div className="table-wrap">
            <table className="table cards">
              <thead><tr><th>#</th><th>Student</th><th>Section</th><th>Status</th><th>Latest upload</th><th>Actions</th></tr></thead>
              <tbody>
                {rows.map((st, i) => {
                  const list = byReg.get(String(st.reg_no || '').trim()) || [];
                  const latest = list[0];
                  const href = latest ? pptUrl(latest.file_url) : '';
                  return (
                    <tr key={st.reg_no}>
                      <td data-label="#">{i + 1}</td>
                      <td className="wide"><div className="name-cell"><strong>{st.full_name || 'Unknown'}</strong><small>{st.reg_no}</small></div></td>
                      <td data-label="Section">{st.section || '–'}</td>
                      <td data-label="Status">{list.length ? <StatusPill tone="success">{list.length} upload{list.length > 1 ? 's' : ''}</StatusPill> : <StatusPill tone="danger">No upload</StatusPill>}</td>
                      <td className="wide">{latest ? <div className="name-cell"><span>{latest.original_name || 'Presentation'}</span><small>{formatDateTime(latest.created_at)} · {formatBytes(latest.size_bytes)}</small></div> : '–'}</td>
                      <td className="wide">
                        {latest ? (
                          <div className="row-actions">
                            {href && <Button size="sm" variant="secondary" className="mini" icon="external" href={href} target="_blank" rel="noopener noreferrer">Open</Button>}
                            <Button size="sm" variant="ghost" className="mini" icon="trash" aria-label={`Delete presentation from ${st.full_name}`} onClick={() => setToDelete(latest)} />
                          </div>
                        ) : '–'}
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
        open={Boolean(toDelete)}
        title="Delete this presentation?"
        message={toDelete ? `"${toDelete.original_name || 'Presentation'}" from ${toDelete.student_name || toDelete.owner_reg_no} will be permanently removed.` : ''}
        confirmLabel="Delete"
        danger
        loading={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setToDelete(null)}
      />
    </>
  );
}
