import { useEffect, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import PageHeader from '../../components/layout/PageHeader.jsx';
import Button from '../../components/ui/Button.jsx';
import EmptyState from '../../components/ui/EmptyState.jsx';
import FormField from '../../components/ui/FormField.jsx';
import Icon from '../../components/ui/Icon.jsx';
import Lightbox from '../../components/ui/Lightbox.jsx';
import { SkeletonCard } from '../../components/ui/Skeleton.jsx';
import { useToast } from '../../components/ui/Toast.jsx';
import { SubmissionStatus } from '../../components/staff/bits.jsx';
import { useStaff } from '../../context/StaffContext.jsx';
import { useFetch } from '../../hooks/useFetch.js';
import { staffApi } from '../../services/api.js';
import { formatDateTime, isPdf, resolveFileUrl } from '../../utils/format.js';
import '../student/StudentPages.css';
import '../../components/staff/staff.css';

export default function GradePage() {
  const { id } = useParams();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const { submissions } = useStaff();
  const sub = useFetch(({ signal }) => staffApi.submission(id, signal), [id]);
  const [form, setForm] = useState({ marks: '', totalMarks: '', status: 'pending', feedback: '' });
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [lightbox, setLightbox] = useState(null);

  const s = sub.data;
  useEffect(() => {
    if (!s) return;
    setForm({
      marks: s.marks === null || s.marks === undefined ? '' : String(s.marks),
      totalMarks: s.totalMarks ? String(s.totalMarks) : '100',
      status: s.status || 'pending',
      feedback: s.feedback || '',
    });
  }, [s]);

  const back = () => (location.key !== 'default' ? navigate(-1) : navigate('/staff/tracker'));
  const set = (k) => (e) => { setForm((f) => ({ ...f, [k]: e.target.value })); setErrors((x) => ({ ...x, [k]: '' })); };

  const save = async (e) => {
    e.preventDefault();
    const errs = {};
    const marks = form.marks.trim();
    const total = form.totalMarks.trim();
    if (form.status === 'graded') {
      if (!marks) errs.marks = 'Enter the marks for a graded submission';
      if (!total) errs.totalMarks = 'Enter the total marks';
    }
    if (marks && (!Number.isFinite(Number(marks)) || Number(marks) < 0)) errs.marks = 'Enter a valid number';
    if (total && (!Number.isFinite(Number(total)) || Number(total) <= 0)) errs.totalMarks = 'Enter a valid number';
    if (marks && total && !errs.marks && !errs.totalMarks && Number(marks) > Number(total)) errs.marks = 'Marks cannot exceed the total';
    setErrors(errs);
    if (Object.keys(errs).length) return;

    const updates = { marks: marks || null, totalMarks: total || null, status: form.status, feedback: form.feedback.trim() };
    if (form.status === 'graded' && !s?.gradedAt) updates.gradedAt = new Date().toISOString();
    setSaving(true);
    try {
      await staffApi.updateSubmission(id, updates);
      toast.success('Grade saved');
      submissions.reload();
      back();
    } catch (err) {
      toast.error(err.message || 'Failed to save grade');
      setSaving(false);
    }
  };

  const files = Array.isArray(s?.images) ? s.images : [];
  const imageUrls = files.filter((u) => !isPdf(u)).map((u) => resolveFileUrl(u, 'staff'));

  return (
    <>
      <PageHeader
        title="Grade submission"
        subtitle={s ? `${s.studentName} · ${s.testTitle}` : 'Loading submission…'}
        actions={<Button variant="secondary" icon="arrowLeft" onClick={back}>Back</Button>}
      />
      {sub.loading && <SkeletonCard lines={5} />}
      {sub.error && (
        <div className="card">
          <EmptyState icon="alert" title="Submission not found" action={<Button to="/staff/tracker">Back to tracker</Button>}>
            {sub.error.message || 'It may have been deleted.'}
          </EmptyState>
        </div>
      )}
      {s && (
        <div className="grade-layout">
          <section className="card" style={{ padding: 20 }} aria-labelledby="sheets-h">
            <div className="item-head">
              <h2 id="sheets-h" className="card-title">Answer sheets</h2>
              <span className="muted">{files.length ? `${files.length} file${files.length > 1 ? 's' : ''}` : 'No files'}</span>
            </div>
            {!files.length && <EmptyState compact icon="image" title="No photos submitted">The student did not attach any files to this test.</EmptyState>}
            <div className="sheet-grid">
              {files.map((src, i) => {
                const url = resolveFileUrl(src, 'staff');
                return isPdf(src) ? (
                  <a key={`${src}-${i}`} className="sheet doc" href={url} target="_blank" rel="noopener noreferrer" aria-label={`Open PDF ${i + 1}`}>
                    <Icon name="file" size={28} /><span>PDF {i + 1}</span>
                  </a>
                ) : (
                  <button key={`${src}-${i}`} type="button" className="sheet" aria-label={`View answer sheet ${i + 1}`} onClick={() => setLightbox(imageUrls.indexOf(url))}>
                    <img src={url} alt="" loading="lazy" />
                  </button>
                );
              })}
            </div>
          </section>

          <form className="card grade-form" style={{ padding: 20, display: 'grid', gap: 16 }} onSubmit={save} noValidate>
            <dl className="kv">
              <div><dt>Student</dt><dd>{s.studentName}</dd></div>
              <div><dt>Roll no.</dt><dd>{s.rollNumber}</dd></div>
              <div><dt>Test</dt><dd>{s.testTitle}</dd></div>
              <div><dt>Submitted</dt><dd>{formatDateTime(s.submittedAt)}</dd></div>
            </dl>
            <div className="item-head"><h2 className="card-title" style={{ margin: 0 }}>Evaluation</h2><SubmissionStatus status={form.status} /></div>
            <div className="pair">
              <FormField label="Marks obtained" inputMode="decimal" placeholder="e.g. 85" value={form.marks} onChange={set('marks')} error={errors.marks} />
              <FormField label="Total marks" inputMode="decimal" placeholder="e.g. 100" value={form.totalMarks} onChange={set('totalMarks')} error={errors.totalMarks} />
            </div>
            <FormField as="select" label="Status" value={form.status} onChange={set('status')}>
              <option value="pending">Pending</option>
              <option value="review">Under review</option>
              <option value="graded">Graded</option>
            </FormField>
            <FormField as="textarea" rows={5} label="Feedback for the student" placeholder="What went well, and what to work on next." value={form.feedback} onChange={set('feedback')} />
            <Button type="submit" block loading={saving} icon="check">Save grade</Button>
          </form>
        </div>
      )}
      {lightbox !== null && imageUrls.length > 0 && <Lightbox images={imageUrls} start={Math.max(0, lightbox)} onClose={() => setLightbox(null)} />}
    </>
  );
}
