import { NavLink } from 'react-router-dom';
import Icon from '../ui/Icon.jsx';
import Logo from '../ui/Logo.jsx';
import ThemeToggle from '../ui/ThemeToggle.jsx';
import './Sidebar.css';

/** Left navigation for app pages (≥ 600px). On phones BottomTabBar takes over. */
export default function Sidebar({ items, orgName, user, roleLabel, onSignOut }) {
  return (
    <aside className="sidebar" aria-label="Sidebar">
      <div className="sidebar-top">
        <Logo to={null} />
        {orgName && <span className="sidebar-org" title={orgName}>{orgName}</span>}
      </div>
      <nav className="sidebar-nav" aria-label="Main">
        {items.map((i) => (
          <NavLink key={i.to} to={i.to} end={i.end} className="sidebar-link" title={i.label}>
            <Icon name={i.icon} size={20} />
            <span>{i.label}</span>
          </NavLink>
        ))}
      </nav>
      <div className="sidebar-foot">
        <div className="sidebar-user">
          <span className="avatar" aria-hidden="true">{(user?.name || '?').trim().charAt(0).toUpperCase()}</span>
          <span className="sidebar-user-text">
            <strong>{user?.name || 'Signed in'}</strong>
            <small className="muted">{roleLabel}</small>
          </span>
        </div>
        <div className="sidebar-actions">
          <ThemeToggle />
          <button type="button" className="icon-btn" aria-label="Sign out" title="Sign out" onClick={onSignOut}><Icon name="logout" /></button>
        </div>
      </div>
    </aside>
  );
}
