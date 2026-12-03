import Icon from './Icon.jsx';
import './EmptyState.css';

export default function EmptyState({ icon = 'layers', title, children, action, compact = false }) {
  return (
    <div className={`empty${compact ? ' compact' : ''}`}>
      <span className="empty-icon"><Icon name={icon} size={24} /></span>
      <h3>{title}</h3>
      {children && <p className="muted">{children}</p>}
      {action}
    </div>
  );
}
