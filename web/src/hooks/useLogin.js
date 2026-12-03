import { useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { HOME_BY_ROLE, useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../components/ui/Toast.jsx';
import { authApi, remember } from '../services/api.js';

const isAdminPayload = (p) => {
  const role = String(p?.staff?.role || '').toLowerCase();
  return Boolean(p.isAdmin) || /super\s*admin/.test(role) || role === 'superadmin';
};

/**
 * Shared sign-in flows for every login page. Each function either completes the
 * sign-in (session saved, toast, redirect) or throws the API error to the caller.
 */
export function useLogin() {
  const { signIn } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();

  const finishStudent = useCallback(({ regNo, token, name }) => {
    signIn('student', { regNo, name: name || regNo, token });
    toast.success(`Welcome, ${name || regNo}`);
    navigate(HOME_BY_ROLE.student, { replace: true });
  }, [signIn, toast, navigate]);

  /** Returns { mustChangePassword: true, pending } when a first-login password change is required. */
  const studentLogin = useCallback(async (rawReg, password, orgSlug) => {
    const regNo = rawReg.trim().toUpperCase();
    const payload = await authApi.studentLogin(regNo, password, orgSlug);
    const info = { regNo, token: payload.token, name: payload?.student?.name || regNo };
    remember.set('unitest_org', payload?.org?.slug || orgSlug);
    if (payload.mustChangePassword) return { mustChangePassword: true, pending: info };
    finishStudent(info);
    return { mustChangePassword: false };
  }, [finishStudent]);

  /** mode: 'auto' routes admins to /admin (unified page) · 'staff' always /staff · 'admin' requires admin rights */
  const staffLogin = useCallback(async (email, password, mode = 'auto') => {
    const payload = await authApi.staffLogin(email.trim().toLowerCase(), password);
    const base = {
      email: payload.staff.email,
      name: payload.staff.name,
      role: payload.staff.role,
      roleKey: payload.staff.roleKey,
      permissions: payload.permissions || [],
      org: payload.org || null,
      token: payload.token,
    };
    const admin = isAdminPayload(payload) || (mode === 'admin' && /admin/i.test(String(payload.staff.role || '')));
    if (mode === 'admin' && !admin) {
      const err = new Error('This account is not authorized for super admin access');
      err.code = 'NOT_ADMIN';
      throw err;
    }
    if (mode !== 'staff' && admin) {
      signIn('admin', base);
      toast.success(`Welcome, ${payload.staff.name}`);
      navigate(HOME_BY_ROLE.admin, { replace: true });
      return 'admin';
    }
    signIn('staff', base);
    toast.success(`Welcome, ${payload.staff.name}`);
    navigate(HOME_BY_ROLE.staff, { replace: true });
    return 'staff';
  }, [signIn, toast, navigate]);

  return { studentLogin, finishStudent, staffLogin };
}
