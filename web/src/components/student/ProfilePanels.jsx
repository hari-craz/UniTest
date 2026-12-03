import { useEffect, useState } from 'react';
import Button from '../ui/Button.jsx';
import EmptyState from '../ui/EmptyState.jsx';
import FileDropZone from '../ui/FileDropZone.jsx';
import FormField from '../ui/FormField.jsx';
import Icon from '../ui/Icon.jsx';
import PasswordField, { passwordStrength } from '../ui/PasswordField.jsx';
import StatusPill from '../ui/StatusPill.jsx';
import { ConfirmDialog } from '../ui/Modal.jsx';
import { Skeleton, SkeletonRows } from '../ui/Skeleton.jsx';
import { useToast } from '../ui/Toast.jsx';
import { useStudent } from '../../context/StudentContext.jsx';
import { useFetch } from '../../hooks/useFetch.js';
import { authApi, remember, studentApi } from '../../services/api.js';
import { formatBytes, formatDateTime, initials, resolveFileUrl, subjectLabel } from '../../utils/format.js';

export function AccountPanel() {
  const toast = useToast();
  const { session } = useStudent();
  const profile = useFetch(() => studentApi.profile(), []);
  const [f, setF] = useState({ current: '', next: '', confirm: '' });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => { setF((v) => ({ ...v, [k]: e.target.value })); setErrors((x) => ({ ...x, [k]: undefined })); };
  const st = profile.data?.student || {};

  const submit = async (e) => {
    e.preventDefault();
    const errs = {};
    if (!f.current) errs.current = 'Enter your current password';
    if (!f.next || f.next.length < 6) errs.next = 'New password must be at least 6 characters';
    else if (f.next === session.regNo) errs.next = 'New password cannot be your register number';
    if (f.next !== f.confirm) errs.confirm = 'Passwords do not match';
    setErrors(errs);
    if (Object.keys(errs).length) return;

    setBusy(true);
    try {
      // Same two-step flow as before: verify the current password, then change it.
      try {
        await authApi.studentLogin(session.regNo, f.current, remember.get('unitest_org'));
      } catch {
        setErrors({ current: 'Current password is incorrect' });
        return;
      }
      await authApi.studentChangePassword(f.next, session.token);
      toast.success('Password updated');
      setF({ current: '', next: '', confirm: '' });
    } catch (err) {
      toast.error(err.message || 'Password update failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="cols-2">
      <section className="card stack" aria-labelledby="prof-title">
        <h3 className="card-title" id="prof-title">Profile</h3>
        <div className="row" style={{ gap: 16, flexWrap: 'nowrap' }}>
          <span className="avatar" style={{ width: 56, height: 56, fontSize: '1.2rem' }} aria-hidden="true">{initials(st.full_name || session.name)}</span>
          <div>
            <strong style={{ fontSize: '1.15rem' }}>{profile.loading ? <Skeleton h={20} w={160} /> : (st.full_name || session.name)}</strong>
            <p className="muted">{session.regNo}</p>
          </div>
        </div>
        <dl className="kv">
          <div><dt>Stream</dt><dd>{profile.loading ? <Skeleton h={14} w={80} /> : (st.stream || '-')}</dd></div>
          <div><dt>Section</dt><dd>{profile.loading ? <Skeleton h={14} w={80} /> : (st.section || '-')}</dd></div>
        </dl>
      </section>

      <form className="card stack" onSubmit={submit} noValidate>
        <h3 className="card-title">Change password</h3>
        <PasswordField label="Current password" value={f.current} onChange={set('current')} error={errors.current} autoComplete="current-password" />
        <PasswordField label="New password" value={f.next} onChange={set('next')} error={errors.next} strength={passwordStrength(f.next)} autoComplete="new-password" hint="At least 6 characters." />
        <PasswordField label="Confirm new password" value={f.confirm} onChange={set('confirm')} error={errors.confirm} autoComplete="new-password" />
        <Button type="submit" loading={busy}>Update password</Button>
      </form>
    </div>
  );
}

export function NotesPanel() {
  const toast = useToast();
  const notes = useFetch(() => studentApi.notes(), []);
  const [staged, setStaged] = useState([]);
  const [busy, setBusy] = useState(false);
  const [toDelete, setToDelete] = useState(null);
  const quota = notes.data?.quota;
  const used = quota ? Math.min(100, Math.round((quota.usedBytes / quota.totalBytes) * 100)) : 0;
  const rows = notes.data?.notes || [];

  const upload = async (e) => {
    e.preventDefault();
    if (!staged.length) { toast.error('Choose at least one file'); return; }
    setBusy(true);
    try {
      const res = await studentApi.uploadNotes(staged);
      toast.success(`Uploaded ${res.files?.length || 0} file(s)`);
      setStaged([]);
      notes.reload();
    } catch (err) {
      toast.error(err.message || 'Failed to upload notes');
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    try {
      await studentApi.deleteNote(toDelete);
      toast.success('Note deleted');
      setToDelete(null);
      notes.reload();
    } catch (err) {
      toast.error(err.message || 'Failed to delete note');
    }
  };

  return (
    <div className="cols-2">
      <form className="card stack" onSubmit={upload}>
        <h3 className="card-title">Upload personal notes</h3>
        <FileDropZone onFiles={(f) => setStaged((l) => [...l, ...f])} accept=".pdf,.ppt,.pptx,.png,.jpg,.jpeg" title="Drop notes here" formats="PDF · PPT · PPTX · PNG · JPG" disabled={busy} />
        {staged.length > 0 && (
          <ul className="staged">
            {staged.map((f, i) => (
              <li key={`${f.name}-${i}`}><span>{f.name}</span><small className="muted">{formatBytes(f.size)}</small>
                <button type="button" className="icon-btn" aria-label={`Remove ${f.name}`} onClick={() => setStaged((l) => l.filter((_, n) => n !== i))}><Icon name="close" size={16} /></button></li>
            ))}
          </ul>
        )}
        <div className="quota" aria-live="polite">
          {quota ? (
            <>
              <div className="up-track"><div className="up-fill" style={{ width: `${used}%` }} /></div>
              <p className="muted">Used {formatBytes(quota.usedBytes)} of {formatBytes(quota.totalBytes)} · {formatBytes(quota.remainingBytes)} remaining</p>
            </>
          ) : <p className="muted">{notes.loading ? 'Loading quota…' : 'Quota unavailable'}</p>}
        </div>
        <Button type="submit" icon="upload" loading={busy} disabled={!staged.length}>Upload notes</Button>
      </form>

      <div className="stack">
        <h3 className="card-title">My uploaded notes</h3>
        {notes.loading && <SkeletonRows rows={3} cols={1} />}
        {notes.error && <p className="field-error" role="alert">{notes.error.message}</p>}
        {!notes.loading && !rows.length && <EmptyState compact icon="file" title="No notes yet">Files you upload are private to you.</EmptyState>}
        <div className="item-list">
          {rows.map((n) => (
            <article className="item" key={n.stored_name}>
              <div className="item-head"><h4>{n.original_name || n.stored_name}</h4><StatusPill dot={false}>{formatBytes(n.size_bytes || 0)}</StatusPill></div>
              <p className="muted">Uploaded {n.created_at ? formatDateTime(n.created_at) : '-'}</p>
              <div className="row">
                <Button variant="secondary" size="sm" icon="external" href={String(n.file_url || '#')} target="_blank" rel="noopener noreferrer">Open</Button>
                <Button variant="danger" size="sm" icon="trash" onClick={() => setToDelete(n.stored_name)}>Delete</Button>
              </div>
            </article>
          ))}
        </div>
      </div>
      <ConfirmDialog open={Boolean(toDelete)} title="Delete this note?" message="The file will be removed from your storage." confirmLabel="Delete" danger onConfirm={remove} onCancel={() => setToDelete(null)} />
    </div>
  );
}

export function PptPanel() {
  const toast = useToast();
  const { subjects } = useStudent();
  const [subjectId, setSubjectId] = useState('');
  const [title, setTitle] = useState('');
  const [file, setFile] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const list = subjects.data || [];

  const ppts = useFetch(({ signal }) => studentApi.ppts(subjectId, signal), [subjectId], { enabled: Boolean(subjectId) });

  useEffect(() => {
    if (!subjectId && list.length) setSubjectId(String(list[0].id));
  }, [subjectId, list]);

  const upload = async (e) => {
    e.preventDefault();
    setError('');
    if (!subjectId || !file) { setError('Select a subject and choose a PPT file.'); return; }
    if (!/\.(ppt|pptx)$/i.test(file.name)) { setError('Only .ppt or .pptx files are allowed.'); return; }
    setBusy(true);
    try {
      const res = await studentApi.uploadPpt({ subjectId: Number(subjectId), title: title.trim(), file });
      toast.success(`Uploaded ${res?.ppt?.originalName || file.name}`);
      setFile(null); setTitle('');
      ppts.reload();
    } catch (err) {
      setError(err.message || 'Failed to upload PPT');
    } finally {
      setBusy(false);
    }
  };

  const rows = ppts.data || [];
  return (
    <div className="cols-2">
      <form className="card stack" onSubmit={upload} noValidate>
        <h3 className="card-title">Upload a presentation</h3>
        <FormField as="select" label="Subject" value={subjectId} onChange={(e) => setSubjectId(e.target.value)}>
          {!list.length && <option value="">No assigned subjects</option>}
          {list.map((s) => <option key={s.id} value={String(s.id)}>{subjectLabel(s)}{s.staff_names ? ` · Staff: ${s.staff_names}` : ''}</option>)}
        </FormField>
        <FormField label="Title (optional)" value={title} onChange={(e) => setTitle(e.target.value)} />
        <FileDropZone
          multiple={false}
          onFiles={([f]) => setFile(f)}
          accept=".ppt,.pptx,application/vnd.ms-powerpoint,application/vnd.openxmlformats-officedocument.presentationml.presentation"
          title={file ? file.name : 'Choose a .ppt or .pptx file'}
          hint={file ? formatBytes(file.size) : 'or drag it here'}
          error={error}
          disabled={busy}
        />
        <Button type="submit" icon="upload" loading={busy}>Upload presentation</Button>
      </form>

      <div className="stack">
        <h3 className="card-title">My presentations</h3>
        {ppts.loading && subjectId && <SkeletonRows rows={3} cols={1} />}
        {!subjectId && <EmptyState compact icon="layers" title="Select a subject">Only that subject's uploads are shown.</EmptyState>}
        {subjectId && !ppts.loading && !rows.length && <EmptyState compact icon="layers" title="No presentations yet" />}
        <div className="item-list">
          {rows.map((r) => (
            <article className="item" key={r.id ?? r.stored_name}>
              <div className="item-head"><h4>{r.original_name || 'Presentation'}</h4><StatusPill dot={false}>{formatBytes(r.size_bytes || 0)}</StatusPill></div>
              <p className="muted">{r.subject_name} · {formatDateTime(r.created_at)}</p>
              <div><Button variant="secondary" size="sm" icon="external" href={resolveFileUrl(r.file_url) || '#'} target="_blank" rel="noopener noreferrer">Open</Button></div>
            </article>
          ))}
        </div>
      </div>
    </div>
  );
}
