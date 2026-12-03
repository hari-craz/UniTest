'use strict';

const { runInTenant, runAsSystem } = require('../lib/tenant');
const { loadStaffPermissions } = require('../lib/rbac');

/**
 * Auth middleware factory.
 *
 * Session roles:
 *   'student'  – belongs to one org
 *   'staff'    – belongs to one org, permissions come from RBAC (`can()`)
 *   'platform' – SaaS operator, no org, runs in system context
 *
 * `requireAuth` authenticates AND binds the request to the session's tenant, so
 * every later `pool.query` in the handler is confined to that organization.
 */
function createAuthMiddleware({ sessionManager, pool, orgService }) {
  const { getSessionFromRequest } = sessionManager;

  async function authenticate(req, res, allowedRoles) {
    const session = await getSessionFromRequest(req);
    if (!session) {
      res.status(401).json({ error: 'Unauthorized' });
      return null;
    }
    if (allowedRoles.length && !allowedRoles.includes(session.role)) {
      res.status(403).json({ error: 'Forbidden' });
      return null;
    }
    if (session.role !== 'platform') {
      if (!session.orgId) {
        res.status(401).json({ error: 'Session expired. Please sign in again.' });
        return null;
      }
      if (!(await orgService.isActive(session.orgId))) {
        res.status(403).json({ error: 'This organization is suspended', code: 'ORG_SUSPENDED' });
        return null;
      }
    }
    req.auth = session;
    return session;
  }

  function bindContext(session, next) {
    if (session.role === 'platform') return runAsSystem(next);
    return runInTenant(session.orgId, next);
  }

  /** Lazily load + memoize this request's effective permission set. */
  function attachPermissionHelpers(req) {
    let cached = null;
    req.permissions = async () => {
      if (!cached) {
        cached = req.auth?.role === 'staff' ? await loadStaffPermissions(pool, req.auth) : new Set();
      }
      return cached;
    };
    req.can = async (permission) => (await req.permissions()).has(permission);
  }

  function requireAuth(roles) {
    const allowedRoles = Array.isArray(roles) ? roles : [roles];
    return async (req, res, next) => {
      try {
        const session = await authenticate(req, res, allowedRoles);
        if (!session) return;
        attachPermissionHelpers(req);
        bindContext(session, next);
      } catch (err) {
        next(err);
      }
    };
  }

  /**
   * Staff-only route guarded by one or more permissions. All listed
   * permissions are required (use `requireAnyPermission` for "any of").
   */
  function requirePermission(...permissions) {
    return async (req, res, next) => {
      try {
        const session = await authenticate(req, res, ['staff']);
        if (!session) return;
        attachPermissionHelpers(req);
        await runInTenant(session.orgId, async () => {
          const granted = await req.permissions();
          const missing = permissions.filter((p) => !granted.has(p));
          if (missing.length) {
            return res.status(403).json({ error: 'Forbidden', code: 'MISSING_PERMISSION', missing });
          }
          return bindContext(session, next);
        });
      } catch (err) {
        next(err);
      }
    };
  }

  /** SaaS operators only (runs in system context). */
  async function requirePlatformAdmin(req, res, next) {
    try {
      const session = await authenticate(req, res, ['platform']);
      if (!session) return;
      const stillActive = await runAsSystem(async () => {
        const r = await pool.query('SELECT 1 FROM platform_admins WHERE email = $1 AND is_active = TRUE', [session.email]);
        return r.rows.length > 0;
      });
      if (!stillActive) return res.status(401).json({ error: 'Unauthorized' });
      attachPermissionHelpers(req);
      bindContext(session, next);
    } catch (err) {
      next(err);
    }
  }

  return { requireAuth, requirePermission, requirePlatformAdmin };
}

module.exports = { createAuthMiddleware };
