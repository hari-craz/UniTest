import { useMemo, useState } from 'react';
import Button from '../ui/Button.jsx';
import EmptyState from '../ui/EmptyState.jsx';
import Icon from '../ui/Icon.jsx';
import { ConfirmDialog } from '../ui/Modal.jsx';
import { SkeletonRows } from '../ui/Skeleton.jsx';
import { useToast } from '../ui/Toast.jsx';
import TypeToConfirm from './TypeToConfirm.jsx';
import { useFetch } from '../../hooks/useFetch.js';
import { adminApi } from '../../services/api.js';
import './admin.css';

const key = (s) => String(s.reg_no || '').trim().toUpperCase();

export default function StudentsPanel({ students }) {
  const toast = useToast();
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState(() => new Set());
  const [confirm, setConfirm] = useState(null); // { kind: 'one'|'selected'|'all', student? }
  const [busy, setBusy] = useState(false);

  const all = useMemo(() => students.data || [], [students.data]);
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? all.filter((s) => key(s).toLowerCase().includes(q) || String(s.full_name || '').toLowerCase().includes(q)) : all;
  }, [all, query]);

  const toggle = (s) => setSelected((prev) => {
    const next = new Set(prev);
    if (next.has(key(s))) next.delete(key(s)); else next.add(key(s));
    return next;
  });

  const run = async () => {
    setBusy(true);
    try {
      if (confirm.kind === 'one') {
        await adminApi.deleteStudent(confirm.student.reg_no);
        toast.success(`${confirm.student.full_name} deleted`);
        setSelected((p) => { const n = new Set(p); n.delete(key(confirm.student)); return n; });
      } else if (confirm.kind === 'selected') {
        const res = await adminApi.deleteStudents([...selected]);
        toast.success(`Deleted ${res.deletedCount || 0} students`);
        setSelected(new Set());
      } else {
        const res = await adminApi.deleteAllStudents('DELETE_ALL_STUDENTS');
        toast.success(`Deleted all students (${res.deletedCount || 0})`);
        setSelected(new Set());
      }
      setConfirm(null);
      students.reload();
    } catch (err) {
      toast.error(err.message || 'Delete failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <section className="card panel" aria-labelledby="stu-h">
        <div className="panel-head">
          <h2 id="stu-h">Registered students {all.length ? `(${all.length})` : ''}</h2>
          <div className="row-actions">
            <Button variant="ghost" size="sm" icon="refresh" loading={students.refreshing} onClick={students.reload}>Refresh</Button>
            <Button variant="secondary" size="sm" className="mini" disabled={!selected.size} onClick={() => setConfirm({ kind: 'selected' })} icon="trash">
              {selected.size ? `Delete selected (${selected.size})` : 'Delete selected'}
            </Button>
            <Button variant="ghost" size="sm" className="mini" disabled={!all.length} onClick={() => setConfirm({ kind: 'all' })}>Delete all</Button>
          </div>
        </div>
        <div className="toolbar" style={{ marginBottom: 0 }}>
          <div className="search">
            <Icon name="search" size={18} />
            <input className="input" type="search" aria-label="Search students" placeholder="Search name or register number" value={query} onChange={(e) => setQuery(e.target.value)} />
          </div>
          <Button variant="ghost" size="sm" className="mini" onClick={() => setSelected(new Set(shown.map(key)))} disabled={!shown.length}>Select shown</Button>
          <Button variant="ghost" size="sm" className="mini" onClick={() => setSelected(new Set())} disabled={!selected.size}>Clear</Button>
        </div>
        {students.loading && <SkeletonRows rows={4} cols={1} />}
        {students.error && <p className="field-error" role="alert">{students.error.message}</p>}
        {!students.loading && !all.length && !students.error && <EmptyState compact icon="users" title="No students yet">Import a spreadsheet or add a student manually from the Import tab.</EmptyState>}
        {!students.loading && all.length > 0 && !shown.length && <EmptyState compact icon="search" title="No matches">Try a different name or register number.</EmptyState>}
        <div className="rows">
          {shown.slice(0, 300).map((s) => (
            <div className="row-item" key={s.reg_no}>
              <label className="check-row" style={{ flex: 1, minWidth: 0 }}>
                <input type="checkbox" checked={selected.has(key(s))} onChange={() => toggle(s)} aria-label={`Select ${s.reg_no}`} />
                <span className="grow"><strong>{s.full_name}</strong><small>{s.reg_no} · {s.stream || 'No department'} · {s.section || 'No section'}</small></span>
              </label>
              <Button size="sm" variant="ghost" className="mini" icon="trash" aria-label={`Delete ${s.full_name}`} onClick={() => setConfirm({ kind: 'one', student: s })} />
            </div>
          ))}
        </div>
        {shown.length > 300 && <p className="muted">Showing the first 300 of {shown.length}. Use search to narrow the list.</p>}
      </section>

      <ConfirmDialog
        open={confirm?.kind === 'one' || confirm?.kind === 'selected'}
        title={confirm?.kind === 'one' ? 'Delete this student?' : `Delete ${selected.size} students?`}
        message={confirm?.kind === 'one'
          ? `${confirm.student.full_name} (${confirm.student.reg_no}) will be removed along with their assignments, login and records. This cannot be undone.`
          : 'The selected students will be removed along with their assignments, logins and records. This cannot be undone.'}
        confirmLabel="Delete"
        danger
        loading={busy}
        onConfirm={run}
        onCancel={() => setConfirm(null)}
      />
      <TypeToConfirm
        open={confirm?.kind === 'all'}
        title="Delete every student?"
        message={`All ${all.length} students, their logins, assignments and records are permanently removed.`}
        phrase="DELETE_ALL_STUDENTS"
        loading={busy}
        onConfirm={run}
        onCancel={() => setConfirm(null)}
      />
    </>
  );
}

export function useStudents() {
  return useFetch(({ signal }) => adminApi.students(signal), []);
}
