import { useEffect, useState } from 'react';
import Button from '../ui/Button.jsx';
import EmptyState from '../ui/EmptyState.jsx';
import FormField from '../ui/FormField.jsx';
import Modal from '../ui/Modal.jsx';
import StatusPill from '../ui/StatusPill.jsx';
import { SkeletonRows } from '../ui/Skeleton.jsx';
import { useToast } from '../ui/Toast.jsx';
import { useStudent } from '../../context/StudentContext.jsx';
import { useFetch } from '../../hooks/useFetch.js';
import { studentApi } from '../../services/api.js';
import { formatBytes, subjectLabel } from '../../utils/format.js';

function Async({ state, empty, children }) {
  if (state.loading) return <SkeletonRows rows={3} cols={1} />;
  if (state.error) return <p className="field-error" role="alert">{state.error.message}</p>;
  if (!(state.data || []).length) return empty;
  return typeof children === 'function' ? children(state.data) : children;
}

export function EmergencyPanel() {
  const { emergency } = useStudent();
  return (
    <Async state={emergency} empty={<EmptyState icon="shield" title="No emergency alerts">Important alerts from your institution will show up here.</EmptyState>}>
      {(rows) => (<div className="item-list">
        {rows.slice(0, 5).map((b, i) => (
          <div className="item alert" key={b.id ?? i} role="alert">
            <h4>{b.title || 'Emergency'}</h4>
            <p>{b.message}</p>
          </div>
        ))}
      </div>)}
    </Async>
  );
}

