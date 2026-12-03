import { useMemo, useState } from 'react';
import PageHeader from '../../components/layout/PageHeader.jsx';
import Button from '../../components/ui/Button.jsx';
import EmptyState from '../../components/ui/EmptyState.jsx';
import FormField from '../../components/ui/FormField.jsx';
import Icon from '../../components/ui/Icon.jsx';
import { ConfirmDialog } from '../../components/ui/Modal.jsx';
import { SkeletonRows } from '../../components/ui/Skeleton.jsx';
import { useToast } from '../../components/ui/Toast.jsx';
import Gate from '../../components/admin/Gate.jsx';
import { useFetch } from '../../hooks/useFetch.js';
import { adminApi } from '../../services/api.js';
import '../student/StudentPages.css';
import '../../components/admin/admin.css';

const norm = (v) => String(v || '').trim();

export default function AssignmentsPage() {
  const toast = useToast();
  const students = useFetch(({ signal }) => adminApi.students(signal), []);
  const staff = useFetch(({ signal }) => adminApi.staff(signal), []);
  const subjects = useFetch(({ signal }) => adminApi.subjects(signal), []);
  const matrix = useFetch(({ signal }) => adminApi.matrix(signal), []);

  const [query, setQuery] = useState('');
  const [dept, setDept] = useState('all');
  const [section, setSection] = useState('all');
  const [selected, setSelected] = useState(() => new Set());
  const [staffEmail, setStaffEmail] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const [working, setWorking] = useState('');
  const [confirm, setConfirm] = useState(null);

  const activeStaff = useMemo(() => (staff.data || []).filter((s) => s.is_active), [staff.data]);
  const activeSubjects = useMemo(() => (subjects.data || []).filter((s) => s.is_active), [subjects.data]);
  const list = useMemo(() => students.data || [], [students.data]);
  const depts = useMemo(() => [...new Set(list.map((s) => norm(s.stream)).filter(Boolean))].sort(), [list]);
  const sections = useMemo(() => [...new Set(list.map((s) => norm(s.section)).filter(Boolean))].sort(), [list]);

  const effStaff = staffEmail || activeStaff[0]?.email || '';
  const effSubject = subjectId || String(activeSubjects[0]?.id || '');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return list.filter((s) => (
      (!q || norm(s.reg_no).toLowerCase().includes(q) || norm(s.full_name).toLowerCase().includes(q))
      && (dept === 'all' || norm(s.stream) === dept)
      && (section === 'all' || norm(s.section) === section)
    ));
  }, [list, query, dept, section]);

  const groups = useMemo(() => {
    const map = new Map();
    filtered.forEach((s) => {
      const k = [norm(s.stream), norm(s.section)].filter(Boolean).join(' · ') || 'Unassigned group';
      map.set(k, [...(map.get(k) || []), s]);
    });
    return [...map.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [filtered]);

  const bySubject = useMemo(() => {
    const map = new Map();
    (matrix.data || []).forEach((a) => {
      const code = norm(a.subject_code) || 'Unspecified subject';
      const label = norm(a.subject_name) ? `${code} - ${a.subject_name}` : code;
      const e = map.get(label) || { students: new Map(), staff: new Set() };
      const reg = norm(a.reg_no);
      if (reg) e.students.set(reg, norm(a.student_name) || reg);
      const t = norm(a.staff_name) || norm(a.staff_email);
      if (t) e.staff.add(t);
      map.set(label, e);
    });
    return [...map.entries()];
  }, [matrix.data]);

  const toggle = (reg) => setSelected((p) => { const n = new Set(p); if (n.has(reg)) n.delete(reg); else n.add(reg); return n; });

  const run = async (key, fn, ok) => {
    setWorking(key);
    try {
      const res = await fn();
      toast.success(typeof ok === 'function' ? ok(res) : ok);
      matrix.reload();
    } catch (err) {
      toast.error(err.message || 'Action failed');
    } finally {
      setWorking('');
      setConfirm(null);
    }
  };

  const needTarget = () => {
    if (!effStaff || !effSubject) { toast.error('Choose a teacher and a subject first'); return false; }
    return true;
  };
  const needStudents = () => {
    if (!selected.size) { toast.error('Select at least one student'); return false; }
    return true;
  };
  const bulk = (mode, regNos) => adminApi.assignBulk({ regNos, staffEmail: effStaff || undefined, subjectId: Number(effSubject), mode });

  const actions = {
    assign: () => needTarget() && needStudents() && run('assign', () => bulk('assign', [...selected]), (r) => `Assigned ${r.count} students`),
    enrol: () => needTarget() && needStudents() && run('enrol', () => bulk('assign-subject', [...selected]), (r) => `Subject and teacher set for ${r.count} students`),
    unassign: () => needTarget() && needStudents() && setConfirm({ title: 'Remove these students from the teacher?', message: `${selected.size} student(s) will no longer appear in ${effStaff}'s dashboard for this subject. Their records stay.`, label: 'Remove', go: () => run('unassign', () => bulk('unassign', [...selected]), (r) => `Removed ${r.count} assignments`) }),
    unenrol: () => effSubject && needStudents() && setConfirm({ title: 'Remove this subject from the selected students?', message: `${selected.size} student(s) lose access to this subject.`, label: 'Remove subject', go: () => run('unenrol', () => adminApi.assignBulk({ regNos: [...selected], subjectId: Number(effSubject), mode: 'unassign-subject' }), (r) => `Subject removed from ${r.count} students`) }),
    allFiltered: () => needTarget() && (filtered.length
      ? setConfirm({ title: `Assign all ${filtered.length} students shown?`, message: `Every student matching the current filters is assigned to ${effStaff} for this subject.`, label: 'Assign all', primary: true, go: () => run('all', () => bulk('assign', filtered.map((s) => s.reg_no)), (r) => `Assigned ${r.count} students`) })
      : toast.error('No students match the current filters')),
    teacher: () => needTarget() && run('teacher', () => adminApi.assignStaffSubject(effStaff, Number(effSubject)), 'Teacher now teaches this subject'),
  };

  const loading = students.loading || staff.loading || subjects.loading;
  const loadErr = students.error || subjects.error;

  return (
    <>
      <PageHeader title="Assignments" subtitle="Connect students, teachers and subjects." actions={<Button variant="secondary" icon="refresh" onClick={() => { students.reload(); staff.reload(); subjects.reload(); matrix.reload(); }}>Refresh</Button>} />
      <Gate perm="assignments.manage subjects.manage">
        <section className="card panel" aria-labelledby="pick-h">
          <div className="panel-head">
            <h2 id="pick-h">1. Choose students</h2>
            <span className="muted" aria-live="polite">{selected.size} selected · {filtered.length} shown</span>
          </div>
          <div className="toolbar" style={{ marginBottom: 0 }}>
            <div className="search">
              <Icon name="search" size={18} />
              <input className="input" type="search" aria-label="Search students" placeholder="Search name or register number" value={query} onChange={(e) => setQuery(e.target.value)} />
            </div>
            <select className="select" aria-label="Department" value={dept} onChange={(e) => setDept(e.target.value)}>
              <option value="all">All depts</option>
              {depts.map((d) => <option key={d} value={d}>{d}</option>)}
            </select>
            <select className="select" aria-label="Section" value={section} onChange={(e) => setSection(e.target.value)}>
              <option value="all">All sections</option>
              {sections.map((d) => <option key={d} value={d}>{d}</option>)}
            </select>
            <Button variant="ghost" size="sm" className="mini" onClick={() => setSelected(new Set(filtered.map((s) => s.reg_no)))} disabled={!filtered.length}>Select shown</Button>
            <Button variant="ghost" size="sm" className="mini" onClick={() => setSelected(new Set())} disabled={!selected.size}>Clear</Button>
          </div>
          {loading && <SkeletonRows rows={4} cols={1} />}
          {loadErr && <p className="field-error" role="alert">{loadErr.message}</p>}
          {!loading && !list.length && !loadErr && <EmptyState compact icon="users" title="No students yet">Import students first, then assign them here.</EmptyState>}
          {!loading && list.length > 0 && !filtered.length && <EmptyState compact icon="search" title="No students match">Try a different search or filter.</EmptyState>}
          {filtered.length > 0 && (
            <div className="assign-list">
              {groups.map(([name, rows]) => (
                <div key={name}>
                  <div className="assign-group">{name} ({rows.length})</div>
                  {rows.map((s) => (
                    <label className="assign-item" key={s.reg_no}>
                      <input type="checkbox" checked={selected.has(s.reg_no)} onChange={() => toggle(s.reg_no)} />
                      <span><strong>{s.full_name}</strong><small>{s.reg_no}</small></span>
                    </label>
                  ))}
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="card panel" style={{ marginTop: 24 }} aria-labelledby="act-h">
          <h2 id="act-h">2. Choose a teacher and subject, then act</h2>
          <div className="form-row">
            <FormField as="select" label="Teacher" value={effStaff} onChange={(e) => setStaffEmail(e.target.value)} disabled={!activeStaff.length}>
              {!activeStaff.length && <option value="">No active staff</option>}
              {activeStaff.map((s) => <option key={s.email} value={s.email}>{s.full_name || s.email}</option>)}
            </FormField>
            <FormField as="select" label="Subject" value={effSubject} onChange={(e) => setSubjectId(e.target.value)} disabled={!activeSubjects.length}>
              {!activeSubjects.length && <option value="">No active subjects</option>}
              {activeSubjects.map((s) => <option key={s.id} value={s.id}>{s.code} - {s.name}</option>)}
            </FormField>
          </div>
          <div className="action-grid">
            <Button icon="check" loading={working === 'assign'} onClick={actions.assign}>Assign selected to teacher and subject</Button>
            <Button variant="secondary" icon="zap" loading={working === 'all'} onClick={actions.allFiltered}>Assign all {filtered.length || ''} shown</Button>
            <Button variant="secondary" loading={working === 'enrol'} onClick={actions.enrol}>Enrol selected in subject</Button>
            <Button variant="secondary" loading={working === 'teacher'} onClick={actions.teacher}>Give teacher this subject</Button>
            <Button variant="ghost" loading={working === 'unassign'} onClick={actions.unassign}>Remove selected from teacher</Button>
            <Button variant="ghost" loading={working === 'unenrol'} onClick={actions.unenrol}>Remove subject from selected</Button>
          </div>
        </section>

        <section className="card panel" style={{ marginTop: 24 }} aria-labelledby="cur-h">
          <div className="panel-head"><h2 id="cur-h">Current assignments</h2></div>
          {matrix.loading && <SkeletonRows rows={3} cols={1} />}
          {matrix.error && <p className="field-error" role="alert">{matrix.error.message}</p>}
          {!matrix.loading && !bySubject.length && !matrix.error && <EmptyState compact icon="book" title="Nothing assigned yet">Pick students above and assign them to a teacher and subject.</EmptyState>}
          <div className="rows">
            {bySubject.map(([label, e]) => (
              <div className="row-item" key={label} style={{ alignItems: 'flex-start' }}>
                <div className="grow" style={{ whiteSpace: 'normal' }}>
                  <strong style={{ whiteSpace: 'normal' }}>{label}</strong>
                  <small style={{ whiteSpace: 'normal' }}>Teacher: {[...e.staff].join(', ') || 'Not specified'}</small>
                  <small style={{ whiteSpace: 'normal', marginTop: 4 }}>{e.students.size} student{e.students.size === 1 ? '' : 's'}: {[...e.students.values()].slice(0, 12).join(', ')}{e.students.size > 12 ? `, and ${e.students.size - 12} more` : ''}</small>
                </div>
              </div>
            ))}
          </div>
        </section>
      </Gate>
      <ConfirmDialog
        open={Boolean(confirm)}
        title={confirm?.title}
        message={confirm?.message}
        confirmLabel={confirm?.label}
        danger={!confirm?.primary}
        loading={Boolean(working)}
        onConfirm={() => confirm?.go()}
        onCancel={() => setConfirm(null)}
      />
    </>
  );
}
