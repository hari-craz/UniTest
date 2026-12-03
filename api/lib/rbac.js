'use strict';

/**
 * Role-based access control.
 *
 * Three layers of identity:
 *   platform  – operators of the SaaS itself (`platform_admins`), no org
 *   org staff – members of one organization, holding one role (system or custom)
 *   student   – members of one organization, fixed capability set
 *
 * A staff member's effective permissions =
 *   role permissions  +  per-user grants  −  per-user denials   (role_policies)
 */

const PERMISSIONS = Object.freeze({
  'org.manage':          'Edit organization profile and settings',
  'org.usage.view':      'View plan, limits and usage',
  'staff.manage':        'Create, edit, deactivate, delete staff and reset their passwords',
  'roles.manage':        'Create custom roles and assign roles / per-user overrides',
  'students.manage':     'Import and delete students',
  'students.passwords':  'View password history and reset student passwords',
  'subjects.manage':     'Create, edit and delete subjects',
  'assignments.manage':  'Assign staff and students to subjects',
  'data.view_all':       'See every student, subject and submission in the organization',
  'audit.view':          'View the audit log',
  'sessions.manage':     'View live sessions and force logout',
  'analytics.view':      'View organization analytics',
  'database.backup':     'Create and download organization backups',
  'database.restore':    'Restore the organization from a backup',
  'database.wipe':       'Wipe organization data',
  'materials.manage':    'Upload and edit official materials',
  'messages.broadcast':  'Send announcements and broadcast messages',
  'submissions.grade':   'Grade submissions and enter marks',
  'reports.export':      'Export reports',
});

const ALL_PERMISSIONS = Object.freeze(Object.keys(PERMISSIONS));

const OWNER_ONLY = new Set(['org.manage', 'database.restore', 'database.wipe']);

const SYSTEM_ROLES = Object.freeze({
  org_owner: {
    name: 'Owner',
    description: 'Full control of the organization, including settings and destructive data operations.',
    permissions: ALL_PERMISSIONS,
  },
  org_admin: {
    name: 'Administrator',
    description: 'Runs the organization day to day. Cannot change org settings or restore/wipe data.',
    permissions: ALL_PERMISSIONS.filter((p) => !OWNER_ONLY.has(p)),
  },
  teacher: {
    name: 'Teacher',
    description: 'Teaches assigned subjects: grades, uploads materials and messages assigned students.',
    permissions: ['materials.manage', 'messages.broadcast', 'submissions.grade', 'reports.export'],
  },
});

const DEFAULT_STAFF_ROLE_KEY = 'teacher';

/** Keys used by the pre-SaaS role_policies JSON → current permission keys. */
const LEGACY_ALIASES = Object.freeze({
  manageStaff: ['staff.manage'],
  manageSubjects: ['subjects.manage'],
  manageAssignments: ['assignments.manage'],
  manageDatabase: ['database.backup', 'database.restore', 'database.wipe'],
  viewAuditLogs: ['audit.view'],
  sendAnnouncements: ['messages.broadcast'],
  uploadMaterials: ['materials.manage'],
});

/** Map the old free-text staff role label onto a role key (used by the migration). */
function roleKeyFromLegacyLabel(label) {
  const v = String(label || '').trim().toLowerCase();
  return v === 'super admin' || v === 'superadmin' ? 'org_owner' : DEFAULT_STAFF_ROLE_KEY;
}

function isValidPermission(key) {
  return Object.prototype.hasOwnProperty.call(PERMISSIONS, key);
}

function sanitizePermissionList(list) {
  const out = new Set();
  for (const key of Array.isArray(list) ? list : []) {
    if (isValidPermission(key)) out.add(key);
  }
  return [...out].sort();
}

/** Expand a role_policies JSON blob ({key: bool}) into {grant:Set, deny:Set}. */
function parseOverrides(json) {
  const grant = new Set();
  const deny = new Set();
  for (const [rawKey, value] of Object.entries(json && typeof json === 'object' ? json : {})) {
    const keys = isValidPermission(rawKey) ? [rawKey] : (LEGACY_ALIASES[rawKey] || []);
    for (const key of keys) (value ? grant : deny).add(key);
  }
  return { grant, deny };
}

function applyOverrides(rolePermissions, overridesJson) {
  const { grant, deny } = parseOverrides(overridesJson);
  const effective = new Set(rolePermissions);
  grant.forEach((p) => effective.add(p));
  deny.forEach((p) => effective.delete(p));
  return effective;
}

/**
 * Load the effective permission set for a staff session. `db` is the tenant
 * pool, so lookups are already confined to the session's organization.
 */
async function loadStaffPermissions(db, session) {
  const email = String(session?.email || '').trim().toLowerCase();
  if (!email) return new Set();

  const staff = await db.query(
    'SELECT role_key FROM staff_accounts WHERE email = $1 AND is_active = TRUE',
    [email]
  );
  if (!staff.rows.length) return new Set();
  const roleKey = staff.rows[0].role_key || DEFAULT_STAFF_ROLE_KEY;

  let rolePermissions;
  if (SYSTEM_ROLES[roleKey]) {
    rolePermissions = SYSTEM_ROLES[roleKey].permissions;
  } else {
    const role = await db.query('SELECT permissions FROM roles WHERE key = $1 AND org_id IS NOT NULL', [roleKey]);
    rolePermissions = sanitizePermissionList(role.rows[0]?.permissions);
  }

  const overrides = await db.query('SELECT permissions_json FROM role_policies WHERE staff_email = $1', [email]);
  return applyOverrides(rolePermissions, overrides.rows[0]?.permissions_json);
}

module.exports = {
  PERMISSIONS,
  ALL_PERMISSIONS,
  SYSTEM_ROLES,
  DEFAULT_STAFF_ROLE_KEY,
  LEGACY_ALIASES,
  roleKeyFromLegacyLabel,
  isValidPermission,
  sanitizePermissionList,
  applyOverrides,
  loadStaffPermissions,
};
