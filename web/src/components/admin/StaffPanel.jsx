import { useState } from 'react';
import Button from '../ui/Button.jsx';
import EmptyState from '../ui/EmptyState.jsx';
import FormField from '../ui/FormField.jsx';
import PasswordField, { passwordStrength } from '../ui/PasswordField.jsx';
import StatusPill from '../ui/StatusPill.jsx';
import { ConfirmDialog } from '../ui/Modal.jsx';
import { SkeletonRows } from '../ui/Skeleton.jsx';
import { useToast } from '../ui/Toast.jsx';
import PasswordModal from '../staff/PasswordModal.jsx';
import { useShell } from '../layout/AppShell.jsx';
import { useFetch } from '../../hooks/useFetch.js';
import { adminApi } from '../../services/api.js';
import './admin.css';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function StaffPanel() {
  const toast = useToast();
  const { can, session } = useShell();
  const staff = useFetch(({ signal }) => adminApi.staff(signal), []);
  const canRoles = can('roles.manage');
  const roles = useFetch(({ signal }) => adminApi.roles(signal), [], { enabled: canRoles });
  const roleOptions = (roles.data?.roles || [{ key: 'teacher', name: 'Teacher' }])
    .filter((r) => r.key !== 'org_owner' || can('org.manage'));

  const [form, setForm] = useState({ email: '', fullName: '', roleKey: 'teacher', password: '' });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [toRemove, setToRemove] = useState(null);
  const [removing, setRemoving] = useState(false);
  const [pwFor, setPwFor] = useState(null);
  const [working, setWorking] = useState('');
  const set = (k) => (e) => { setForm((f) => ({ ...f, [k]: e.target.value })); setErrors((x) => ({ ...x, [k]: '' })); };

  const submit = async (e) => {
    e.preventDefault();
    const errs = {};
    if (!EMAIL.test(form.email.trim())) errs.email = 'Enter a valid email address';
    if (!form.fullName.trim()) errs.fullName = 'Enter the full name';
    if (form.password.length < 6) errs.password = 'Use at least 6 characters';
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setBusy(true);
    try {
      const { staff: saved } = await adminApi.saveStaff({ email: form.email.trim(), fullName: form.fullName.trim(), roleKey: form.roleKey, password: form.password });
      toast.success(`Saved ${saved.full_name}`);
      setForm((f) => ({ ...f, email: '', fullName: '', password: '' }));
      staff.reload();
    } catch (err) {
      toast.error(err.message || 'Failed to save staff');
    } finally {
      setBusy(false);
    }
  };

  const toggle = async (s) => {
    setWorking(s.email);
    try {
      await adminApi.setStaffActive(s.email, !s.is_active);
      toast.success(`${s.full_name} ${s.is_active ? 'deactivated' : 'activated'}`);
      staff.reload();
    } catch (err) { toast.error(err.message || 'Action failed'); } finally { setWorking(''); }
  };

  const changeRole = async (s, roleKey) => {
    setWorking(s.email);
    try {
      await adminApi.updateStaff(s.email, { roleKey });
      toast.success(`${s.full_name} is now ${roleOptions.find((r) => r.key === roleKey)?.name || roleKey}`);
      staff.reload();
    } catch (err) { toast.error(err.message || 'Failed to change role'); } finally { setWorking(''); }
  };

  const remove = async () => {
    setRemoving(true);
    try {
      await adminApi.removeStaff(toRemove.email);
      toast.success(`${toRemove.full_name} removed`);
      setToRemove(null);
      staff.reload();
    } catch (err) { toast.error(err.message || 'Failed to remove staff'); } finally { setRemoving(false); }
  };

  const resetPw = async (pw) => {
    await adminApi.resetStaffPassword(pwFor.email, pw);
    toast.success(`Password updated for ${pwFor.email}`);
    setPwFor(null);
  };

  const rows = staff.data || [];
  const me = String(session?.email || '').toLowerCase();

  return (
    <>
      <form className="card panel" onSubmit={submit} noValidate>
        <h2>Add or update a staff account</h2>
        <p className="muted">Using an existing email updates that person, resets their password and signs them out.</p>
        <div className="form-row">
          <FormField label="Email" type="email" autoComplete="off" value={form.email} onChange={set('email')} error={errors.email} />
          <FormField label="Full name" value={form.fullName} onChange={set('fullName')} error={errors.fullName} />
          <FormField as="select" label="Role" value={form.roleKey} onChange={set('roleKey')}>
            {roleOptions.map((r) => <option key={r.key} value={r.key}>{r.name}</option>)}
          </FormField>
          <PasswordField label="Password" autoComplete="new-password" value={form.password} onChange={set('password')} error={errors.password} strength={passwordStrength(form.password)} />
        </div>
        <div><Button type="submit" loading={busy} icon="plus">Save staff</Button></div>
      </form>

      <section className="card panel" aria-labelledby="staff-h">
        <div className="panel-head">
          <h2 id="staff-h">Staff accounts {rows.length ? `(${rows.length})` : ''}</h2>
          <Button variant="ghost" size="sm" icon="refresh" loading={staff.refreshing} onClick={staff.reload}>Refresh</Button>
        </div>
        {staff.loading && <SkeletonRows rows={3} cols={1} />}
        {staff.error && <p className="field-error" role="alert">{staff.error.message}</p>}
        {!staff.loading && !rows.length && !staff.error && <EmptyState compact icon="users" title="No staff accounts yet">Add the first one with the form above.</EmptyState>}
        <div className="rows">
          {rows.map((s) => {
            const self = String(s.email).toLowerCase() === me;
            return (
              <div className={`row-item${s.is_active ? '' : ' off'}`} key={s.email}>
                <div className="grow">
                  <strong>{s.full_name}</strong>
                  <small>{s.email}</small>
                </div>
                {canRoles && !self ? (
                  <select className="select" style={{ width: 'auto', minHeight: 40 }} aria-label={`Role for ${s.full_name}`} value={s.role_key || ''} disabled={working === s.email} onChange={(e) => changeRole(s, e.target.value)}>
                    {!roleOptions.some((r) => r.key === s.role_key) && <option value={s.role_key || ''}>{s.role || s.role_key}</option>}
                    {roleOptions.map((r) => <option key={r.key} value={r.key}>{r.name}</option>)}
                  </select>
                ) : <span className="tag accent">{s.role || s.role_key}</span>}
                <StatusPill tone={s.is_active ? 'success' : 'danger'}>{s.is_active ? 'Active' : 'Inactive'}</StatusPill>
                <div className="row-actions">
                  <Button size="sm" variant="secondary" className="mini" icon="key" onClick={() => setPwFor(s)}>Reset password</Button>
                  {!self && <Button size="sm" variant="secondary" className="mini" loading={working === s.email} onClick={() => toggle(s)}>{s.is_active ? 'Deactivate' : 'Activate'}</Button>}
                  {!self && <Button size="sm" variant="ghost" className="mini" icon="trash" aria-label={`Remove ${s.full_name}`} onClick={() => setToRemove(s)} />}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <ConfirmDialog
        open={Boolean(toRemove)}
        title="Remove this staff member?"
        message={toRemove ? `${toRemove.full_name} (${toRemove.email}) will lose access and their subject mappings will be removed.` : ''}
        confirmLabel="Remove"
        danger
        loading={removing}
        onConfirm={remove}
        onCancel={() => setToRemove(null)}
      />
      <PasswordModal
        open={Boolean(pwFor)}
        title="Reset staff password"
        intro={pwFor ? `Set a new password for ${pwFor.full_name}. They will be signed out everywhere.` : ''}
        strength
        onSubmit={resetPw}
        onClose={() => setPwFor(null)}
      />
    </>
  );
}
