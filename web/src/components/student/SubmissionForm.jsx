import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import FormField from '../ui/FormField.jsx';
import FileDropZone from '../ui/FileDropZone.jsx';
import Lightbox from '../ui/Lightbox.jsx';
import Modal from '../ui/Modal.jsx';
import Button from '../ui/Button.jsx';
import Icon from '../ui/Icon.jsx';
import { useToast } from '../ui/Toast.jsx';
import { useStudent } from '../../context/StudentContext.jsx';
import { studentApi } from '../../services/api.js';
import { formatSpeed, isPdf, makeSubmissionId, resolveFileUrl, subjectLabel } from '../../utils/format.js';
import './SubmissionForm.css';

const MAX_FILES = 20;
const MAX_TOTAL_BYTES = 150 * 1024 * 1024;
const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif', 'application/pdf'];

function PreviewTile({ file, existingUrl, onRemove, onOpen }) {
  const isImage = file ? file.type.startsWith('image/') : !isPdf(existingUrl);
  const [url, setUrl] = useState(null);
  // Create the object URL inside the effect so StrictMode's mount/unmount/mount cycle
  // revokes one URL and then makes a fresh one.
  useEffect(() => {
    if (!file || !isImage) return undefined;
    const u = URL.createObjectURL(file);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [file, isImage]);
  const src = file ? url : resolveFileUrl(existingUrl);
  const name = file ? file.name : 'Saved file';

  return (
    <li className="pv">
      <button type="button" className="pv-open" onClick={() => onOpen?.(src)} disabled={!isImage} aria-label={isImage ? `Preview ${name}` : name}>
        {isImage && src ? <img src={src} alt="" loading="lazy" /> : <span className="pv-doc"><Icon name="file" size={28} /></span>}
      </button>
      <span className="pv-name" title={name}>{existingUrl ? 'Saved' : name}</span>
      <button type="button" className="pv-x" aria-label={`Remove ${name}`} onClick={onRemove}><Icon name="close" size={16} /></button>
    </li>
  );
}

export default function SubmissionForm() {
  const toast = useToast();
  const navigate = useNavigate();
  const { session, subjects, submissions, editing, setEditing } = useStudent();
  const subjectRef = useRef(null);

  const [subjectId, setSubjectId] = useState('');
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [files, setFiles] = useState([]);
  const [existing, setExisting] = useState([]);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(null); // { percent, speed } while uploading
  const [done, setDone] = useState(false);
  const [lightbox, setLightbox] = useState(null);

  // Load a submission into the form when "Edit" was chosen on the results page.
  useEffect(() => {
    if (!editing) return;
    setSubjectId(String(editing.subjectId ?? editing.subject ?? ''));
    setTitle(editing.testTitle || '');
    setNotes(editing.notes || '');
    setExisting(Array.isArray(editing.images) ? [...editing.images] : []);
    setFiles([]);
    setErrors({});
  }, [editing]);

  const reset = () => {
    setSubjectId(''); setTitle(''); setNotes(''); setFiles([]); setExisting([]); setErrors({});
    setEditing(null);
  };

  const addFiles = (incoming) => {
    const next = [...files];
    for (const f of incoming) {
      const name = f.name.toLowerCase();
      if (!ALLOWED_TYPES.includes(f.type) && !name.endsWith('.heic') && !name.endsWith('.pdf')) {
        toast.error('Only images and PDFs are allowed');
        continue;
      }
      if (next.length + existing.length >= MAX_FILES) {
        toast.error(`Maximum ${MAX_FILES} files allowed`);
        break;
      }
      next.push(f);
    }
    setFiles(next);
    setErrors((e) => ({ ...e, files: undefined }));
  };

  const submit = async (e) => {
    e.preventDefault();
    const errs = {};
    if (!subjectId) errs.subject = 'Please select a subject';
    if (!title.trim()) errs.title = 'Please enter the test title';
    if (files.length + existing.length === 0) errs.files = 'Please keep at least one file';
    const total = files.reduce((n, f) => n + f.size, 0);
    if (total > MAX_TOTAL_BYTES) errs.files = `Total size ${(total / 1048576).toFixed(1)} MB exceeds the 150 MB limit`;
    setErrors(errs);
    if (Object.keys(errs).length) {
      if (errs.subject) subjectRef.current?.focus();
      return;
    }

    setBusy(true);
    setProgress({ percent: 0, speed: 0 });
    try {
      let images = [...existing];
      if (files.length) {
        const uploaded = await studentApi.uploadFiles(files.slice(0, MAX_FILES), (percent, speed) => setProgress({ percent, speed }), subjectId);
        images = images.concat(uploaded);
      }
      setProgress({ percent: 100, speed: 0 });
      if (!images.length) throw new Error('Upload succeeded but no image URLs returned');

      if (editing) {
        await studentApi.updateSubmission(editing.id, { testTitle: title.trim(), notes, images, fileCount: images.length });
        toast.success('Submission updated');
      } else {
        await studentApi.createSubmission({
          id: makeSubmissionId(),
          studentName: session.name,
          rollNumber: session.regNo,
          subjectId: /^\d+$/.test(subjectId) ? Number(subjectId) : null,
          subject: subjectId,
          classroom: '',
          testTitle: title.trim(),
          notes,
          images,
          fileCount: images.length,
          status: 'pending', marks: null, totalMarks: null, feedback: '',
          submittedAt: new Date().toISOString(), gradedAt: null,
        });
        setDone(true);
      }
      reset();
      submissions.reload();
    } catch (err) {
      const msg = String(err.message || 'Unknown error');
      if (/assigned to this subject/.test(msg)) toast.error('You are not assigned to this subject. Please contact your teacher.');
      else if (err.status === 403) toast.error('Access forbidden. Check your subject assignment.');
      else toast.error(`Upload failed: ${msg}`.slice(0, 140));
    } finally {
      setBusy(false);
      setTimeout(() => setProgress(null), 800);
    }
  };

  const subjectList = subjects.data || [];

  return (
    <form className="card sf" onSubmit={submit} noValidate>
      <div className="sf-head">
        <h2 className="card-title">{editing ? 'Edit your submission' : 'Submit your test'}</h2>
        <p className="muted">{editing ? 'Update the title, notes or files. Only pending submissions can be edited.' : 'Photograph your answer sheet and upload it here.'}</p>
      </div>

      <div className="form-grid">
        <FormField label="Full name" value={session.name || ''} readOnly />
        <FormField label="Register number" value={session.regNo} readOnly />
      </div>

      <FormField
        as="select"
        label="Subject *"
        ref={subjectRef}
        value={subjectId}
        onChange={(e) => { setSubjectId(e.target.value); setErrors((x) => ({ ...x, subject: undefined })); }}
        error={errors.subject}
        disabled={Boolean(editing)}
      >
        <option value="">{subjects.loading ? 'Loading subjects…' : subjectList.length ? 'Select subject' : 'No subjects available'}</option>
        {subjectList.map((s) => (
          <option key={s.id} value={String(s.id)}>{subjectLabel(s)}{s.staff_names ? ` · Staff: ${s.staff_names}` : ''}</option>
        ))}
      </FormField>

      <FormField
        label="Test title / chapter *"
        value={title}
        onChange={(e) => { setTitle(e.target.value); setErrors((x) => ({ ...x, title: undefined })); }}
        error={errors.title}
        placeholder="e.g. Chapter 5 – Equilibrium"
      />

      <div className="field">
        <span className="label">Answer sheet photos *</span>
        <FileDropZone
          onFiles={addFiles}
          accept="image/*,.pdf"
          title="Drag and drop your photos here"
          formats="JPG · PNG · HEIC · WebP · PDF · up to 20 files"
          error={errors.files}
          disabled={busy}
        />
      </div>

      {(existing.length > 0 || files.length > 0) && (
        <ul className="pv-grid" aria-label="Selected files">
          {existing.map((url, i) => (
            <PreviewTile key={`e-${url}-${i}`} existingUrl={url} onOpen={(src) => setLightbox({ images: [src], start: 0 })} onRemove={() => setExisting((l) => l.filter((_, n) => n !== i))} />
          ))}
          {files.map((f, i) => (
            <PreviewTile key={`f-${f.name}-${f.size}-${i}`} file={f} onOpen={(src) => setLightbox({ images: [src], start: 0 })} onRemove={() => setFiles((l) => l.filter((_, n) => n !== i))} />
          ))}
        </ul>
      )}

      <FormField as="textarea" label="Additional notes (optional)" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Any message for your teacher…" rows={3} />

      {progress && (
        <div className="up" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress.percent)} aria-label="Upload progress">
          <div className="up-head"><span>{Math.round(progress.percent)}%</span><span className="muted">{progress.percent >= 100 ? 'Done' : formatSpeed(progress.speed)}</span></div>
          <div className="up-track"><div className="up-fill" style={{ width: `${progress.percent}%` }} /></div>
        </div>
      )}

      <div className="row">
        <Button type="submit" size="lg" icon="upload" loading={busy}>{editing ? 'Update test' : 'Submit test'}</Button>
        {editing && <Button variant="ghost" size="lg" onClick={reset} disabled={busy}>Cancel edit</Button>}
      </div>

      <Modal
        open={done}
        onClose={() => setDone(false)}
        title="Submitted successfully"
        size="sm"
        footer={(
          <>
            <Button variant="ghost" onClick={() => setDone(false)}>Done</Button>
            <Button onClick={() => { setDone(false); navigate('/student/results'); }}>View results</Button>
          </>
        )}
      >
        <p className="muted">Your test has been uploaded. Your teacher will review it soon.</p>
      </Modal>
      {lightbox && <Lightbox images={lightbox.images} start={lightbox.start} onClose={() => setLightbox(null)} />}
    </form>
  );
}
