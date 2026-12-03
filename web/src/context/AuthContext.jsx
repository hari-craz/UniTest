import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { ROLES, UNAUTHORIZED_EVENT, clearSession, readSession, writeSession } from '../services/api.js';

const AuthContext = createContext(null);

function readAll() {
  return Object.fromEntries(ROLES.map((r) => [r, readSession(r)]));
}

export function AuthProvider({ children }) {
  const [sessions, setSessions] = useState(readAll);

  const signIn = useCallback((role, data) => {
    // One signed-in role at a time, exactly like the original app.
    setSessions(() => {
      ROLES.filter((r) => r !== role).forEach(clearSession);
      const saved = writeSession(role, data);
      return { ...Object.fromEntries(ROLES.map((r) => [r, null])), [role]: saved };
    });
  }, []);

  const updateSession = useCallback((role, patch) => {
    setSessions((prev) => {
      if (!prev[role]) return prev;
      const saved = writeSession(role, { ...prev[role], ...patch });
      return { ...prev, [role]: saved };
    });
  }, []);

  const signOut = useCallback((role) => {
    if (role) clearSession(role); else ROLES.forEach(clearSession);
    setSessions(readAll());
  }, []);

  useEffect(() => {
    const onUnauthorized = () => setSessions(readAll());
    window.addEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
    return () => window.removeEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
  }, []);

  const value = useMemo(() => {
    const active = ROLES.find((r) => sessions[r]?.token) || null;
    return { sessions, active, signIn, signOut, updateSession };
  }, [sessions, signIn, signOut, updateSession]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}

/** Where each role lands after signing in. */
export const HOME_BY_ROLE = { student: '/student', staff: '/staff', admin: '/admin', platform: '/platform' };
