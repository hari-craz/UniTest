import { useState } from 'react';
import PageHeader from '../../components/layout/PageHeader.jsx';
import Button from '../../components/ui/Button.jsx';
import EmptyState from '../../components/ui/EmptyState.jsx';
import FormField from '../../components/ui/FormField.jsx';
import Modal from '../../components/ui/Modal.jsx';
import PasswordField, { passwordStrength } from '../../components/ui/PasswordField.jsx';
import StatTile from '../../components/ui/StatTile.jsx';
import StatusPill from '../../components/ui/StatusPill.jsx';
import { SkeletonRows } from '../../components/ui/Skeleton.jsx';
import { useToast } from '../../components/ui/Toast.jsx';
import TypeToConfirm from '../../components/admin/TypeToConfirm.jsx';
import PasswordModal from '../../components/staff/PasswordModal.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useFetch } from '../../hooks/useFetch.js';
import { platformApi } from '../../services/api.js';
import '../student/StudentPages.css';
import '../../components/admin/admin.css';
import './PlatformPage.css';

const GB = 1024 ** 3;
const SLUG = /^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const TONE = { active: 'success', suspended: 'warning' };

function CreateOrg({ open, plans, onClose, onCreated }) {
  const toast = useToast();
  const blank = { name: '', slug: '', plan: 'free', ownerName: '', ownerEmail: '', ownerPassword: '' };
  const [f, setF] = useState(blank);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => { setF((x) => ({ ...x, [k]: e.target.value })); setErrors((x) => ({ ...x, [k]: '' })); };

  const submit = async (e) => {
    e.preventDefault();
    const errs = {};
    const slug = f.slug.trim().toLowerCase();
    if (!f.name.trim()) errs.name = 'Enter the organization name';
    if (!SLUG.test(slug)) errs.slug = 'Use 3-40 lowercase letters, numbers or hyphens, e.g. my-college';
    if (!f.ownerName.trim()) errs.ownerName = 'Enter the owner name';
    if (!EMAIL.test(f.ownerEmail.trim())) errs.ownerEmail = 'Enter a valid email address';
    if (f.ownerPassword.length < 8) errs.ownerPassword = 'Use at least 8 characters';
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setBusy(true);
    try {
      await platformApi.createOrg({ name: f.name.trim(), slug, plan: f.plan, ownerName: f.ownerName.trim(), ownerEmail: f.ownerEmail.trim(), ownerPassword: f.ownerPassword });
      toast.success(`${f.name.trim()} created`);
      setF(blank);
      onCreated();
    } catch (err) {
      toast.error(err.message || 'Failed to create organization');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="Create organization" size="md">
      <form className="stack" onSubmit={submit} noValidate>
        <div className="create-grid">
          <FormField label="Name" value={f.name} onChange={set('name')} error={errors.name} data-autofocus />
          <FormField label="Code (sign-in slug)" hint="e.g. my-college" value={f.slug} onChange={set('slug')} error={errors.slug} autoComplete="off" />
          <FormField as="select" label="Plan" value={f.plan} onChange={set('plan')}>
            {plans.filter((p) => p.is_active).map((p) => <option key={p.key} value={p.key}>{p.name}</option>)}
          </FormField>
          <FormField label="Owner name" value={f.ownerName} onChange={set('ownerName')} error={errors.ownerName} />
          <FormField label="Owner email" type="email" value={f.ownerEmail} onChange={set('ownerEmail')} error={errors.ownerEmail} />
          <PasswordField label="Owner password" autoComplete="new-password" value={f.ownerPassword} onChange={set('ownerPassword')} error={errors.ownerPassword} strength={passwordStrength(f.ownerPassword)} />
        </div>
        <Button type="submit" loading={busy} icon="plus">Create organization</Button>
      </form>
    </Modal>
  );
}

function PlanRow({ plan, onSaved }) {
  const toast = useToast();
  const [v, setV] = useState({
    name: plan.name,
    students: plan.max_students ?? '',
    staff: plan.max_staff ?? '',
    gb: plan.max_storage_bytes === null || plan.max_storage_bytes === undefined ? '' : Math.round((Number(plan.max_storage_bytes) / GB) * 100) / 100,
  });
  const [busy, setBusy] = useState(false);
  const num = (x) => (String(x).trim() === '' ? null : Number(x));
  const set = (k) => (e) => setV((x) => ({ ...x, [k]: e.target.value }));

  const save = async () => {
    const gb = num(v.gb);
    const nums = [num(v.students), num(v.staff), gb];
    if (!v.name.trim() || nums.some((n) => n !== null && (!Number.isFinite(n) || n < 0))) { toast.error('Enter a name and valid limits'); return; }
    setBusy(true);
    try {
      await platformApi.savePlan(plan.key, { name: v.name.trim(), maxStudents: num(v.students), maxStaff: num(v.staff), maxStorageBytes: gb === null ? null : Math.round(gb * GB) });
      toast.success(`Plan ${plan.key} saved`);
      onSaved();
    } catch (err) { toast.error(err.message || 'Failed to save plan'); } finally { setBusy(false); }
  };

  return (
    <tr>
      <td data-label="Plan" className="wide"><span className="slug">{plan.key}</span></td>
      <td data-label="Name"><input className="input plan-name" aria-label={`${plan.key} name`} value={v.name} onChange={set('name')} /></td>
      <td data-label="Max students"><input className="input plan-num" type="number" min="0" placeholder="Unlimited" aria-label={`${plan.key} max students`} value={v.students} onChange={set('students')} /></td>
      <td data-label="Max staff"><input className="input plan-num" type="number" min="0" placeholder="Unlimited" aria-label={`${plan.key} max staff`} value={v.staff} onChange={set('staff')} /></td>
      <td data-label="Storage (GB)"><input className="input plan-num" type="number" min="0" step="0.5" placeholder="Unlimited" aria-label={`${plan.key} storage in GB`} value={v.gb} onChange={set('gb')} /></td>
      <td className="wide"><Button size="sm" className="mini" loading={busy} onClick={save}>Save</Button></td>
    </tr>
  );
}

export default function PlatformPage() {
  const toast = useToast();
  const { sessions } = useAuth();
  const stats = useFetch(({ signal }) => platformApi.stats(signal), []);
  const orgs = useFetch(({ signal }) => platformApi.orgs(signal), []);
  const plans = useFetch(({ signal }) => platformApi.plans(signal), []);
  const [createOpen, setCreateOpen] = useState(false);
  const [resetFor, setResetFor] = useState(null);
  const [deleteFor, setDeleteFor] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [working, setWorking] = useState('');

  const planList = plans.data || [];
  const rows = orgs.data || [];
  const reloadAll = () => { stats.reload(); orgs.reload(); plans.reload(); };
  const o = stats.data?.organizations || {};
  const planOptions = (sel) => planList.filter((p) => p.is_active || p.key === sel);

  const act = async (key, fn, ok) => {
    setWorking(key);
    try { await fn(); toast.success(ok); reloadAll(); } catch (err) { toast.error(err.message || 'Action failed'); } finally { setWorking(''); }
  };

  const confirmDelete = async () => {
    setDeleting(true);
    try {
      await platformApi.deleteOrg(deleteFor.id, deleteFor.slug);
      toast.success(`${deleteFor.name} deleted`);
      setDeleteFor(null);
      reloadAll();
    } catch (err) { toast.error(err.message || 'Failed to delete organization'); } finally { setDeleting(false); }
  };

  const resetPw = async (pw) => {
    await platformApi.resetOwnerPassword(resetFor.id, pw);
    toast.success(`Owner password reset for ${resetFor.name}`);
    setResetFor(null);
  };

  return (
    <>
      <PageHeader
        title="Organizations"
        subtitle={`Signed in as ${sessions.platform?.name || sessions.platform?.email || 'operator'}`}
        actions={<Button icon="plus" onClick={() => setCreateOpen(true)}>Create organization</Button>}
      />
      <div className="kpis">
        <StatTile label="Active organizations" value={o.active || 0} icon="building" loading={stats.loading} />
        <StatTile label="Suspended" value={o.suspended || 0} icon="alert" loading={stats.loading} />
        <StatTile label="Students" value={stats.data?.students || 0} icon="users" loading={stats.loading} />
        <StatTile label="Active staff" value={stats.data?.staff || 0} icon="shield" loading={stats.loading} />
      </div>
      {stats.error && <p className="field-error" role="alert">{stats.error.message}</p>}

      <section aria-labelledby="orgs-h">
        <h2 id="orgs-h" className="card-title">All organizations</h2>
        {orgs.loading && <SkeletonRows rows={4} cols={5} />}
        {orgs.error && <p className="field-error" role="alert">{orgs.error.message}</p>}
        {!orgs.loading && !rows.length && !orgs.error && (
          <div className="card"><EmptyState icon="building" title="No organizations yet" action={<Button onClick={() => setCreateOpen(true)}>Create the first one</Button>}>Each organization gets its own students, staff and data.</EmptyState></div>
        )}
        {rows.length > 0 && (
          <div className="table-wrap">
            <table className="table cards">
              <thead><tr><th>Name</th><th>Code</th><th>Plan</th><th>Students</th><th>Staff</th><th>Status</th><th>Actions</th></tr></thead>
              <tbody>
                {rows.map((g) => (
                  <tr key={g.id}>
                    <td data-label="Name" className="wide"><strong>{g.name}</strong></td>
                    <td data-label="Code"><span className="slug">{g.slug}</span></td>
                    <td data-label="Plan">
                      <select className="select plan-pick" aria-label={`Plan for ${g.name}`} value={g.plan_key} disabled={working === `plan-${g.id}`}
                        onChange={(e) => act(`plan-${g.id}`, () => platformApi.setOrgPlan(g.id, e.target.value), 'Plan updated')}>
                        {planOptions(g.plan_key).map((p) => <option key={p.key} value={p.key}>{p.name}</option>)}
                      </select>
                    </td>
                    <td data-label="Students">{Number(g.students).toLocaleString()}</td>
                    <td data-label="Staff">{Number(g.staff).toLocaleString()}</td>
                    <td data-label="Status"><StatusPill tone={TONE[g.status] || 'neutral'}>{g.status}</StatusPill></td>
                    <td className="wide">
                      <div className="row-actions org-actions">
                        <Button size="sm" variant="secondary" className="mini" loading={working === `st-${g.id}`}
                          onClick={() => act(`st-${g.id}`, () => platformApi.setOrgStatus(g.id, g.status === 'active' ? 'suspend' : 'activate'), g.status === 'active' ? `${g.name} suspended` : `${g.name} activated`)}>
                          {g.status === 'active' ? 'Suspend' : 'Activate'}
                        </Button>
                        <Button size="sm" variant="secondary" className="mini" icon="key" onClick={() => setResetFor(g)}>Reset owner password</Button>
                        <Button size="sm" variant="ghost" className="mini" icon="trash" aria-label={`Delete ${g.name}`} onClick={() => setDeleteFor(g)} />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="section-gap" aria-labelledby="plans-h">
        <h2 id="plans-h" className="card-title">Plans</h2>
        <p className="muted" style={{ marginBottom: 12 }}>Leave a limit empty for unlimited. Changes apply to every organization on the plan immediately.</p>
        {plans.loading && <SkeletonRows rows={3} cols={5} />}
        {plans.error && <p className="field-error" role="alert">{plans.error.message}</p>}
        {planList.length > 0 && (
          <div className="table-wrap">
            <table className="table cards">
              <thead><tr><th>Key</th><th>Name</th><th>Max students</th><th>Max staff</th><th>Storage (GB)</th><th /></tr></thead>
              <tbody>{planList.map((p) => <PlanRow key={`${p.key}-${p.name}-${p.max_students}-${p.max_staff}-${p.max_storage_bytes}`} plan={p} onSaved={plans.reload} />)}</tbody>
            </table>
          </div>
        )}
      </section>

      <CreateOrg open={createOpen} plans={planList} onClose={() => setCreateOpen(false)} onCreated={() => { setCreateOpen(false); reloadAll(); }} />
      <PasswordModal
        open={Boolean(resetFor)}
        title="Reset owner password"
        intro={resetFor ? `Set a new password for the owner of ${resetFor.name}. Use at least 8 characters.` : ''}
        strength
        minLength={8}
        onSubmit={resetPw}
        onClose={() => setResetFor(null)}
      />
      <TypeToConfirm
        open={Boolean(deleteFor)}
        title="Delete this organization?"
        message={deleteFor ? `${deleteFor.name} and ALL of its students, staff, submissions and settings are permanently deleted. This cannot be undone.` : ''}
        phrase={deleteFor?.slug || ''}
        confirmLabel="Delete organization"
        loading={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteFor(null)}
      />
    </>
  );
}
