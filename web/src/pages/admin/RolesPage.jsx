import { useState } from 'react';
import PageHeader from '../../components/layout/PageHeader.jsx';
import Button from '../../components/ui/Button.jsx';
import EmptyState from '../../components/ui/EmptyState.jsx';
import FormField from '../../components/ui/FormField.jsx';
import { ConfirmDialog } from '../../components/ui/Modal.jsx';
import { SkeletonRows } from '../../components/ui/Skeleton.jsx';
import { useToast } from '../../components/ui/Toast.jsx';
import OverridesPanel from '../../components/admin/OverridesPanel.jsx';
import Gate from '../../components/admin/Gate.jsx';
import { useShell } from '../../components/layout/AppShell.jsx';
import { useFetch } from '../../hooks/useFetch.js';
import { adminApi } from '../../services/api.js';
import '../student/StudentPages.css';
import '../../components/admin/admin.css';

export default function RolesPage() {
  const toast = useToast();
  const { can } = useShell();
  const data = useFetch(({ signal }) => adminApi.roles(signal), [], { enabled: can('roles.manage') });
  const [form, setForm] = useState({ key: '', name: '' });
  const [picked, setPicked] = useState(() => new Set());
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [toDelete, setToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const catalog = data.data?.permissions || [];
  const roles = data.data?.roles || [];
  const set = (k) => (e) => { setForm((f) => ({ ...f, [k]: e.target.value })); setErrors((x) => ({ ...x, [k]: '' })); };
  const toggle = (k) => setPicked((p) => { const n = new Set(p); if (n.has(k)) n.delete(k); else n.add(k); return n; });

  const create = async (e) => {
    e.preventDefault();
    const errs = {};
    const key = form.key.trim().toLowerCase();
    if (!/^[a-z][a-z0-9_]{1,31}$/.test(key)) errs.key = 'Use lowercase letters, numbers and underscores, e.g. exam_cell';
    if (!form.name.trim()) errs.name = 'Enter a display name';
    if (!picked.size) errs.perms = 'Pick at least one permission';
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setBusy(true);
    try {
      await adminApi.createRole({ key, name: form.name.trim(), permissions: [...picked] });
      toast.success('Role created');
      setForm({ key: '', name: '' });
      setPicked(new Set());
      data.reload();
    } catch (err) {
      toast.error(err.message || 'Failed to create role');
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    setDeleting(true);
    try {
      await adminApi.deleteRole(toDelete.key);
      toast.success(`Role "${toDelete.name}" deleted`);
      setToDelete(null);
      data.reload();
    } catch (err) { toast.error(err.message || 'Failed to delete role'); } finally { setDeleting(false); }
  };

  return (
    <>
      <PageHeader title="Roles & permissions" subtitle="Built-in roles are fixed. Custom roles give people exactly the access they need." />
      <Gate perm="roles.manage">
        <p className="muted" style={{ marginBottom: 16 }}>Nobody can grant a permission they do not hold themselves. The server enforces this, so unavailable permissions are disabled below.</p>
        <section className="card panel" aria-labelledby="roles-h">
          <h2 id="roles-h">Roles</h2>
          {data.loading && <SkeletonRows rows={3} cols={1} />}
          {data.error && <p className="field-error" role="alert">{data.error.message}</p>}
          {!data.loading && !roles.length && !data.error && <EmptyState compact icon="shield" title="No roles found" />}
          <div className="rows">
            {roles.map((r) => (
              <div className="row-item" key={r.key} style={{ alignItems: 'flex-start' }}>
                <div className="grow" style={{ whiteSpace: 'normal' }}>
                  <strong style={{ whiteSpace: 'normal' }}>{r.name} <span className="tag">{r.key}</span> {r.system && <span className="tag accent">Built-in</span>}</strong>
                  <small style={{ whiteSpace: 'normal' }}>{r.description ? `${r.description} · ` : ''}{r.members} member{r.members === 1 ? '' : 's'}</small>
                  <div className="perm-chips">{r.permissions.map((p) => <span className="tag" key={p}>{p}</span>)}</div>
                </div>
                {!r.system && <Button size="sm" variant="ghost" className="mini" icon="trash" aria-label={`Delete role ${r.name}`} onClick={() => setToDelete(r)} />}
              </div>
            ))}
          </div>
        </section>

        <form className="card panel" style={{ marginTop: 24 }} onSubmit={create} noValidate>
          <h2>Create a role</h2>
          <div className="form-row">
            <FormField label="Role key" hint="e.g. exam_cell" value={form.key} onChange={set('key')} error={errors.key} autoComplete="off" />
            <FormField label="Display name" hint="e.g. Exam Cell" value={form.name} onChange={set('name')} error={errors.name} />
          </div>
          <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
            <legend style={{ fontWeight: 600, marginBottom: 8 }}>Permissions</legend>
            <div className="perm-grid">
              {catalog.map((p) => {
                const held = can(p.key);
                return (
                  <label key={p.key} className={`perm${held ? '' : ' disabled'}`}>
                    <input type="checkbox" disabled={!held} checked={picked.has(p.key)} onChange={() => toggle(p.key)} />
                    <span><code>{p.key}</code><small>{p.description}{held ? '' : ' (you do not hold this permission)'}</small></span>
                  </label>
                );
              })}
            </div>
            {errors.perms && <span className="field-error" role="alert">{errors.perms}</span>}
          </fieldset>
          <div><Button type="submit" loading={busy} icon="plus">Create role</Button></div>
        </form>
        {catalog.length > 0 && <OverridesPanel catalog={catalog} roles={roles} />}
      </Gate>
      <ConfirmDialog
        open={Boolean(toDelete)}
        title="Delete this role?"
        message={toDelete ? `"${toDelete.name}" will be removed. Roles that still have members cannot be deleted.` : ''}
        confirmLabel="Delete"
        danger
        loading={deleting}
        onConfirm={remove}
        onCancel={() => setToDelete(null)}
      />
    </>
  );
}
