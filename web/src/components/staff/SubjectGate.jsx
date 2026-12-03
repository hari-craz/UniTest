import EmptyState from '../ui/EmptyState.jsx';
import { SkeletonCard } from '../ui/Skeleton.jsx';
import { useStaff } from '../../context/StaffContext.jsx';

/** Wrap staff pages: shows a skeleton while subjects load and an empty state when none are assigned. */
export default function SubjectGate({ children }) {
  const { subjects, hasSubject } = useStaff();
  if (subjects.loading) return <SkeletonCard />;
  if (subjects.error) return <p className="field-error" role="alert">{subjects.error.message}</p>;
  if (!hasSubject) {
    return (
      <div className="card">
        <EmptyState icon="book" title="No subjects assigned">
          An administrator needs to assign you to a subject before you can see students and submissions.
        </EmptyState>
      </div>
    );
  }
  return children;
}
