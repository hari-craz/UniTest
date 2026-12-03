import { Link } from 'react-router-dom';
import './Logo.css';

export function LogoMark({ size = 32 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" focusable="false">
      <rect width="32" height="32" rx="9" fill="var(--accent)" />
      <path d="M9 9v8a7 7 0 0 0 14 0V9" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

export default function Logo({ to = '/landing', compact = false, onDark = false, label }) {
  const inner = (
    <>
      <LogoMark />
      {!compact && <span className="logo-word">{label || 'UniTest'}</span>}
    </>
  );
  const cls = `logo${onDark ? ' on-dark' : ''}`;
  return to ? <Link to={to} className={cls} aria-label="UniTest home">{inner}</Link> : <span className={cls}>{inner}</span>;
}
