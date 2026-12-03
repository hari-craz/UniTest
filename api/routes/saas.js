'use strict';

/**
 * SaaS surface: platform console, organization lifecycle, identity, roles and
 * staff administration. Everything tenant-facing runs inside the caller's
 * tenant context (set by the auth middleware); platform routes run as system.
 */

const {
  PERMISSIONS, ALL_PERMISSIONS, SYSTEM_ROLES, DEFAULT_STAFF_ROLE_KEY, LEGACY_ALIASES,
  isValidPermission, sanitizePermissionList, loadStaffPermissions,
} = require('../lib/rbac');
const { HttpError, normalizeSlug, validateSlug } = require('../lib/orgs');
const { runAsSystem } = require('../lib/tenant');
const { loginLimiterKey } = require('../middleware/rate-limit');

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+$/;
const MIN_NEW_PASSWORD = 8;

/** Permissions that make someone an "admin console" user in the UI. */
const ADMIN_CONSOLE_PERMISSIONS = [
  'staff.manage', 'roles.manage', 'students.manage', 'subjects.manage', 'assignments.manage',
  'audit.view', 'sessions.manage', 'analytics.view', 'org.manage', 'database.backup',
];

function registerSaasRoutes(app, deps) {
  const {
    pool, orgService, redisClient, requireAuth, requirePermission, requirePlatformAdmin,
    createSession, revokeSessions, hashPassword, verifyPassword, isBcryptHash, writeAuditLog,
    loginRateLimitMiddleware, allowSelfSignup, defaultOrgSlug,
  } = deps;

  const email = (v) => String(v || '').trim().toLowerCase();
  const wrap = (fn) => async (req, res, next) => { try { await fn(req, res); } catch (err) { next(err); } };

  // ── helpers ───────────────────────────────────────────────────────────────

  function roleDisplayLabel(roleKey, customName) {
    if (roleKey === 'org_owner') return 'Super Admin';
    if (roleKey === 'org_admin') return 'Admin';
    if (roleKey === 'teacher') return 'Teacher';
    return customName || roleKey;
  }

  /** Resolve a role key to { key, name, permissions:Set } within the current tenant. */
  async function resolveRole(roleKey) {
    const key = String(roleKey || '').trim().toLowerCase();
    if (SYSTEM_ROLES[key]) {
      return { key, name: SYSTEM_ROLES[key].name, permissions: new Set(SYSTEM_ROLES[key].permissions), system: true };
    }
    const r = await pool.query('SELECT key, name, permissions FROM roles WHERE key = $1', [key]);
    if (!r.rows.length) return null;
    return { key, name: r.rows[0].name, permissions: new Set(sanitizePermissionList(r.rows[0].permissions)), system: false };
  }

  async function getActorRoleKey(req) {
    const r = await pool.query('SELECT role_key FROM staff_accounts WHERE email = $1', [email(req.auth.email)]);
    return r.rows[0]?.role_key || null;
  }

  /** Nobody may hand out permissions they do not hold themselves. */
  async function assertCanGrant(req, permissions) {
    const mine = await req.permissions();
    const over = [...permissions].filter((p) => !mine.has(p));
    if (over.length) {
      throw new HttpError(403, `You cannot grant permissions you do not have: ${over.join(', ')}`, 'PRIVILEGE_ESCALATION');
    }
  }

  async function countActiveOwners() {
    const r = await pool.query("SELECT COUNT(*)::int AS n FROM staff_accounts WHERE role_key = 'org_owner' AND is_active = TRUE");
    return r.rows[0].n;
  }

  /** Owners can only be managed by owners, and the last owner can never be removed. */
  async function guardStaffTarget(req, target, { removing = false } = {}) {
    if (target.role_key !== 'org_owner') return;
    if ((await getActorRoleKey(req)) !== 'org_owner') {
      throw new HttpError(403, 'Only an owner can manage another owner', 'OWNER_PROTECTED');
    }
    if (removing && target.is_active && (await countActiveOwners()) <= 1) {
      throw new HttpError(409, 'An organization must keep at least one active owner', 'LAST_OWNER');
    }
  }

  async function getStaffRow(staffEmail) {
    const r = await pool.query(
      'SELECT email, full_name, role, role_key, is_active FROM staff_accounts WHERE email = $1', [staffEmail]
    );
    return r.rows[0] || null;
  }

  /** Staff emails are the login identity, so they are unique across all organizations. */
  async function emailTakenAnywhere(value) {
    return runAsSystem(async () => {
      const staff = await pool.query('SELECT 1 FROM staff_accounts WHERE email = $1', [value]);
      if (staff.rows.length) return true;
      const admin = await pool.query('SELECT 1 FROM platform_admins WHERE email = $1', [value]);
      return admin.rows.length > 0;
    });
  }

  async function permissionsFor(session) {
    return [...(await loadStaffPermissions(pool, session))].sort();
  }

  function sessionLimiterKeyFor(body, ip) {
    return loginLimiterKey(body, ip);
  }

  async function clearLimiter(req) {
    try { await redisClient.del(sessionLimiterKeyFor(req.body, req.ip)); } catch (_e) { /* best effort */ }
  }

  async function ipRateLimit(req, bucket, max, windowSec) {
    const key = `ratelimit:${bucket}:${req.ip}`;
    const n = await redisClient.incr(key);
    if (n === 1) await redisClient.expire(key, windowSec);
    if (n > max) throw new HttpError(429, 'Too many requests. Try again later.', 'RATE_LIMITED');
  }

  /** Create an organization and its owner atomically. Returns { org, owner }. */
  async function createOrganization({ slug, name, planKey = 'free', owner }) {
    slug = normalizeSlug(slug);
    validateSlug(slug);
    name = String(name || '').trim();
    const ownerEmail = email(owner?.email);
    const ownerName = String(owner?.fullName || '').trim();
    const ownerPassword = String(owner?.password || '');
    if (!name) throw new HttpError(400, 'Organization name is required');
    if (!EMAIL_PATTERN.test(ownerEmail)) throw new HttpError(400, 'A valid owner email is required');
    if (!ownerName) throw new HttpError(400, 'Owner name is required');
    if (ownerPassword.length < MIN_NEW_PASSWORD) throw new HttpError(400, `Owner password must be at least ${MIN_NEW_PASSWORD} characters`);

    return runAsSystem(async () => {
      const plan = await pool.query('SELECT key FROM plans WHERE key = $1 AND is_active = TRUE', [planKey]);
      if (!plan.rows.length) throw new HttpError(400, 'Unknown plan');
      if ((await pool.query('SELECT 1 FROM organizations WHERE slug = $1', [slug])).rows.length) {
        throw new HttpError(409, 'That organization code is already taken', 'SLUG_TAKEN');
      }
      if (await emailTakenAnywhere(ownerEmail)) {
        throw new HttpError(409, 'That email is already registered', 'EMAIL_TAKEN');
      }

      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const org = (await client.query(
          `INSERT INTO organizations (slug, name, plan_key) VALUES ($1, $2, $3)
           RETURNING id, slug, name, plan_key, status, created_at`,
          [slug, name, planKey]
        )).rows[0];
        await client.query(
          `INSERT INTO staff_accounts (org_id, email, full_name, role, role_key, password_hash, is_active)
           VALUES ($1, $2, $3, $4, 'org_owner', $5, TRUE)`,
          [org.id, ownerEmail, ownerName, roleDisplayLabel('org_owner'), hashPassword(ownerPassword)]
        );
        await client.query('COMMIT');
        return { org, owner: { email: ownerEmail, fullName: ownerName } };
      } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        throw err;
      } finally {
        client.release();
      }
    });
  }

  // ── identity ──────────────────────────────────────────────────────────────

  app.post('/api/auth/platform/login', loginRateLimitMiddleware, wrap(async (req, res) => {
    const id = email(req.body?.email);
    const password = String(req.body?.password || '');
    if (!id || !password) return res.status(400).json({ error: 'Missing credentials' });

    const row = await runAsSystem(async () => (await pool.query(
      'SELECT email, full_name, password_hash FROM platform_admins WHERE email = $1 AND is_active = TRUE', [id]
    )).rows[0]);
    if (!row || !verifyPassword(password, row.password_hash)) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }
    if (!isBcryptHash(row.password_hash)) {
      await runAsSystem(() => pool.query('UPDATE platform_admins SET password_hash = $1, updated_at = NOW() WHERE email = $2', [hashPassword(password), row.email]));
    }
    const token = await createSession({ role: 'platform', email: row.email, name: row.full_name });
    await clearLimiter(req);
    res.json({ token, admin: { email: row.email, name: row.full_name } });
  }));

  app.get('/api/auth/me', requireAuth(['staff', 'student', 'platform']), wrap(async (req, res) => {
    const s = req.auth;
    if (s.role === 'platform') {
      return res.json({ role: 'platform', email: s.email, name: s.name });
    }
    const org = await orgService.findById(s.orgId);
    const base = {
      role: s.role,
      name: s.name,
      org: { id: org.id, slug: org.slug, name: org.name, plan: org.plan_key, status: org.status },
    };
    if (s.role === 'student') return res.json({ ...base, regNo: s.regNo });
    const permissions = await permissionsFor(s);
    const roleKey = await getActorRoleKey(req);
    res.json({
      ...base, email: s.email, roleKey, permissions,
      isAdmin: permissions.some((p) => ADMIN_CONSOLE_PERMISSIONS.includes(p)),
    });
  }));

  // Public: lets the login page show which institution a code refers to.
  app.get('/orgs/lookup', wrap(async (req, res) => {
    await ipRateLimit(req, 'org-lookup', 60, 60);
    const org = await orgService.findBySlug(req.query?.slug);
    if (!org || org.status !== 'active') return res.status(404).json({ error: 'Organization not found' });
    res.json({ slug: org.slug, name: org.name });
  }));

  // Public: lets the UI decide whether to offer self-service registration.
  app.get('/orgs/config', (_req, res) => res.json({ selfSignup: Boolean(allowSelfSignup) }));

  app.post('/orgs/signup', wrap(async (req, res) => {
    if (!allowSelfSignup) return res.status(403).json({ error: 'Self-service signup is disabled' });
    await ipRateLimit(req, 'org-signup', 5, 60 * 60);
    const created = await createOrganization({
      slug: req.body?.slug, name: req.body?.name, planKey: 'free',
      owner: { email: req.body?.ownerEmail, fullName: req.body?.ownerName, password: req.body?.ownerPassword },
    });
    await writeAuditLog({ actor: `signup:${created.owner.email}`, action: 'org.signup', targetType: 'organization', targetId: created.org.id, orgId: created.org.id });
    res.status(201).json({ ok: true, org: created.org });
  }));

  // ── organization (tenant-facing) ─────────────────────────────────────────

  app.get('/org', requirePermission('org.usage.view'), wrap(async (req, res) => {
    const org = await orgService.findById(req.auth.orgId);
    const usage = await orgService.getUsage(req.auth.orgId);
    res.json({
      org: { id: org.id, slug: org.slug, name: org.name, status: org.status, settings: org.settings, createdAt: org.created_at },
      plan: {
        key: org.plan_key, name: org.plan_name,
        limits: {
          students: org.max_students, staff: org.max_staff,
          storageBytes: org.max_storage_bytes === null ? null : Number(org.max_storage_bytes),
        },
      },
      usage,
    });
  }));

  app.patch('/org', requirePermission('org.manage'), wrap(async (req, res) => {
    const name = req.body?.name === undefined ? null : String(req.body.name).trim();
    if (name !== null && !name) return res.status(400).json({ error: 'Name cannot be empty' });
    const settings = req.body?.settings;
    if (settings !== undefined && (typeof settings !== 'object' || Array.isArray(settings) || settings === null)) {
      return res.status(400).json({ error: 'settings must be an object' });
    }
    // Tenants may read but not write their own organization row under RLS, so this one
    // statement runs in the trusted system context, pinned to the caller's own org id.
    const updated = await runAsSystem(() => pool.query(
      `UPDATE organizations SET name = COALESCE($1, name), settings = COALESCE($2::jsonb, settings), updated_at = NOW()
       WHERE id = $3 RETURNING id, slug, name, settings`,
      [name, settings === undefined ? null : JSON.stringify(settings), req.auth.orgId]
    ));
    orgService.invalidate(req.auth.orgId);
    await writeAuditLog({ actor: req.auth.email, action: 'org.update', targetType: 'organization', targetId: req.auth.orgId, afterJson: updated.rows[0] });
    res.json({ ok: true, org: updated.rows[0] });
  }));

  // ── roles ─────────────────────────────────────────────────────────────────

  app.get('/admin/roles', requirePermission('roles.manage'), wrap(async (_req, res) => {
    const custom = await pool.query('SELECT key, name, description, permissions, created_at, updated_at FROM roles ORDER BY name ASC');
    const inUse = await pool.query('SELECT role_key, COUNT(*)::int AS n FROM staff_accounts GROUP BY role_key');
    const counts = new Map(inUse.rows.map((r) => [r.role_key, r.n]));
    res.json({
      permissions: Object.entries(PERMISSIONS).map(([key, description]) => ({ key, description })),
      roles: [
        ...Object.entries(SYSTEM_ROLES).map(([key, r]) => ({
          key, name: r.name, description: r.description, permissions: [...r.permissions], system: true, members: counts.get(key) || 0,
        })),
        ...custom.rows.map((r) => ({ ...r, permissions: sanitizePermissionList(r.permissions), system: false, members: counts.get(r.key) || 0 })),
      ],
    });
  }));

  function parseRoleBody(body, { requireKey }) {
    const name = String(body?.name || '').trim();
    const key = String(body?.key || '').trim().toLowerCase();
    if (!name) throw new HttpError(400, 'Role name is required');
    if (requireKey && !/^[a-z][a-z0-9_]{2,31}$/.test(key)) {
      throw new HttpError(400, 'Role key must be 3-32 chars: lowercase letters, digits, underscore');
    }
    if (requireKey && SYSTEM_ROLES[key]) throw new HttpError(409, 'That key is reserved for a built-in role');
    const requested = Array.isArray(body?.permissions) ? body.permissions : [];
    const unknown = requested.filter((p) => !isValidPermission(p));
    if (unknown.length) throw new HttpError(400, `Unknown permissions: ${unknown.join(', ')}`);
    return { key, name, description: String(body?.description || '').trim() || null, permissions: sanitizePermissionList(requested) };
  }

  app.post('/admin/roles', requirePermission('roles.manage'), wrap(async (req, res) => {
    const role = parseRoleBody(req.body, { requireKey: true });
    await assertCanGrant(req, role.permissions);
    if ((await pool.query('SELECT 1 FROM roles WHERE key = $1', [role.key])).rows.length) {
      return res.status(409).json({ error: 'A role with that key already exists' });
    }
    const r = await pool.query(
      `INSERT INTO roles (key, name, description, permissions) VALUES ($1, $2, $3, $4::jsonb)
       RETURNING key, name, description, permissions, created_at, updated_at`,
      [role.key, role.name, role.description, JSON.stringify(role.permissions)]
    );
    await writeAuditLog({ actor: req.auth.email, action: 'role.create', targetType: 'role', targetId: role.key, afterJson: r.rows[0] });
    res.status(201).json({ ok: true, role: r.rows[0] });
  }));

  app.patch('/admin/roles/:key', requirePermission('roles.manage'), wrap(async (req, res) => {
    const key = String(req.params.key || '').toLowerCase();
    if (SYSTEM_ROLES[key]) return res.status(400).json({ error: 'Built-in roles cannot be edited' });
    const existing = await pool.query('SELECT key, name, description, permissions FROM roles WHERE key = $1', [key]);
    if (!existing.rows.length) return res.status(404).json({ error: 'Role not found' });
    const role = parseRoleBody({ ...existing.rows[0], ...req.body }, { requireKey: false });
    // Only *newly added* permissions need the escalation check.
    const before = new Set(sanitizePermissionList(existing.rows[0].permissions));
    await assertCanGrant(req, role.permissions.filter((p) => !before.has(p)));
    const r = await pool.query(
      `UPDATE roles SET name = $2, description = $3, permissions = $4::jsonb, updated_at = NOW()
       WHERE key = $1 RETURNING key, name, description, permissions, created_at, updated_at`,
      [key, role.name, role.description, JSON.stringify(role.permissions)]
    );
    await writeAuditLog({ actor: req.auth.email, action: 'role.update', targetType: 'role', targetId: key, beforeJson: existing.rows[0], afterJson: r.rows[0] });
    res.json({ ok: true, role: r.rows[0] });
  }));

  app.delete('/admin/roles/:key', requirePermission('roles.manage'), wrap(async (req, res) => {
    const key = String(req.params.key || '').toLowerCase();
    if (SYSTEM_ROLES[key]) return res.status(400).json({ error: 'Built-in roles cannot be deleted' });
    const used = await pool.query('SELECT COUNT(*)::int AS n FROM staff_accounts WHERE role_key = $1', [key]);
    if (used.rows[0].n > 0) return res.status(409).json({ error: `Role is assigned to ${used.rows[0].n} staff member(s). Reassign them first.` });
    const r = await pool.query('DELETE FROM roles WHERE key = $1 RETURNING key, name', [key]);
    if (!r.rows.length) return res.status(404).json({ error: 'Role not found' });
    await writeAuditLog({ actor: req.auth.email, action: 'role.delete', targetType: 'role', targetId: key, beforeJson: r.rows[0] });
    res.json({ ok: true });
  }));

  // Per-user grant/deny overrides on top of the role.
  app.get('/admin/role-policies', requirePermission('roles.manage'), wrap(async (_req, res) => {
    const r = await pool.query('SELECT staff_email, permissions_json, created_at, updated_at FROM role_policies ORDER BY staff_email ASC');
    res.json({ policies: r.rows });
  }));

  app.post('/admin/role-policies/:email', requirePermission('roles.manage'), wrap(async (req, res) => {
    const target = email(req.params.email);
    const permissions = req.body?.permissions;
    if (!target || !permissions || typeof permissions !== 'object' || Array.isArray(permissions)) {
      return res.status(400).json({ error: 'Invalid policy payload' });
    }
    const staff = await getStaffRow(target);
    if (!staff) return res.status(404).json({ error: 'Staff not found' });
    await guardStaffTarget(req, staff);

    const clean = {};
    for (const [k, v] of Object.entries(permissions)) {
      if (!isValidPermission(k) && !LEGACY_ALIASES[k]) throw new HttpError(400, `Unknown permission: ${k}`);
      clean[k] = Boolean(v);
    }
    const granted = Object.entries(clean).filter(([, v]) => v).flatMap(([k]) => (isValidPermission(k) ? [k] : LEGACY_ALIASES[k]));
    await assertCanGrant(req, granted);

    const r = await pool.query(
      `INSERT INTO role_policies (staff_email, permissions_json) VALUES ($1, $2::jsonb)
       ON CONFLICT (staff_email) DO UPDATE SET permissions_json = EXCLUDED.permissions_json, updated_at = NOW()
       RETURNING staff_email, permissions_json, created_at, updated_at`,
      [target, JSON.stringify(clean)]
    );
    await writeAuditLog({ actor: req.auth.email, action: 'role_policy.upsert', targetType: 'role_policy', targetId: target, afterJson: r.rows[0] });
    res.json({ ok: true, policy: r.rows[0] });
  }));

  // ── staff administration ─────────────────────────────────────────────────

  const STAFF_COLUMNS = 'email, full_name, role, role_key, is_active, created_at, updated_at';

  app.get('/admin/staff', requirePermission('staff.manage'), wrap(async (_req, res) => {
    const r = await pool.query(`SELECT ${STAFF_COLUMNS} FROM staff_accounts ORDER BY created_at DESC, email ASC`);
    res.json({ staff: r.rows });
  }));

  app.post('/admin/staff', requirePermission('staff.manage'), wrap(async (req, res) => {
    const staffEmail = email(req.body?.email);
    const fullName = String(req.body?.fullName || '').trim();
    const password = String(req.body?.password || '');
    const roleKey = String(req.body?.roleKey || DEFAULT_STAFF_ROLE_KEY).trim().toLowerCase();
    if (!staffEmail || !fullName || !password) return res.status(400).json({ error: 'Missing required fields' });
    if (!EMAIL_PATTERN.test(staffEmail)) return res.status(400).json({ error: 'A valid email is required' });
    if (password.length < 6) return res.status(400).json({ error: 'Password must be at least 6 characters' });

    const role = await resolveRole(roleKey);
    if (!role) return res.status(400).json({ error: 'Unknown role' });
    await assertCanGrant(req, role.permissions);
    if (role.key === 'org_owner' && (await getActorRoleKey(req)) !== 'org_owner') {
      throw new HttpError(403, 'Only an owner can create another owner', 'OWNER_PROTECTED');
    }

    const existing = await getStaffRow(staffEmail);
    if (!existing) {
      if (await emailTakenAnywhere(staffEmail)) throw new HttpError(409, 'That email is already registered', 'EMAIL_TAKEN');
      await orgService.assertWithinLimit(req.auth.orgId, 'staff', 1);
    } else {
      await guardStaffTarget(req, existing, { removing: existing.role_key === 'org_owner' && role.key !== 'org_owner' });
    }

    const r = await pool.query(
      `INSERT INTO staff_accounts (email, full_name, role, role_key, password_hash, is_active)
       VALUES ($1, $2, $3, $4, $5, TRUE)
       ON CONFLICT (email) DO UPDATE SET full_name = EXCLUDED.full_name, role = EXCLUDED.role, role_key = EXCLUDED.role_key,
                                         password_hash = EXCLUDED.password_hash, is_active = TRUE, updated_at = NOW()
       RETURNING ${STAFF_COLUMNS}`,
      [staffEmail, fullName, roleDisplayLabel(role.key, role.name), role.key, hashPassword(password)]
    );
    if (existing) await revokeSessions({ orgId: req.auth.orgId, userIdentifier: staffEmail });
    await writeAuditLog({ actor: req.auth.email, action: 'staff.upsert', targetType: 'staff', targetId: staffEmail, afterJson: r.rows[0] });
    res.json({ ok: true, staff: r.rows[0] });
  }));

  app.patch('/admin/staff/:email', requirePermission('roles.manage'), wrap(async (req, res) => {
    const target = email(req.params.email);
    const staff = await getStaffRow(target);
    if (!staff) return res.status(404).json({ error: 'Staff not found' });

    const fullName = req.body?.fullName === undefined ? null : String(req.body.fullName).trim();
    if (fullName !== null && !fullName) return res.status(400).json({ error: 'Name cannot be empty' });

    let roleKey = null;
    let label = null;
    if (req.body?.roleKey !== undefined) {
      const role = await resolveRole(req.body.roleKey);
      if (!role) return res.status(400).json({ error: 'Unknown role' });
      await assertCanGrant(req, role.permissions);
      if (role.key === 'org_owner' && (await getActorRoleKey(req)) !== 'org_owner') {
        throw new HttpError(403, 'Only an owner can promote to owner', 'OWNER_PROTECTED');
      }
      await guardStaffTarget(req, staff, { removing: staff.role_key === 'org_owner' && role.key !== 'org_owner' });
      roleKey = role.key;
      label = roleDisplayLabel(role.key, role.name);
    } else {
      await guardStaffTarget(req, staff);
    }

    const r = await pool.query(
      `UPDATE staff_accounts SET full_name = COALESCE($2, full_name), role_key = COALESCE($3, role_key),
              role = COALESCE($4, role), updated_at = NOW()
       WHERE email = $1 RETURNING ${STAFF_COLUMNS}`,
      [target, fullName, roleKey, label]
    );
    if (roleKey) await revokeSessions({ orgId: req.auth.orgId, userIdentifier: target });
    await writeAuditLog({ actor: req.auth.email, action: 'staff.update', targetType: 'staff', targetId: target, beforeJson: staff, afterJson: r.rows[0] });
    res.json({ ok: true, staff: r.rows[0] });
  }));

  app.patch('/admin/staff/:email/reset-password', requirePermission('staff.manage'), wrap(async (req, res) => {
    const target = email(req.params.email);
    const newPassword = String(req.body?.password || '').trim();
    if (!target || newPassword.length < 6) return res.status(400).json({ error: 'Valid email and password are required' });
    const staff = await getStaffRow(target);
    if (!staff) return res.status(404).json({ error: 'Staff not found' });
    await guardStaffTarget(req, staff);
    const r = await pool.query(
      `UPDATE staff_accounts SET password_hash = $1, updated_at = NOW() WHERE email = $2 RETURNING ${STAFF_COLUMNS}`,
      [hashPassword(newPassword), target]
    );
    await revokeSessions({ orgId: req.auth.orgId, userIdentifier: target });
    await writeAuditLog({ actor: req.auth.email, action: 'staff.reset_password', targetType: 'staff', targetId: target });
    res.json({ ok: true, staff: r.rows[0] });
  }));

  app.post('/admin/staff/:email/activate', requirePermission('staff.manage'), wrap(async (req, res) => {
    const target = email(req.params.email);
    const staff = await getStaffRow(target);
    if (!staff) return res.status(404).json({ error: 'Staff not found' });
    await guardStaffTarget(req, staff);
    if (!staff.is_active) await orgService.assertWithinLimit(req.auth.orgId, 'staff', 1);
    const r = await pool.query(`UPDATE staff_accounts SET is_active = TRUE, updated_at = NOW() WHERE email = $1 RETURNING ${STAFF_COLUMNS}`, [target]);
    await writeAuditLog({ actor: req.auth.email, action: 'staff.activate', targetType: 'staff', targetId: target, afterJson: r.rows[0] });
    res.json({ ok: true, staff: r.rows[0] });
  }));

  app.post('/admin/staff/:email/deactivate', requirePermission('staff.manage'), wrap(async (req, res) => {
    const target = email(req.params.email);
    if (target === email(req.auth.email)) return res.status(400).json({ error: 'You cannot deactivate your own account' });
    const staff = await getStaffRow(target);
    if (!staff) return res.status(404).json({ error: 'Staff not found' });
    await guardStaffTarget(req, staff, { removing: true });
    const r = await pool.query(`UPDATE staff_accounts SET is_active = FALSE, updated_at = NOW() WHERE email = $1 RETURNING ${STAFF_COLUMNS}`, [target]);
    await revokeSessions({ orgId: req.auth.orgId, userIdentifier: target });
    await writeAuditLog({ actor: req.auth.email, action: 'staff.deactivate', targetType: 'staff', targetId: target, afterJson: r.rows[0] });
    res.json({ ok: true, staff: r.rows[0] });
  }));

  app.delete('/admin/staff/:email', requirePermission('staff.manage'), wrap(async (req, res) => {
    const target = email(req.params.email);
    if (target === email(req.auth.email)) return res.status(400).json({ error: 'You cannot delete your own account' });
    const staff = await getStaffRow(target);
    if (!staff) return res.status(404).json({ error: 'Staff not found' });
    await guardStaffTarget(req, staff, { removing: true });
    const r = await pool.query(`DELETE FROM staff_accounts WHERE email = $1 RETURNING ${STAFF_COLUMNS}`, [target]);
    await revokeSessions({ orgId: req.auth.orgId, userIdentifier: target });
    await writeAuditLog({ actor: req.auth.email, action: 'staff.delete', targetType: 'staff', targetId: target, beforeJson: r.rows[0] });
    res.json({ ok: true, deleted: r.rows[0] });
  }));

  // ── platform console ──────────────────────────────────────────────────────

  const platform = requirePlatformAdmin;
  const ORG_LIST_SQL = `
    SELECT o.id, o.slug, o.name, o.plan_key, o.status, o.created_at, o.suspended_at,
           (SELECT COUNT(*)::int FROM students s WHERE s.org_id = o.id) AS students,
           (SELECT COUNT(*)::int FROM staff_accounts a WHERE a.org_id = o.id AND a.is_active) AS staff
    FROM organizations o`;

  app.get('/platform/plans', platform, wrap(async (_req, res) => {
    const r = await pool.query('SELECT key, name, max_students, max_staff, max_storage_bytes, features, is_active FROM plans ORDER BY max_students NULLS LAST');
    res.json({ plans: r.rows });
  }));

  app.put('/platform/plans/:key', platform, wrap(async (req, res) => {
    const key = String(req.params.key || '').trim().toLowerCase();
    if (!/^[a-z][a-z0-9_-]{1,30}$/.test(key)) return res.status(400).json({ error: 'Invalid plan key' });
    const num = (v) => (v === null || v === undefined || v === '' ? null : Math.max(0, Math.floor(Number(v))));
    const name = String(req.body?.name || '').trim();
    if (!name) return res.status(400).json({ error: 'Plan name is required' });
    const r = await pool.query(
      `INSERT INTO plans (key, name, max_students, max_staff, max_storage_bytes, is_active)
       VALUES ($1, $2, $3, $4, $5, COALESCE($6, TRUE))
       ON CONFLICT (key) DO UPDATE SET name = EXCLUDED.name, max_students = EXCLUDED.max_students,
         max_staff = EXCLUDED.max_staff, max_storage_bytes = EXCLUDED.max_storage_bytes,
         is_active = EXCLUDED.is_active, updated_at = NOW()
       RETURNING key, name, max_students, max_staff, max_storage_bytes, is_active`,
      [key, name, num(req.body?.maxStudents), num(req.body?.maxStaff), num(req.body?.maxStorageBytes), req.body?.isActive]
    );
    orgService.invalidate();
    await writeAuditLog({ actor: `platform:${req.auth.email}`, action: 'plan.upsert', targetType: 'plan', targetId: key, afterJson: r.rows[0], orgId: null });
    res.json({ ok: true, plan: r.rows[0] });
  }));

  app.get('/platform/orgs', platform, wrap(async (_req, res) => {
    const r = await pool.query(`${ORG_LIST_SQL} ORDER BY o.created_at DESC`);
    res.json({ organizations: r.rows });
  }));

  app.post('/platform/orgs', platform, wrap(async (req, res) => {
    const created = await createOrganization({
      slug: req.body?.slug, name: req.body?.name, planKey: String(req.body?.plan || 'free'),
      owner: { email: req.body?.ownerEmail, fullName: req.body?.ownerName, password: req.body?.ownerPassword },
    });
    await writeAuditLog({ actor: `platform:${req.auth.email}`, action: 'org.create', targetType: 'organization', targetId: created.org.id, afterJson: created.org, orgId: created.org.id });
    res.status(201).json({ ok: true, ...created });
  }));

  app.get('/platform/orgs/:id', platform, wrap(async (req, res) => {
    const org = await orgService.findById(req.params.id);
    if (!org) return res.status(404).json({ error: 'Organization not found' });
    res.json({ org, usage: await orgService.getUsage(org.id) });
  }));

  app.patch('/platform/orgs/:id', platform, wrap(async (req, res) => {
    const id = Number(req.params.id);
    const before = await orgService.findById(id);
    if (!before) return res.status(404).json({ error: 'Organization not found' });
    const name = req.body?.name === undefined ? null : String(req.body.name).trim();
    const plan = req.body?.plan === undefined ? null : String(req.body.plan);
    if (name !== null && !name) return res.status(400).json({ error: 'Name cannot be empty' });
    if (plan !== null && !(await pool.query('SELECT 1 FROM plans WHERE key = $1 AND is_active', [plan])).rows.length) {
      return res.status(400).json({ error: 'Unknown plan' });
    }
    const r = await pool.query(
      `UPDATE organizations SET name = COALESCE($2, name), plan_key = COALESCE($3, plan_key), updated_at = NOW()
       WHERE id = $1 RETURNING id, slug, name, plan_key, status`, [id, name, plan]
    );
    orgService.invalidate(id);
    await writeAuditLog({ actor: `platform:${req.auth.email}`, action: 'org.update', targetType: 'organization', targetId: id, beforeJson: { name: before.name, plan: before.plan_key }, afterJson: r.rows[0], orgId: id });
    res.json({ ok: true, org: r.rows[0] });
  }));

  async function setOrgStatus(req, res, status) {
    const id = Number(req.params.id);
    const r = await pool.query(
      `UPDATE organizations SET status = $2, suspended_at = CASE WHEN $2 = 'suspended' THEN NOW() ELSE NULL END, updated_at = NOW()
       WHERE id = $1 RETURNING id, slug, name, plan_key, status`, [id, status]
    );
    if (!r.rows.length) return res.status(404).json({ error: 'Organization not found' });
    orgService.invalidate(id);
    await writeAuditLog({ actor: `platform:${req.auth.email}`, action: `org.${status === 'suspended' ? 'suspend' : 'activate'}`, targetType: 'organization', targetId: id, orgId: id });
    return res.json({ ok: true, org: r.rows[0] });
  }
  app.post('/platform/orgs/:id/suspend', platform, wrap((req, res) => setOrgStatus(req, res, 'suspended')));
  app.post('/platform/orgs/:id/activate', platform, wrap((req, res) => setOrgStatus(req, res, 'active')));

  app.delete('/platform/orgs/:id', platform, wrap(async (req, res) => {
    const id = Number(req.params.id);
    const org = await orgService.findById(id);
    if (!org) return res.status(404).json({ error: 'Organization not found' });
    if (String(req.body?.confirmSlug || '') !== org.slug) {
      return res.status(400).json({ error: 'Type the organization code in confirmSlug to delete it' });
    }
    if (org.slug === defaultOrgSlug) {
      return res.status(400).json({ error: 'The default organization cannot be deleted' });
    }
    await pool.query('DELETE FROM organizations WHERE id = $1', [id]);
    orgService.invalidate(id);
    await writeAuditLog({ actor: `platform:${req.auth.email}`, action: 'org.delete', targetType: 'organization', targetId: id, beforeJson: { slug: org.slug, name: org.name }, orgId: null });
    res.json({ ok: true });
  }));

  app.get('/platform/stats', platform, wrap(async (_req, res) => {
    const [orgs, students, staff] = await Promise.all([
      pool.query(`SELECT status, COUNT(*)::int AS n FROM organizations GROUP BY status`),
      pool.query('SELECT COUNT(*)::int AS n FROM students'),
      pool.query('SELECT COUNT(*)::int AS n FROM staff_accounts WHERE is_active'),
    ]);
    res.json({
      organizations: Object.fromEntries(orgs.rows.map((r) => [r.status, r.n])),
      students: students.rows[0].n, staff: staff.rows[0].n,
    });
  }));

  app.get('/platform/audit-logs', platform, wrap(async (req, res) => {
    const limit = Math.min(Math.max(Number(req.query?.limit) || 100, 1), 500);
    const orgId = req.query?.orgId ? Number(req.query.orgId) : null;
    const r = await pool.query(
      `SELECT id, org_id, actor, action, target_type, target_id, created_at FROM audit_logs
       WHERE ($1::bigint IS NULL OR org_id = $1) ORDER BY created_at DESC LIMIT $2`, [orgId, limit]
    );
    res.json({ logs: r.rows });
  }));

  app.post('/platform/orgs/:id/owner/reset-password', platform, wrap(async (req, res) => {
    const id = Number(req.params.id);
    const newPassword = String(req.body?.password || '');
    if (newPassword.length < MIN_NEW_PASSWORD) return res.status(400).json({ error: `Password must be at least ${MIN_NEW_PASSWORD} characters` });
    const target = email(req.body?.email);
    const r = await pool.query(
      `UPDATE staff_accounts SET password_hash = $1, is_active = TRUE, updated_at = NOW()
       WHERE org_id = $2 AND role_key = 'org_owner' AND ($3 = '' OR email = $3) RETURNING email`,
      [hashPassword(newPassword), id, target]
    );
    if (!r.rows.length) return res.status(404).json({ error: 'Owner not found' });
    for (const row of r.rows) await revokeSessions({ orgId: id, userIdentifier: row.email });
    await writeAuditLog({ actor: `platform:${req.auth.email}`, action: 'org.owner_password_reset', targetType: 'organization', targetId: id, orgId: id });
    res.json({ ok: true, owners: r.rows.length });
  }));

  return { createOrganization, resolveRole, roleDisplayLabel, permissionsFor, ADMIN_CONSOLE_PERMISSIONS };
}

module.exports = { registerSaasRoutes, ADMIN_CONSOLE_PERMISSIONS, ALL_PERMISSIONS };
