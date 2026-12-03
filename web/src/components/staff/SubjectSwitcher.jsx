import { useStaff } from '../../context/StaffContext.jsx';
import { subjectLabel } from '../../utils/format.js';
import { IconButton } from '../ui/Button.jsx';
import './staff.css';

/** Subject picker + refresh, shown in the header of every staff page. */
export default function SubjectSwitcher() {
  const { subjectList, subjectId, setSubjectId, reloadAll, submissions, subjects } = useStaff();
  const busy = submissions.refreshing || subjects.refreshing;
  return (
    <div className="subject-switch">
      <select
        className="select"
        aria-label="Subject"
        value={subjectId || ''}
        disabled={!subjectList.length}
        onChange={(e) => setSubjectId(e.target.value)}
      >
        {!subjectList.length && <option value="">No subjects</option>}
        {subjectList.map((s) => <option key={s.id} value={s.id}>{subjectLabel(s)}</option>)}
      </select>
      <IconButton icon="refresh" label="Refresh data" onClick={reloadAll} className={busy ? 'spin' : ''} />
    </div>
  );
}
