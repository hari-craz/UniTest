import { useEffect, useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { HOME_BY_ROLE, useAuth } from '../context/AuthContext.jsx';
import { authApi } from '../services/api.js';
import PageFallback from './ui/PageFallback.jsx';

/** Renders children only for a signed-in `role`; otherwise sends the visitor to sign in. */
export function RequireRole({ role, children }) {
  const { sessions } = useAuth();
  const location = useLocation();
  if (!sessions[role]?.token) {
    const to = role === 'platform' ? '/platform/login' : '/login';
    return <Navigate to={to} replace state={{ from: location.pathname }} />;
  }
  return children;
}

/**
 * For public sign-in pages: if a stored session is still valid, go straight to
 * that role's home (same probe the old login page ran); an expired one is cleared.
 */
export function RedirectIfSignedIn({ roles = ['student', 'staff', 'admin'], children }) {
  const { sessions, signOut } = useAuth();
  const role = roles.find((r) => sessions[r]?.token);
  const [status, setStatus] = useState(role ? 'checking' : 'none');

  useEffect(() => {
    if (!role) { setStatus('none'); return undefined; }
    const probe = authApi.probe[role];
    if (!probe) { setStatus('valid'); return undefined; }
    let live = true;
    probe(sessions[role])
      .then(() => live && setStatus('valid'))
      .catch((err) => {
        if (!live) return;
        if (err?.status === 401 || err?.status === 403) signOut(role);
        setStatus('none');
      });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [role]);

  if (status === 'checking') return <PageFallback />;
  if (status === 'valid' && role) return <Navigate to={HOME_BY_ROLE[role]} replace />;
  return children;
}

const SPLASH_KEY = 'chemtest_prelogin_ok';
export function markSplashSeen() {
  try { sessionStorage.setItem(SPLASH_KEY, '1'); } catch { /* ignore */ }
}

/** Sign-in pages show the splash once per browser tab, like the original gate. */
export function RequireSplash({ children }) {
  let seen = false;
  try { seen = sessionStorage.getItem(SPLASH_KEY) === '1'; } catch { seen = true; }
  if (!seen) return <Navigate to="/" replace />;
  return children;
}
