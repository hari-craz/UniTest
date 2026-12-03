import { useState } from 'react';
import { ConfirmDialog } from '../ui/Modal.jsx';
import TypeToConfirm from './TypeToConfirm.jsx';
import { useShell } from '../layout/AppShell.jsx';
import Button from '../ui/Button.jsx';
import EmptyState from '../ui/EmptyState.jsx';
import FormField from '../ui/FormField.jsx';
import StatusPill from '../ui/StatusPill.jsx';
import { SkeletonRows } from '../ui/Skeleton.jsx';
import { useToast } from '../ui/Toast.jsx';
import { useFetch } from '../../hooks/useFetch.js';
import { useAutoRefresh } from '../../hooks/useAutoRefresh.js';
import { adminApi } from '../../services/api.js';
import { formatBytes, formatDateTime } from '../../utils/format.js';
import './admin.css';

const Err = ({ state }) => (state.error ? <p className="field-error" role="alert">{state.error.message}</p> : null);

export function HealthPanel() {
  const status = useFetch(({ signal }) => adminApi.dbStatus(signal), []);
  const d = status.data;
  const c = d?.counts || {};
  const rows = [['Students', c.students], ['Student logins', c.studentAuth], ['Staff accounts', c.staffAccounts], ['Active staff', c.activeStaff], ['Subjects', c.subjects], ['Submissions', c.submissions], ['Pending submissions', c.pendingSubmissions], ['Q&A threads', c.qaThreads], ['Q&A messages', c.qaMessages]];
  const mismatch = d && Number(c.students || 0) !== Number(c.studentAuth || 0);
  return (
    <section className="card panel" aria-labelledby="health-h">
      <div className="panel-head">
        <h2 id="health-h">Data integrity</h2>
        <div className="row-actions">
          {d?.serverTime && <span className="muted">Updated {formatDateTime(d.serverTime)}</span>}
          <Button variant="ghost" size="sm" icon="refresh" loading={status.refreshing} onClick={status.reload}>Refresh</Button>
        </div>
      </div>
      {status.loading && <SkeletonRows rows={3} cols={3} />}
      <Err state={status} />
      {d && (
        <>
          <div className="tiles">
            {rows.map(([label, v]) => <div className="tile" key={label}><span>{label}</span><b>{(v ?? 0).toLocaleString()}</b></div>)}
            <div className="tile"><span>Database ready</span><StatusPill tone={d.dbReady ? 'success' : 'danger'}>{d.dbReady ? 'Yes' : 'No'}</StatusPill></div>
          </div>
          {mismatch && <p className="field-error" role="alert">Students and student logins differ in number. Some students may not be able to sign in.</p>}
        </>
      )}
    </section>
  );
}

function ago(ts) {
  const n = Number(ts || 0);
  if (!n) return 'unknown';
  const s = Math.max(0, Math.floor((Date.now() - n) / 1000));
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  return `${Math.floor(s / 3600)}h ago`;
}

