import { useState } from 'react';
import Button from '../ui/Button.jsx';
import EmptyState from '../ui/EmptyState.jsx';
import FormField from '../ui/FormField.jsx';
import { SkeletonRows } from '../ui/Skeleton.jsx';
import { useToast } from '../ui/Toast.jsx';
import { useStaff } from '../../context/StaffContext.jsx';
import { useFetch } from '../../hooks/useFetch.js';
import { staffApi } from '../../services/api.js';

export function AnnouncementCard() {
  const toast = useToast();
  const { subjectId } = useStaff();
  const [form, setForm] = useState({ title: '', message: '', channelType: 'global', subjectId: '', classroom: '', targetRegNo: '' });
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState({});
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    const title = form.title.trim();
    const message = form.message.trim();
    const errs = {};
    if (!title) errs.title = 'Title is required';
    if (!message) errs.message = 'Message is required';
    if (form.channelType === 'class' && !form.classroom.trim()) errs.classroom = 'Enter the classroom';
    if (form.channelType === 'student' && !form.targetRegNo.trim()) errs.targetRegNo = 'Enter the register number';
    setErrors(errs);
    if (Object.keys(errs).length) return;
    const body = { title, message, channelType: form.channelType };
    const sid = form.channelType === 'subject' ? (form.subjectId.trim() || subjectId) : form.subjectId.trim();
    if (sid) body.subjectId = Number(sid);
    if (form.classroom.trim()) body.classroom = form.classroom.trim();
    if (form.targetRegNo.trim()) body.targetRegNo = form.targetRegNo.trim();
    setBusy(true);
    try {
      await staffApi.announce(body);
      toast.success('Announcement sent');
      setForm((f) => ({ ...f, title: '', message: '' }));
    } catch (err) {
      toast.error(err.message || 'Failed to publish announcement');
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="card" onSubmit={submit} noValidate>
      <h2>Send announcement</h2>
      <FormField label="Title" value={form.title} onChange={set('title')} error={errors.title} />
      <FormField as="textarea" rows={3} label="Message" value={form.message} onChange={set('message')} error={errors.message} />
      <div className="row2">
        <FormField as="select" label="Audience" value={form.channelType} onChange={set('channelType')}>
          <option value="global">Everyone</option>
          <option value="subject">A subject</option>
          <option value="class">A classroom</option>
          <option value="student">One student</option>
        </FormField>
        <FormField label="Subject ID" hint="Optional" inputMode="numeric" value={form.subjectId} onChange={set('subjectId')} />
      </div>
      {form.channelType === 'class' && <FormField label="Classroom" value={form.classroom} onChange={set('classroom')} error={errors.classroom} />}
      {form.channelType === 'student' && <FormField label="Register number" value={form.targetRegNo} onChange={set('targetRegNo')} error={errors.targetRegNo} />}
      <Button type="submit" loading={busy} icon="message">Publish</Button>
    </form>
  );
}

export function EmergencyCard() {
  const toast = useToast();
  const [title, setTitle] = useState('Emergency Notice');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    if (!message.trim()) { setError('Enter the urgent message'); return; }
    setBusy(true);
    try {
      await staffApi.emergency({ title: title.trim(), message: message.trim() });
      toast.success('Emergency banner sent');
      setMessage('');
      setError('');
    } catch (err) {
      toast.error(err.message || 'Failed to send emergency banner');
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="card" onSubmit={submit} noValidate>
      <h2>Emergency banner</h2>
      <p className="muted">Shown at the top of every student's messages until it expires.</p>
      <FormField label="Title" value={title} onChange={(e) => setTitle(e.target.value)} />
      <FormField as="textarea" rows={3} label="Urgent message" value={message} onChange={(e) => { setMessage(e.target.value); setError(''); }} error={error} />
      <Button type="submit" variant="danger" loading={busy} icon="alert">Send emergency</Button>
    </form>
  );
}

export function MaterialsCard() {
  const toast = useToast();
  const { subjectId, subject } = useStaff();
  const list = useFetch(({ signal }) => staffApi.materials(signal), []);
  const [form, setForm] = useState({ title: '', description: '' });
  const [file, setFile] = useState(null);
  const [fileKey, setFileKey] = useState(0);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [opening, setOpening] = useState(null);

  const submit = async (e) => {
    e.preventDefault();
    const errs = {};
    if (!form.title.trim()) errs.title = 'Title is required';
    if (!file) errs.file = 'Choose a file';
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setBusy(true);
    try {
      await staffApi.uploadMaterial({ subjectId, title: form.title.trim(), description: form.description.trim(), file });
      toast.success('Material uploaded');
      setForm({ title: '', description: '' });
      setFile(null);
      setFileKey((k) => k + 1);
      list.reload();
    } catch (err) {
      toast.error(err.message || 'Failed to upload material');
    } finally {
      setBusy(false);
    }
  };

  const open = async (m) => {
    setOpening(m.id);
    try {
      const res = await staffApi.materialFile(m.id);
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const win = window.open(url, '_blank', 'noopener');
      if (!win) {
        const a = document.createElement('a');
        a.href = url;
        a.download = m.file_name || 'material';
        a.click();
      }
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (err) {
      toast.error(err.message || 'Failed to open material');
    } finally {
      setOpening(null);
    }
  };

  const rows = list.data || [];
  return (
    <div className="card">
      <form onSubmit={submit} noValidate style={{ display: 'grid', gap: 14 }}>
        <h2>Subject materials</h2>
        <p className="muted">Uploads go to {subject ? `${subject.code || subject.name}` : 'the selected subject'}; students assigned to it can download them.</p>
        <FormField label="Title" value={form.title} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} error={errors.title} />
        <FormField as="textarea" rows={2} label="Description" hint="Optional" value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} />
        <FormField key={fileKey} type="file" label="File" error={errors.file} onChange={(e) => setFile(e.target.files?.[0] || null)} />
        <Button type="submit" loading={busy} icon="upload">Upload material</Button>
      </form>
      <div>
        {list.loading && <SkeletonRows rows={2} cols={1} />}
        {list.error && <p className="field-error" role="alert">{list.error.message}</p>}
        {!list.loading && !list.error && !rows.length && <EmptyState compact icon="file" title="No materials yet">Files you upload will be listed here.</EmptyState>}
        {rows.length > 0 && (
          <div className="mat-list">
            {rows.slice(0, 30).map((m) => (
              <div className="mat-item" key={m.id}>
                <div><strong>{m.title}</strong><small>Subject {m.subject_id} · {m.file_name}</small></div>
                <Button size="sm" variant="secondary" className="mini" loading={opening === m.id} onClick={() => open(m)}>Open</Button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
