import Icon from '../ui/Icon.jsx';
import EmptyState from '../ui/EmptyState.jsx';
import { SkeletonRows } from '../ui/Skeleton.jsx';
import { subjectLabel } from '../../utils/format.js';
import './SubjectList.css';

/** "My subjects" card. Picking one calls onPick(subject). */
export default function SubjectList({ subjects, selectedId, onPick }) {
  return (
    <section className="card subj" aria-labelledby="subj-title">
      <h2 className="card-title" id="subj-title">My subjects</h2>
      {subjects.loading && <SkeletonRows rows={3} cols={1} />}
      {subjects.error && <p className="field-error" role="alert">{subjects.error.message}</p>}
      {!subjects.loading && !subjects.error && !(subjects.data || []).length && (
        <EmptyState compact icon="book" title="No subjects yet">Your teachers have not been assigned to your subjects.</EmptyState>
      )}
      <ul className="subj-list">
        {(subjects.data || []).map((s) => {
          const on = String(s.id) === String(selectedId);
          return (
            <li key={s.id}>
              <button type="button" className={`subj-item${on ? ' on' : ''}`} aria-pressed={on} onClick={() => onPick(s)}>
                <span className="subj-icon"><Icon name="book" size={18} /></span>
                <span className="subj-text">
                  <strong>{subjectLabel(s)}</strong>
                  <small className="muted">{s.staff_names ? `Staff: ${s.staff_names}` : 'Staff not assigned'}</small>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
