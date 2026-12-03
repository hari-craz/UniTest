import { useEffect } from 'react';
import { Outlet } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.jsx';
import { authApi } from '../../services/api.js';

/** Refreshes the admin's permissions and organization from the server once per visit. */
export default function AdminScope() {
  const { updateSession } = useAuth();
  useEffect(() => {
    let live = true;
    authApi.me('admin').then((me) => {
      if (!live || !me) return;
      updateSession('admin', { permissions: me.permissions || [], org: me.org, roleKey: me.roleKey });
    }).catch(() => { /* keep the permissions cached at login */ });
    return () => { live = false; };
  }, [updateSession]);
  return <Outlet />;
}
