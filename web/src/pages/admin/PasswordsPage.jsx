import { useEffect, useState } from 'react';
import PageHeader from '../../components/layout/PageHeader.jsx';
import Button from '../../components/ui/Button.jsx';
import EmptyState from '../../components/ui/EmptyState.jsx';
import FormField from '../../components/ui/FormField.jsx';
import Icon from '../../components/ui/Icon.jsx';
import PasswordField, { passwordStrength } from '../../components/ui/PasswordField.jsx';
import StatusPill from '../../components/ui/StatusPill.jsx';
import { SkeletonRows } from '../../components/ui/Skeleton.jsx';
import { useToast } from '../../components/ui/Toast.jsx';
import Gate from '../../components/admin/Gate.jsx';
import { useShell } from '../../components/layout/AppShell.jsx';
import { useFetch } from '../../hooks/useFetch.js';
import { adminApi } from '../../services/api.js';
import { formatDateTime } from '../../utils/format.js';
import '../student/StudentPages.css';
import '../../components/admin/admin.css';

function tempPassword() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789@#';
  const bytes = new Uint32Array(12);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => chars[b % chars.length]).join('');
}

function OwnPassword() {
  const toast = useToast();
  const [f, setF] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => { setF((x) => ({ ...x, [k]: e.target.value })); setErrors((x) => ({ ...x, [k]: '' })); };

  const submit = async (e) => {
    e.preventDefault();
    const errs = {};
    if (!f.currentPassword) errs.currentPassword = 'Enter your current password';
    if (f.newPassword.length < 6) errs.newPassword = 'Use at least 6 characters';
    if (f.newPassword !== f.confirmPassword) errs.confirmPassword = 'Passwords do not match';
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setBusy(true);
    try {
      await adminApi.changeOwnPassword(f);
      toast.success('Your password has been changed');
      setF({ currentPassword: '', newPassword: '', confirmPassword: '' });
    } catch (err) {
      toast.error(err.message || 'Failed to change password');
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="card panel" onSubmit={submit} noValidate>
      <h2>Your password</h2>
      <div className="form-row">
        <PasswordField label="Current password" autoComplete="current-password" value={f.currentPassword} onChange={set('currentPassword')} error={errors.currentPassword} />
        <PasswordField label="New password" autoComplete="new-password" value={f.newPassword} onChange={set('newPassword')} error={errors.newPassword} strength={passwordStrength(f.newPassword)} />
        <PasswordField label="Confirm new password" autoComplete="new-password" value={f.confirmPassword} onChange={set('confirmPassword')} error={errors.confirmPassword} />
      </div>
      <div><Button type="submit" loading={busy}>Update password</Button></div>
    </form>
  );
}

function StudentPasswords() {
  const toast = useToast();
  const [q, setQ] = useState('');
  const [dq, setDq] = useState('');
  const [regNo, setRegNo] = useState('');
  const [password, setPassword] = useState('');
  const [shown, setShown] = useState('');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState({});

  useEffect(() => { const t = setTimeout(() => setDq(q.trim()), 250); return () => clearTimeout(t); }, [q]);
  const data = useFetch(({ signal }) => adminApi.studentPasswords(dq, signal), [dq]);
  const sum = data.data?.summary || {};
  const students = data.data?.students || [];

  const save = async (value, temp = false) => {
    const reg = regNo.trim().toUpperCase();
    const errs = {};
    if (!reg) errs.regNo = 'Register number is required';
    if (!temp && value.length < 6) errs.password = 'Use at least 6 characters';
    setError(errs);
    if (Object.keys(errs).length) return;
    setBusy(temp ? 'temp' : 'save');
    try {
      await adminApi.resetStudentPassword(reg, value);
      toast.success(temp ? `Temporary password set for ${reg}` : `Password updated for ${reg}`);
      setShown(temp ? value : '');
      setPassword('');
      data.reload();
    } catch (err) {
      toast.error(err.message || 'Failed to update password');
    } finally {
      setBusy('');
    }
  };

  const copy = async () => {
    try { await navigator.clipboard.writeText(shown); toast.success('Copied'); } catch { toast.error('Copy failed. Select the text instead.'); }
  };

  return (
    <>
      <div className="card panel" role="group" aria-labelledby="set-h">
        <h2 id="set-h">Set a student password</h2>
        <div className="form-row">
          <FormField label="Register number" value={regNo} onChange={(e) => { setRegNo(e.target.value); setError((x) => ({ ...x, regNo: '' })); }} error={error.regNo} autoComplete="off" />
          <PasswordField label="New password" autoComplete="new-password" value={password} onChange={(e) => { setPassword(e.target.value); setError((x) => ({ ...x, password: '' })); }} error={error.password} />
        </div>
        <div className="row-actions" style={{ marginLeft: 0 }}>
          <Button loading={busy === 'save'} onClick={() => save(password)}>Set password</Button>
          <Button variant="secondary" loading={busy === 'temp'} onClick={() => save(tempPassword(), true)}>Generate temporary password</Button>
        </div>
        {shown && (
          <div className="temp-pw" role="status">
            <span>{regNo.trim().toUpperCase()} · {shown}</span>
            <Button size="sm" variant="secondary" className="mini" onClick={copy}>Copy</Button>
          </div>
        )}
        <p className="muted">Existing passwords are stored as secure hashes and cannot be shown. A temporary reset is the way to hand someone a new one.</p>
      </div>

      <section className="card panel" aria-labelledby="sum-h">
        <h2 id="sum-h">Password status</h2>
        <div className="tiles">
          {[['Total students', sum.total], ['Changed their password', sum.changed], ['Still on default', sum.default], ['Changes by students', sum.studentChanges], ['Resets by admins', sum.adminResets]].map(([label, v]) => (
            <div className="tile" key={label}><span>{label}</span><b>{(v || 0).toLocaleString()}</b></div>
          ))}
        </div>
      </section>

      <section className="card panel" aria-labelledby="rec-h">
        <div className="panel-head">
          <h2 id="rec-h">Student password records</h2>
          <div className="search toolbar" style={{ margin: 0, minWidth: 260 }}>
            <div className="search" style={{ flex: 1 }}>
              <Icon name="search" size={18} />
              <input className="input" type="search" aria-label="Search student records" placeholder="Search name or register number" value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
          </div>
        </div>
        {data.loading && <SkeletonRows rows={4} cols={1} />}
        {data.error && <p className="field-error" role="alert">{data.error.message}</p>}
        {!data.loading && !students.length && !data.error && <EmptyState compact icon="key" title="No matching students">Try a different name or register number.</EmptyState>}
        <div className="rows">
          {students.slice(0, 200).map((s) => (
            <div className="row-item" key={s.reg_no}>
              <div className="grow">
                <strong>{s.full_name} · {s.reg_no}</strong>
                <small>{[s.stream, s.section].filter(Boolean).join(' · ') || 'No department'} · Last change {formatDateTime(s.last_changed_at || s.auth_updated_at)} by {s.last_changed_by || 'system'} ({String(s.last_source || 'system').toLowerCase()})</small>
              </div>
              <StatusPill tone={s.password_changed ? 'success' : 'warning'}>{s.password_changed ? 'Changed' : 'Default'}</StatusPill>
              <Button size="sm" variant="secondary" className="mini" onClick={() => { setRegNo(s.reg_no); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>Edit</Button>
            </div>
          ))}
        </div>
        {students.length > 200 && <p className="muted">Showing the first 200. Search to narrow the list.</p>}
      </section>
    </>
  );
}

export default function PasswordsPage() {
  const { can } = useShell();
  return (
    <>
      <PageHeader title="Passwords" subtitle="Your own password and student sign-in credentials." />
      <div style={{ display: 'grid', gap: 24 }}>
        <OwnPassword />
        {can('students.passwords') ? <StudentPasswords /> : (
          <Gate perm="students.passwords"><span /></Gate>
        )}
      </div>
    </>
  );
}
