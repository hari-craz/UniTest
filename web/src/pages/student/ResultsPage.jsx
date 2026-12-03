import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import PageHeader from '../../components/layout/PageHeader.jsx';
import Button from '../../components/ui/Button.jsx';
import EmptyState from '../../components/ui/EmptyState.jsx';
import Lightbox from '../../components/ui/Lightbox.jsx';
import { ConfirmDialog } from '../../components/ui/Modal.jsx';
import { SkeletonCard } from '../../components/ui/Skeleton.jsx';
import { useToast } from '../../components/ui/Toast.jsx';
import ResultCard from '../../components/student/ResultCard.jsx';
import { useStudent } from '../../context/StudentContext.jsx';
import { studentApi } from '../../services/api.js';
import './StudentPages.css';

export default function ResultsPage() {
  const toast = useToast();
  const navigate = useNavigate();
  const { submissions, subjectLabelById, setEditing, editing } = useStudent();
  const [lightbox, setLightbox] = useState(null);
  const [toDelete, setToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const rows = submissions.data || [];

  const edit = (s) => {
    if (s.status !== 'pending') { toast.error('Only pending submissions can be edited'); return; }
    setEditing(s);
    navigate('/student');
  };

  const confirmDelete = async () => {
    setDeleting(true);
    try {
      await studentApi.deleteSubmission(toDelete.id);
      if (editing?.id === toDelete.id) setEditing(null);
      toast.success('Submission deleted');
      setToDelete(null);
      submissions.reload();
    } catch (err) {
      toast.error(err.message || 'Failed to delete submission');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <>
      <PageHeader
        title="My results"
        subtitle="Your submitted tests and teacher feedback."
        actions={<Button to="/student" icon="plus">New submission</Button>}
      />
      {submissions.loading && <div className="results"><SkeletonCard /><SkeletonCard /></div>}
      {submissions.error && <p className="field-error" role="alert">{submissions.error.message}</p>}
      {!submissions.loading && !rows.length && !submissions.error && (
        <div className="card">
          <EmptyState icon="upload" title="No submissions yet" action={<Button to="/student">Submit your first test</Button>}>
            Tests you upload appear here with marks and feedback once your teacher grades them.
          </EmptyState>
        </div>
      )}
      <div className="results">
        {rows.map((s) => (
          <ResultCard
            key={s.id}
            submission={s}
            subject={subjectLabelById.get(String(s.subjectId ?? s.subject))}
            onEdit={edit}
            onDelete={setToDelete}
            onOpenImage={(images, start) => setLightbox({ images, start: Math.max(0, start) })}
          />
        ))}
      </div>
      {lightbox && <Lightbox images={lightbox.images} start={lightbox.start} onClose={() => setLightbox(null)} />}
      <ConfirmDialog
        open={Boolean(toDelete)}
        title="Delete this submission?"
        message="This uploaded test will be removed. This cannot be undone."
        confirmLabel="Delete"
        danger
        loading={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setToDelete(null)}
      />
    </>
  );
}
