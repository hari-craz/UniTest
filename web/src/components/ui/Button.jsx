import { Link } from 'react-router-dom';
import Icon from './Icon.jsx';
import './Button.css';

/**
 * <Button variant="primary|secondary|ghost|danger" size="sm|md|lg" loading icon="plus" to="/x" />
 * Renders <a>/<Link> when `href`/`to` is given, otherwise a real <button>.
 */
export default function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  icon,
  iconRight,
  block = false,
  to,
  href,
  className = '',
  children,
  disabled,
  type = 'button',
  ...rest
}) {
  const cls = `btn btn-${variant} btn-${size}${block ? ' btn-block' : ''}${loading ? ' is-loading' : ''} ${className}`.trim();
  const content = (
    <>
      {loading ? <span className="btn-spinner" aria-hidden="true" /> : icon && <Icon name={icon} size={18} />}
      {children && <span>{children}</span>}
      {iconRight && !loading && <Icon name={iconRight} size={18} />}
    </>
  );
  if (to) return <Link to={to} className={cls} {...rest}>{content}</Link>;
  if (href) return <a href={href} className={cls} {...rest}>{content}</a>;
  return (
    <button type={type} className={cls} disabled={disabled || loading} aria-busy={loading || undefined} {...rest}>
      {content}
    </button>
  );
}

/** Square icon-only button. `label` is required for accessibility. */
export function IconButton({ icon, label, size = 20, className = '', badge, ...rest }) {
  return (
    <button type="button" className={`icon-btn ${className}`.trim()} aria-label={label} title={label} {...rest}>
      <Icon name={icon} size={size} />
      {badge ? <span className="icon-btn-badge" aria-hidden="true">{badge > 99 ? '99+' : badge}</span> : null}
    </button>
  );
}
