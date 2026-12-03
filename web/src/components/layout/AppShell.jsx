import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { Outlet, useNavigate } from 'react-router-dom';
import Sidebar from './Sidebar.jsx';
import BottomTabBar from './BottomTabBar.jsx';
import Modal from '../ui/Modal.jsx';
import Icon from '../ui/Icon.jsx';
import Logo from '../ui/Logo.jsx';
import ThemeToggle from '../ui/ThemeToggle.jsx';
import { IconButton } from '../ui/Button.jsx';
import { PaletteTrigger } from '../ui/CommandPalette.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { NAV, ROLE_LABEL } from '../../data/navigation.js';
import './AppShell.css';

const ShellContext = createContext({ setBell: () => {}, can: () => true, org: null });
export const useShell = () => useContext(ShellContext);

/** Helper so pages can read permissions without importing auth directly. */
export function permits(permissions, perm) {
  if (!perm) return true;
  const set = permissions instanceof Set ? permissions : new Set(permissions || []);
  return String(perm).split(/\s+/).filter(Boolean).some((p) => set.has(p));
}

/**
 * Shared frame for every signed-in area: sidebar, top bar (search, bell, theme),
 * bottom tab bar on phones, and a "More" sheet for the remaining destinations.
 */
export default function AppShell({ role }) {
  const { sessions, signOut } = useAuth();
  const navigate = useNavigate();
  const session = sessions[role];
  const [bell, setBellState] = useState(null);
  const [moreOpen, setMoreOpen] = useState(false);

  const permissions = useMemo(() => new Set(session?.permissions || []), [session?.permissions]);
  const items = useMemo(
    () => NAV[role].items.filter((i) => role !== 'admin' || permits(permissions, i.perm)),
    [role, permissions],
  );
  const tabs = NAV[role].tabs.map((to) => items.find((i) => i.to === to)).filter(Boolean);
  const overflow = items.filter((i) => !tabs.includes(i));

  const setBell = useCallback((b) => setBellState(b), []);
  const ctx = useMemo(() => ({ setBell, can: (p) => permits(permissions, p), org: session?.org || null, session }), [setBell, permissions, session]);

  const out = () => { signOut(); navigate(role === 'platform' ? '/platform/login' : '/login', { replace: true }); };

  return (
    <ShellContext.Provider value={ctx}>
      <a href="#main" className="skip-link">Skip to content</a>
      <div className="app">
        <Sidebar items={items} orgName={session?.org?.name} user={session} roleLabel={session?.role || ROLE_LABEL[role]} onSignOut={out} />
        <div className="app-main">
          <div className="topbar">
            <span className="topbar-logo"><Logo to={null} /></span>
            <div className="spacer" />
            <PaletteTrigger />
            {bell && <IconButton icon="bell" label={bell.label || 'Notifications'} badge={bell.count} onClick={bell.onClick} />}
            <span className="topbar-theme"><ThemeToggle /></span>
          </div>
          <main id="main" className="app-content" tabIndex={-1}>
            <Outlet />
          </main>
        </div>
        <BottomTabBar items={tabs} onMore={() => setMoreOpen(true)} moreOpen={moreOpen} />
      </div>
      <Modal open={moreOpen} onClose={() => setMoreOpen(false)} title="More" sheet size="sm">
        <div className="more-list">
          {overflow.map((i) => (
            <button key={i.to} type="button" className="more-item" onClick={() => { setMoreOpen(false); navigate(i.to); }}>
              <Icon name={i.icon} size={20} /><span>{i.label}</span><Icon name="chevronRight" size={18} />
            </button>
          ))}
          <div className="more-item static">
            <Icon name="sun" size={20} /><span>Theme</span><ThemeToggle />
          </div>
          <button type="button" className="more-item danger" onClick={out}>
            <Icon name="logout" size={20} /><span>Sign out</span>
          </button>
        </div>
      </Modal>
    </ShellContext.Provider>
  );
}
