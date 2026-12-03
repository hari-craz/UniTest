import { useEffect, useMemo, useState } from 'react';
import Button from '../ui/Button.jsx';
import FormField from '../ui/FormField.jsx';
import { SkeletonRows } from '../ui/Skeleton.jsx';
import { useToast } from '../ui/Toast.jsx';
import { useFetch } from '../../hooks/useFetch.js';
import { useShell } from '../layout/AppShell.jsx';
import { adminApi } from '../../services/api.js';
import './admin.css';

const MODES = [['inherit', 'From role'], ['grant', 'Always allow'], ['deny', 'Always deny']];

/**
 * Per-person exceptions on top of a role: effective permissions are
 * role + granted - denied. The server rejects grants the signed-in admin does not hold.
 */
export default function OverridesPanel({ catalog, roles }) {
  const toast = useToast();
  const { can } = useShell();
  const staff = useFetch(({ signal }) => adminApi.staff(signal), []);
  const policies = useFetch(({ signal }) => adminApi.rolePolicies(signal), []);
  const [email, setEmail] = useState('');
  const [modes, setModes] = useState({});
  const [busy, setBusy] = useState(false);

  const people = staff.data || [];
  const person = people.find((s) => s.email === email);
  const rolePerms = useMemo(() => new Set(roles.find((r) => r.key === person?.role_key)?.permissions || []), [roles, person]);

  useEffect(() => {
    if (!email) { setModes({}); return; }
    const stored = (policies.data || []).find((p) => p.staff_email === email)?.permissions_json || {};
    const next = {};
    for (const [k, v] of Object.entries(stored)) next[k] = v ? 'grant' : 'deny';
    setModes(next);
  }, [email, policies.data]);

  const save = async (e) => {
    e.preventDefault();
    const permissions = {};
    for (const [k, m] of Object.entries(modes)) if (m === 'grant') permissions[k] = true; else if (m === 'deny') permissions[k] = false;
    setBusy(true);
    try {
      await adminApi.saveRolePolicy(email, permissions);
      toast.success(`Saved exceptions for ${person?.full_name || email}`);
      policies.reload();
    } catch (err) {
      toast.error(err.message || 'Failed to save');
    } finally {
      setBusy(false);
    }
  };

  const changed = Object.values(modes).filter((m) => m !== 'inherit').length;

  return (
    <form className="card panel" style={{ marginTop: 24 }} onSubmit={save} aria-labelledby="ov-h">
      <h2 id="ov-h">Exceptions for one person</h2>
      <p className="muted">Start from someone's role, then allow or deny individual permissions for them only. Their sessions end when you save so the change applies at once.</p>
      {staff.loading && <SkeletonRows rows={2} cols={1} />}
      {staff.error && <p className="field-error" role="alert">{staff.error.message}</p>}
      <FormField as="select" label="Staff member" value={email} onChange={(e) => setEmail(e.target.value)}>
        <option value="">Select a person</option>
        {people.map((s) => <option key={s.email} value={s.email}>{s.full_name} · {s.email}</option>)}
      </FormField>
      {person && (
        <>
          <div className="ov-list">
            {catalog.map((p) => {
              const mode = modes[p.key] || 'inherit';
              return (
                <div className="ov-row" key={p.key}>
                  <div className="ov-text">
                    <code>{p.key}</code>
                    <small>{p.description}{rolePerms.has(p.key) ? ' · role includes this' : ''}</small>
                  </div>
                  <select className="select ov-select" aria-label={`${p.key} for ${person.full_name}`} value={mode} onChange={(e) => setModes((m) => ({ ...m, [p.key]: e.target.value }))}>
                    {MODES.map(([v, label]) => <option key={v} value={v} disabled={v === 'grant' && !can(p.key)}>{label}</option>)}
                  </select>
                </div>
              );
            })}
          </div>
          <div className="row-actions"><Button type="submit" loading={busy} icon="check">Save exceptions</Button><span className="muted">{changed} exception{changed === 1 ? '' : 's'}</span></div>
        </>
      )}
    </form>
  );
}