export function LiveUsersPanel() {
  const toast = useToast();
  const { can, session } = useShell();
  const [target, setTarget] = useState(null);
  const [ending, setEnding] = useState(false);
  const live = useFetch(({ signal }) => adminApi.liveUsers(signal), []);
  useAutoRefresh(live.reload, 10000);
  const now = Date.now();
  const online = (live.data?.sessions || []).filter((s) => Number(s.lastSeenAt || 0) > 0 && now - Number(s.lastSeenAt) <= 120000)
    .sort((a, b) => Number(b.lastSeenAt) - Number(a.lastSeenAt));
  const students = online.filter((s) => String(s.role || '').toLowerCase() === 'student').length;
  return (
    <section className="card panel" aria-labelledby="live-h">
      <div className="panel-head">
        <h2 id="live-h">Signed in right now</h2>
        <span className="muted">Active in the last 2 minutes · refreshes every 10s</span>
      </div>
      {live.loading && <SkeletonRows rows={3} cols={1} />}
      <Err state={live} />
      {live.data && (
        <>
          <div className="tiles">
            <div className="tile"><span>Online now</span><b>{online.length}</b></div>
            <div className="tile"><span>Students</span><b>{students}</b></div>
            <div className="tile"><span>Staff</span><b>{online.length - students}</b></div>
          </div>
          {!online.length ? <EmptyState compact icon="activity" title="Nobody is online">People appear here while they are using UniTest.</EmptyState> : (
            <div className="rows">
              {online.map((s, i) => {
                const student = String(s.role || '').toLowerCase() === 'student';
                const id = student ? (s.regNo || s.name || 'Student') : (s.email || s.name || 'Staff');
                return (
                  <div className="row-item" key={`${id}-${i}`}>
                    <div className="grow"><strong>{id}</strong><small>{student ? 'Student' : 'Staff'}{s.name && s.name !== id ? ` · ${s.name}` : ''}</small></div>
                    <span className="muted">Active {ago(s.lastSeenAt)}</span>
                    {can('sessions.manage') && s.token && s.token !== session?.token && (
                      <Button size="sm" variant="secondary" className="mini" icon="logout" aria-label={`Sign out ${id}`} onClick={() => setTarget({ id, token: s.token })}>Sign out</Button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}
      <ConfirmDialog
        open={Boolean(target)}
        title="Sign this person out?"
        message={target ? `${target.id} will be signed out of this session straight away and will need to sign in again.` : ''}
        confirmLabel="Sign out"
        danger
        loading={ending}
        onConfirm={async () => {
          setEnding(true);
          try { await adminApi.forceLogout(target.token); toast.success(`${target.id} signed out`); setTarget(null); live.reload(); } catch (err) { toast.error(err.message || 'Failed'); } finally { setEnding(false); }
        }}
        onCancel={() => setTarget(null)}
      />
    </section>
  );
}

export function SubjectsPanel() {
  const toast = useToast();
  const subjects = useFetch(({ signal }) => adminApi.subjects(signal), []);
  const [editId, setEditId] = useState(null);
  const [form, setForm] = useState({ code: '', name: '' });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [toggling, setToggling] = useState(null);
  const set = (k) => (e) => { setForm((f) => ({ ...f, [k]: e.target.value })); setErrors((x) => ({ ...x, [k]: '' })); };
  const reset = () => { setEditId(null); setForm({ code: '', name: '' }); setErrors({}); };

  const submit = async (e) => {
    e.preventDefault();
    const code = form.code.trim();
    const name = form.name.trim();
    const errs = {};
    if (!code) errs.code = 'Subject code is required';
    if (!name) errs.name = 'Display name is required';
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setBusy(true);
    try {
      if (editId) await adminApi.updateSubject(editId, { code, name });
      else await adminApi.createSubject({ code, name });
      toast.success(editId ? `Updated ${code}` : `Saved ${code}`);
      reset();
      subjects.reload();
    } catch (err) { toast.error(err.message || 'Failed to save subject'); } finally { setBusy(false); }
  };

  const toggle = async (s) => {
    setToggling(s.id);
    try {
      await adminApi.updateSubject(s.id, { isActive: !s.is_active });
      toast.success(`${s.code} ${s.is_active ? 'archived' : 'restored'}`);
      subjects.reload();
    } catch (err) { toast.error(err.message || 'Failed to update subject'); } finally { setToggling(null); }
  };

  const rows = subjects.data || [];
  return (
    <>
      <form className="card panel" onSubmit={submit} noValidate>
        <h2>{editId ? 'Edit subject' : 'Add a subject'}</h2>
        <div className="form-row">
          <FormField label="Subject code" hint="e.g. CHEM202" value={form.code} onChange={set('code')} error={errors.code} autoComplete="off" />
          <FormField label="Display name" hint="e.g. Chemistry Lab" value={form.name} onChange={set('name')} error={errors.name} />
        </div>
        <div className="row-actions" style={{ marginLeft: 0 }}>
          <Button type="submit" loading={busy} icon={editId ? 'check' : 'plus'}>{editId ? 'Update subject' : 'Create subject'}</Button>
          {editId && <Button variant="ghost" onClick={reset}>Cancel</Button>}
        </div>
      </form>
      <section className="card panel" aria-labelledby="subj-h">
        <h2 id="subj-h">Subjects {rows.length ? `(${rows.length})` : ''}</h2>
        {subjects.loading && <SkeletonRows rows={3} cols={1} />}
        <Err state={subjects} />
        {!subjects.loading && !rows.length && !subjects.error && <EmptyState compact icon="book" title="No subjects yet">Create one with the form above.</EmptyState>}
        <div className="rows">
          {rows.map((s) => (
            <div className={`row-item${s.is_active ? '' : ' off'}`} key={s.id}>
              <div className="grow"><strong>{s.code} - {s.name}</strong><small>ID #{s.id}</small></div>
              <StatusPill tone={s.is_active ? 'success' : 'neutral'}>{s.is_active ? 'Active' : 'Archived'}</StatusPill>
              <div className="row-actions">
                <Button size="sm" variant="secondary" className="mini" onClick={() => { setEditId(s.id); setForm({ code: s.code, name: s.name }); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>Edit</Button>
                <Button size="sm" variant="ghost" className="mini" loading={toggling === s.id} onClick={() => toggle(s)}>{s.is_active ? 'Archive' : 'Restore'}</Button>
              </div>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}

export function AuditPanel() {
  const [limit, setLimit] = useState(25);
  const logs = useFetch(({ signal }) => adminApi.audit(limit, signal), [limit]);
  const rows = logs.data || [];
  return (
    <section className="card panel" aria-labelledby="audit-h">
      <div className="panel-head">
        <h2 id="audit-h">Security audit trail</h2>
        <Button variant="ghost" size="sm" icon="refresh" loading={logs.refreshing} onClick={logs.reload}>Refresh</Button>
      </div>
      {logs.loading && <SkeletonRows rows={4} cols={2} />}
      <Err state={logs} />
      {!logs.loading && !rows.length && !logs.error && <EmptyState compact icon="shield" title="No activity recorded yet">Account and data changes are logged here.</EmptyState>}
      <div className="audit">
        {rows.map((l, i) => (
          <div className="audit-row" key={l.id ?? i}>
            <code>{l.action || 'action'}</code>
            <small>{l.created_at ? formatDateTime(l.created_at) : ''}</small>
            <small>{[l.actor, l.target_type, l.target_id].filter(Boolean).join(' · ')}</small>
          </div>
        ))}
      </div>
      {rows.length >= limit && <div><Button variant="secondary" size="sm" onClick={() => setLimit((n) => n + 50)}>Show older entries</Button></div>}
    </section>
  );
}

export function BackupPanel() {
  const toast = useToast();
  const { can } = useShell();
  const list = useFetch(({ signal }) => adminApi.backups(signal), []);
  const [busy, setBusy] = useState(false);
  const [downloading, setDownloading] = useState(null);
  const [restoreFor, setRestoreFor] = useState(null);
  const [wipeOpen, setWipeOpen] = useState(false);
  const [working, setWorking] = useState(false);

  const create = async () => {
    setBusy(true);
    try { await adminApi.createBackup(); toast.success('Backup created'); list.reload(); } catch (err) { toast.error(err.message || 'Backup failed'); } finally { setBusy(false); }
  };
  const download = async (b) => {
    setDownloading(b.id);
    try { await adminApi.downloadBackup(b); } catch (err) { toast.error(err.message || 'Download failed'); } finally { setDownloading(null); }
  };
  const restore = async () => {
    setWorking(true);
    try { await adminApi.restoreBackup(restoreFor.id); toast.success('Data restored from backup'); setRestoreFor(null); } catch (err) { toast.error(err.message || 'Restore failed'); } finally { setWorking(false); }
  };
  const wipe = async () => {
    setWorking(true);
    try { await adminApi.wipeData(); toast.success('Organization data wiped'); setWipeOpen(false); } catch (err) { toast.error(err.message || 'Wipe failed'); } finally { setWorking(false); }
  };

  const backups = list.data || [];
  return (
    <>
      <section className="card panel" aria-labelledby="bk-h">
        <div className="panel-head">
          <h2 id="bk-h">Backups</h2>
          <Button icon="database" loading={busy} onClick={create}>Create backup now</Button>
        </div>
        <p className="muted">A backup is a snapshot of this organization's data only, kept on the server. Download one to keep your own copy.</p>
        {list.loading && <SkeletonRows rows={2} cols={1} />}
        <Err state={list} />
        {!list.loading && !backups.length && !list.error && <EmptyState compact icon="database" title="No backups yet">Create one before making large changes.</EmptyState>}
        <div className="rows">
          {backups.map((b) => (
            <div className="row-item" key={b.id}>
              <div className="grow"><strong>{b.file_name}</strong><small>{formatBytes(Number(b.file_size))} · {formatDateTime(b.created_at)} · by {b.created_by || 'unknown'} · SHA-256 {String(b.checksum || '').slice(0, 12)}…</small></div>
              <div className="row-actions">
                <Button size="sm" variant="secondary" className="mini" icon="download" loading={downloading === b.id} onClick={() => download(b)}>Download</Button>
                {can('database.restore') && <Button size="sm" variant="secondary" className="mini" icon="refresh" onClick={() => setRestoreFor(b)}>Restore</Button>}
              </div>
            </div>
          ))}
        </div>
      </section>

      {can('database.wipe') && (
        <section className="card panel danger-zone" aria-labelledby="wipe-h">
          <h2 id="wipe-h">Danger zone</h2>
          <p className="muted">Wiping removes every student, submission, message and assignment in this organization. Staff accounts, roles and backups are kept. Create a backup first.</p>
          <div><Button variant="danger" icon="trash" onClick={() => setWipeOpen(true)}>Wipe organization data</Button></div>
        </section>
      )}

      <TypeToConfirm
        open={Boolean(restoreFor)}
        title="Restore this backup?"
        message={restoreFor ? `All current data in this organization is replaced with the contents of ${restoreFor.file_name}. Anything created after ${formatDateTime(restoreFor.created_at)} is lost.` : ''}
        phrase="RESTORE DATABASE"
        confirmLabel="Restore"
        loading={working}
        onConfirm={restore}
        onCancel={() => setRestoreFor(null)}
      />
      <TypeToConfirm
        open={wipeOpen}
        title="Wipe all organization data?"
        message="This permanently deletes every student, submission, message and assignment. It cannot be undone unless you have a backup."
        phrase="WIPE DATABASE"
        confirmLabel="Wipe data"
        loading={working}
        onConfirm={wipe}
        onCancel={() => setWipeOpen(false)}
      />
    </>
  );
}

export function OrgPanel() {
  const toast = useToast();
  const { org } = useShell();
  const [name, setName] = useState(org?.name || '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const save = async (e) => {
    e.preventDefault();
    if (!name.trim()) { setError('Enter an organization name'); return; }
    setBusy(true);
    try { await adminApi.updateOrg({ name: name.trim() }); toast.success('Organization updated. The new name shows after your next sign-in.'); } catch (err) { toast.error(err.message || 'Failed to save'); } finally { setBusy(false); }
  };
  return (
    <form className="card panel" onSubmit={save} noValidate aria-labelledby="org-h">
      <h2 id="org-h">Organization</h2>
      <p className="muted">The name students and staff see. The sign-in code ({org?.slug || '—'}) cannot be changed here.</p>
      <FormField label="Organization name" value={name} onChange={(e) => { setName(e.target.value); setError(''); }} error={error} />
      <div><Button type="submit" loading={busy}>Save</Button></div>
    </form>
  );
}