export function AnnouncementsPanel() {
  const toast = useToast();
  const { announcements } = useStudent();
  const [busyId, setBusyId] = useState(null);

  const markRead = async (id) => {
    setBusyId(id);
    try {
      await studentApi.markRead(id);
      announcements.reload();
    } catch (err) {
      toast.error(err.message || 'Failed to mark as read');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <Async state={announcements} empty={<EmptyState icon="message" title="No announcements yet">Messages from your teachers will appear here.</EmptyState>}>
      {(rows) => (<div className="item-list">
        {rows.slice(0, 40).map((a) => (
          <article className="item" key={a.id}>
            <div className="item-head">
              <h4>{a.title}</h4>
              <StatusPill tone={a.is_read ? 'success' : 'warning'}>{a.is_read ? 'Read' : 'Unread'}</StatusPill>
            </div>
            <p>{a.message}</p>
            {!a.is_read && (
              <div><Button variant="secondary" size="sm" icon="check" loading={busyId === a.id} onClick={() => markRead(a.id)}>Mark as read</Button></div>
            )}
          </article>
        ))}
      </div>)}
    </Async>
  );
}

export function QaPanel() {
  const toast = useToast();
  const { subjects, subjectLabelById } = useStudent();
  const threads = useFetch(({ signal }) => studentApi.threads(signal), []);
  const [subjectId, setSubjectId] = useState('');
  const [staffEmail, setStaffEmail] = useState('');
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(null); // { thread, messages | null }

  const subjectList = subjects.data || [];
  const subject = subjectList.find((s) => String(s.id) === subjectId);
  const staff = subject?.staff || [];

  useEffect(() => {
    if (!subjectId && subjectList.length) setSubjectId(String(subjectList[0].id));
  }, [subjectId, subjectList]);
  useEffect(() => { setStaffEmail(staff[0]?.email || ''); }, [subjectId]); // eslint-disable-line react-hooks/exhaustive-deps

  const create = async (e) => {
    e.preventDefault();
    setError('');
    if (!subjectId || !staffEmail || !title.trim() || !message.trim()) { setError('Select a subject and fill in staff, title and message.'); return; }
    setBusy(true);
    try {
      await studentApi.createThread({ subjectId: Number(subjectId), staffEmail, title: title.trim(), message: message.trim() });
      toast.success('Q&A thread created');
      setTitle(''); setMessage('');
      threads.reload();
    } catch (err) {
      setError(err.message || 'Failed to create thread');
    } finally {
      setBusy(false);
    }
  };

  const view = async (thread) => {
    setOpen({ thread, messages: null });
    try {
      setOpen({ thread, messages: await studentApi.threadMessages(thread.id) });
    } catch (err) {
      setOpen(null);
      toast.error(err.message || 'Failed to load thread messages');
    }
  };

  return (
    <div className="cols-2">
      <form className="card stack" onSubmit={create} noValidate>
        <h3 className="card-title">Ask a question</h3>
        <FormField as="select" label="Subject" value={subjectId} onChange={(e) => setSubjectId(e.target.value)}>
          {!subjectList.length && <option value="">No subjects available</option>}
          {subjectList.map((s) => <option key={s.id} value={String(s.id)}>{subjectLabel(s)}</option>)}
        </FormField>
        <FormField as="select" label="Staff" value={staffEmail} onChange={(e) => setStaffEmail(e.target.value)}>
          {!staff.length && <option value="">No mapped staff for this subject</option>}
          {staff.map((m) => <option key={m.email} value={m.email}>{m.email} - {m.full_name}</option>)}
        </FormField>
        <FormField label="Thread title" value={title} onChange={(e) => setTitle(e.target.value)} />
        <FormField as="textarea" label="Your question" rows={3} value={message} onChange={(e) => setMessage(e.target.value)} error={error} />
        <Button type="submit" loading={busy}>Create thread</Button>
      </form>

      <div className="stack">
        <h3 className="card-title">My Q&A threads</h3>
        <Async state={threads} empty={<EmptyState compact icon="message" title="No threads yet">Start one with the form.</EmptyState>}>
          {(rows) => (<div className="item-list">
            {rows.slice(0, 30).map((t) => {
              const subj = subjectLabelById.get(String(t.subject_id || ''));
              return (
                <article className="item" key={t.id}>
                  <div className="item-head">
                    <h4>{t.title}</h4>
                    <StatusPill tone={t.is_open ? 'warning' : 'success'}>{t.is_open ? 'Open' : 'Closed'}</StatusPill>
                  </div>
                  <p className="muted">Staff: {t.staff_email} · {subj ? subjectLabel(subj) : `Subject ${t.subject_id}`}</p>
                  <div><Button variant="secondary" size="sm" onClick={() => view(t)}>View messages</Button></div>
                </article>
              );
            })}
          </div>)}
        </Async>
      </div>

      <Modal open={Boolean(open)} onClose={() => setOpen(null)} title={open?.thread?.title || 'Thread'} size="md">
        {open && open.messages === null && <SkeletonRows rows={3} cols={1} />}
        {open?.messages && !open.messages.length && <p className="muted">No messages in this thread yet.</p>}
        <div className="item-list">
          {open?.messages?.map((m, i) => (
            <div className="item" key={m.id ?? i}>
              <strong className="muted" style={{ textTransform: 'capitalize' }}>{m.sender_role}</strong>
              <p>{m.message}</p>
            </div>
          ))}
        </div>
      </Modal>
    </div>
  );
}

export function MaterialsPanel() {
  const toast = useToast();
  const { subjects } = useStudent();
  const [subjectId, setSubjectId] = useState('');
  const [busyId, setBusyId] = useState(null);
  const subjectList = subjects.data || [];

  useEffect(() => {
    if (!subjectId && subjectList.length) setSubjectId(String(subjectList[0].id));
  }, [subjectId, subjectList]);

  const materials = useFetch(({ signal }) => studentApi.materials(subjectId, signal), [subjectId], { enabled: Boolean(subjectId) });

  const openMaterial = async (m) => {
    setBusyId(m.id);
    try {
      const res = await studentApi.materialFile(m.id);
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const win = window.open(url, '_blank', 'noopener');
      if (!win) { // popup blocked: fall back to a download
        const a = document.createElement('a');
        a.href = url;
        a.download = m.file_name || m.title || 'material';
        a.click();
      }
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (err) {
      toast.error(err.message || 'Failed to open material');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="stack" style={{ maxWidth: 720 }}>
      <FormField as="select" label="Subject" value={subjectId} onChange={(e) => setSubjectId(e.target.value)}>
        {!subjectList.length && <option value="">No subjects available</option>}
        {subjectList.map((s) => <option key={s.id} value={String(s.id)}>{subjectLabel(s)}</option>)}
      </FormField>
      {!subjectId ? <EmptyState compact icon="book" title="Select a subject" /> : (
        <Async state={materials} empty={<EmptyState icon="file" title="No materials yet">Your teacher has not shared any files for this subject.</EmptyState>}>
          {(rows) => (<div className="item-list">
            {rows.map((m) => (
              <article className="item" key={m.id}>
                <div className="item-head">
                  <h4>{m.title || m.file_name || 'Material'}</h4>
                  <StatusPill dot={false}>{formatBytes(m.size_bytes || 0)}</StatusPill>
                </div>
                <p className="muted">{m.file_name}</p>
                <div><Button variant="secondary" size="sm" icon="external" loading={busyId === m.id} onClick={() => openMaterial(m)}>Open material</Button></div>
              </article>
            ))}
          </div>)}
        </Async>
      )}
    </div>
  );
}
