import Icon from '../ui/Icon.jsx';
import Button from '../ui/Button.jsx';
import StatusPill from '../ui/StatusPill.jsx';
import { formatDate, gradeLetter, isPdf, resolveFileUrl, subjectLabel } from '../../utils/format.js';
import './ResultCard.css';

const STATUS = {
  pending: { tone: 'warning', label: 'Pending' },
  graded: { tone: 'success', label: 'Graded' },
  review: { tone: 'neutral', label: 'Under review' },
};

export default function ResultCard({ submission: s, subject, onEdit, onDelete, onOpenImage }) {
  const status = STATUS[s.status] || STATUS.pending;
  const images = Array.isArray(s.images) ? s.images : [];
  const imageUrls = images.filter((u) => !isPdf(u)).map((u) => resolveFileUrl(u));
  const graded = s.status === 'graded' && s.marks !== null && s.marks !== undefined;
  const total = s.totalMarks || 100;
  const subjectText = subject ? subjectLabel(subject) : s.subject;

  return (
    <article className="rc card">
      <header className="rc-head">
        <div>
          <h3>{s.testTitle}</h3>
          <p className="muted">{subjectText}{s.classroom ? ` · ${s.classroom}` : ''} · Submitted {formatDate(s.submittedAt)}</p>
        </div>
        <StatusPill tone={status.tone}>{status.label}</StatusPill>
      </header>

      {graded && (
        <div className="rc-marks">
          <span className="rc-score">{s.marks}<small>/{total}</small></span>
          <div>
            <strong>Grade {gradeLetter(s.marks, total)}</strong>
            <p className="muted">{Math.round((s.marks / total) * 100)}%</p>
          </div>
        </div>
      )}

      {s.feedback && (
        <div className="rc-feedback">
          <strong>Teacher feedback</strong>
          <p>{s.feedback}</p>
        </div>
      )}

      {images.length > 0 && (
        <ul className="rc-thumbs" aria-label="Submitted files">
          {images.map((src, i) => {
            const url = resolveFileUrl(src);
            return (
              <li key={`${src}-${i}`}>
                {isPdf(src) ? (
                  <a className="rc-thumb doc" href={url} target="_blank" rel="noopener noreferrer" aria-label={`Open PDF ${i + 1}`}><Icon name="file" size={26} /><span>PDF</span></a>
                ) : (
                  <button type="button" className="rc-thumb" onClick={() => onOpenImage(imageUrls, imageUrls.indexOf(url))} aria-label={`View answer sheet ${i + 1}`}>
                    <img src={url} alt="" loading="lazy" />
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {s.status === 'pending' && (
        <div className="row">
          <Button variant="secondary" size="sm" icon="edit" onClick={() => onEdit(s)}>Edit submission</Button>
          <Button variant="danger" size="sm" icon="trash" onClick={() => onDelete(s)}>Delete</Button>
        </div>
      )}
    </article>
  );
}
