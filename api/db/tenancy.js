'use strict';

/**
 * Idempotent migration that turns the single-institution schema into a
 * shared-schema multi-tenant one. Safe to run on every startup.
 *
 *  1. platform tables: plans, organizations, roles, platform_admins
 *  2. `org_id` on every tenant table (existing rows → the default organization)
 *  3. per-org uniqueness (students/auth/quotas keyed by (org_id, reg_no), subject code per org)
 *  4. row-level security on every tenant table, enforced for the app role
 *
 * Must run on the OWNER connection (not the tenant pool).
 */

const { APP_ROLE } = require('../lib/tenant');
const { roleKeyFromLegacyLabel } = require('../lib/rbac');

/** Tables whose rows belong to exactly one organization. */
const TENANT_TABLES = [
  'students',
  'student_auth',
  'student_password_history',
  'staff_accounts',
  'role_policies',
  'subjects',
  'staff_subject_assignments',
  'student_subject_assignments',
  'student_staff_subject_assignments',
  'uploads',
  'submissions',
  'student_storage_quotas',
  'official_materials',
  'broadcast_messages',
  'student_message_reads',
  'qa_threads',
  'qa_messages',
  'system_backups',
  'roles',
];

/** Tenant tables where org_id may be NULL (platform-level events). */
const NULLABLE_ORG_TABLES = ['audit_logs'];

/** Tables whose primary key must become (org_id, reg_no). */
const REG_NO_KEYED_TABLES = ['students', 'student_auth', 'student_storage_quotas'];

const DEFAULT_PLANS = [
  { key: 'free', name: 'Free', maxStudents: 50, maxStaff: 3, maxStorageBytes: 1 * 1024 ** 3 },
  { key: 'pro', name: 'Pro', maxStudents: 1000, maxStaff: 50, maxStorageBytes: 50 * 1024 ** 3 },
  { key: 'enterprise', name: 'Enterprise', maxStudents: null, maxStaff: null, maxStorageBytes: null },
];

const q = (ident) => `"${String(ident).replace(/"/g, '""')}"`;

async function createRolesTable(c) {
  await c.query(`
    CREATE TABLE IF NOT EXISTS roles (
      id BIGSERIAL PRIMARY KEY,
      org_id BIGINT,
      key TEXT NOT NULL,
      name TEXT NOT NULL,
      description TEXT,
      permissions JSONB NOT NULL DEFAULT '[]'::jsonb,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`);
  await c.query('CREATE UNIQUE INDEX IF NOT EXISTS uq_roles_org_key ON roles (org_id, key)');
}

async function createPlatformTables(c) {
  await c.query(`
    CREATE OR REPLACE FUNCTION app_current_org() RETURNS BIGINT AS $$
      SELECT CASE WHEN t ~ '^[0-9]+$' THEN t::bigint ELSE NULL END
      FROM (SELECT COALESCE(current_setting('app.tenant', true), '') AS t) s
    $$ LANGUAGE sql STABLE`);

  await c.query(`
    CREATE OR REPLACE FUNCTION app_org_visible(row_org BIGINT) RETURNS BOOLEAN AS $$
      SELECT CASE
        WHEN t = '*' THEN TRUE
        WHEN t ~ '^[0-9]+$' THEN row_org IS NOT NULL AND row_org = t::bigint
        ELSE FALSE
      END
      FROM (SELECT COALESCE(current_setting('app.tenant', true), '') AS t) s
    $$ LANGUAGE sql STABLE`);

  await c.query(`
    CREATE OR REPLACE FUNCTION app_is_system() RETURNS BOOLEAN AS $$
      SELECT COALESCE(current_setting('app.tenant', true), '') = '*'
    $$ LANGUAGE sql STABLE`);

  await c.query(`
    CREATE TABLE IF NOT EXISTS plans (
      key TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      max_students INT,
      max_staff INT,
      max_storage_bytes BIGINT,
      features JSONB NOT NULL DEFAULT '{}'::jsonb,
      is_active BOOLEAN NOT NULL DEFAULT TRUE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`);

  await c.query(`
    CREATE TABLE IF NOT EXISTS organizations (
      id BIGSERIAL PRIMARY KEY,
      slug TEXT NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$'),
      name TEXT NOT NULL,
      plan_key TEXT NOT NULL REFERENCES plans(key),
      status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended')),
      settings JSONB NOT NULL DEFAULT '{}'::jsonb,
      suspended_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`);

  await c.query(`
    CREATE TABLE IF NOT EXISTS platform_admins (
      email TEXT PRIMARY KEY,
      full_name TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      is_active BOOLEAN NOT NULL DEFAULT TRUE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`);

  for (const p of DEFAULT_PLANS) {
    await c.query(
      `INSERT INTO plans (key, name, max_students, max_staff, max_storage_bytes)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (key) DO NOTHING`,
      [p.key, p.name, p.maxStudents, p.maxStaff, p.maxStorageBytes]
    );
  }

  await createRolesTable(c);
}

async function ensureDefaultOrganization(c, { slug, name }) {
  const found = await c.query('SELECT id FROM organizations ORDER BY id ASC LIMIT 1');
  if (found.rows.length) return Number(found.rows[0].id);
  // Existing single-tenant deployments keep running unrestricted.
  const created = await c.query(
    `INSERT INTO organizations (slug, name, plan_key) VALUES ($1, $2, 'enterprise') RETURNING id`,
    [slug, name]
  );
  return Number(created.rows[0].id);
}

async function addOrgColumn(c, table, defaultOrgId, { nullable }) {
  await c.query(`ALTER TABLE ${q(table)} ADD COLUMN IF NOT EXISTS org_id BIGINT`);
  if (!nullable) {
    await c.query(`UPDATE ${q(table)} SET org_id = $1 WHERE org_id IS NULL`, [defaultOrgId]);
    await c.query(`ALTER TABLE ${q(table)} ALTER COLUMN org_id SET NOT NULL`);
  } else {
    // Audit rows written before multi-tenancy belong to the default org.
    await c.query(`UPDATE ${q(table)} SET org_id = $1 WHERE org_id IS NULL AND actor NOT LIKE 'platform:%'`, [defaultOrgId]);
  }
  await c.query(`ALTER TABLE ${q(table)} ALTER COLUMN org_id SET DEFAULT app_current_org()`);

  const fk = `fk_${table}_org`;
  const exists = await c.query('SELECT 1 FROM pg_constraint WHERE conname = $1', [fk]);
  if (!exists.rows.length) {
    await c.query(`ALTER TABLE ${q(table)} ADD CONSTRAINT ${q(fk)} FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE`);
  }
  await c.query(`CREATE INDEX IF NOT EXISTS ${q(`idx_${table}_org`)} ON ${q(table)} (org_id)`);
}

/** students/auth/quotas: (reg_no) → (org_id, reg_no), re-pointing every dependent FK. */
async function convertRegNoKeysToPerOrg(c) {
  const pk = await c.query(
    `SELECT cardinality(conkey) AS n FROM pg_constraint
     WHERE conrelid = 'students'::regclass AND contype = 'p'`
  );
  if (!pk.rows.length || Number(pk.rows[0].n) !== 1) return; // already converted

  const fks = await c.query(
    `SELECT con.conname,
            con.conrelid::regclass::text AS tbl,
            (SELECT attname FROM pg_attribute WHERE attrelid = con.conrelid AND attnum = con.conkey[1]) AS col,
            con.confdeltype AS del
     FROM pg_constraint con
     WHERE con.confrelid = 'students'::regclass AND con.contype = 'f'`
  );

  for (const fk of fks.rows) {
    await c.query(`ALTER TABLE ${fk.tbl} DROP CONSTRAINT ${q(fk.conname)}`);
  }
  for (const table of REG_NO_KEYED_TABLES) {
    const pkName = (await c.query(
      `SELECT conname FROM pg_constraint WHERE conrelid = $1::regclass AND contype = 'p'`, [table]
    )).rows[0]?.conname;
    if (pkName) await c.query(`ALTER TABLE ${q(table)} DROP CONSTRAINT ${q(pkName)}`);
    await c.query(`ALTER TABLE ${q(table)} ADD PRIMARY KEY (org_id, reg_no)`);
  }
  for (const fk of fks.rows) {
    // Child tables got org_id above. uploads keeps its old "SET NULL" semantics column-wise.
    const action = fk.del === 'n' ? `SET NULL (${q(fk.col)})` : (fk.del === 'c' ? 'CASCADE' : 'NO ACTION');
    await c.query(
      `ALTER TABLE ${fk.tbl}
         ADD CONSTRAINT ${q(`fk_${fk.tbl.replace(/"/g, '')}_${fk.col}_student`)}
         FOREIGN KEY (org_id, ${q(fk.col)}) REFERENCES students (org_id, reg_no) ON DELETE ${action}`
    );
  }
}

async function convertSubjectCodeUniquenessToPerOrg(c) {
  const old = await c.query(
    `SELECT conname FROM pg_constraint
     WHERE conrelid = 'subjects'::regclass AND contype = 'u' AND cardinality(conkey) = 1
       AND (SELECT attname FROM pg_attribute WHERE attrelid = conrelid AND attnum = conkey[1]) = 'code'`
  );
  for (const row of old.rows) {
    await c.query(`ALTER TABLE subjects DROP CONSTRAINT ${q(row.conname)}`);
  }
  await c.query('CREATE UNIQUE INDEX IF NOT EXISTS uq_subjects_org_code ON subjects (org_id, code)');
}

async function enableRowLevelSecurity(c) {
  const protectedTables = [...TENANT_TABLES, ...NULLABLE_ORG_TABLES];
  for (const table of protectedTables) {
    await c.query(`ALTER TABLE ${q(table)} ENABLE ROW LEVEL SECURITY`);
    await c.query(`ALTER TABLE ${q(table)} FORCE ROW LEVEL SECURITY`);
    await c.query(`DROP POLICY IF EXISTS tenant_isolation ON ${q(table)}`);
    await c.query(
      `CREATE POLICY tenant_isolation ON ${q(table)}
         USING (app_org_visible(org_id)) WITH CHECK (app_org_visible(org_id))`
    );
  }

  // organizations: a tenant sees only its own row; the platform ('*') sees all.
  await c.query('ALTER TABLE organizations ENABLE ROW LEVEL SECURITY');
  await c.query('ALTER TABLE organizations FORCE ROW LEVEL SECURITY');
  await c.query('DROP POLICY IF EXISTS tenant_isolation ON organizations');
  await c.query(`CREATE POLICY tenant_isolation ON organizations
                   USING (app_org_visible(id)) WITH CHECK (app_is_system())`);

  // platform_admins: system context only.
  await c.query('ALTER TABLE platform_admins ENABLE ROW LEVEL SECURITY');
  await c.query('ALTER TABLE platform_admins FORCE ROW LEVEL SECURITY');
  await c.query('DROP POLICY IF EXISTS system_only ON platform_admins');
  await c.query('CREATE POLICY system_only ON platform_admins USING (app_is_system()) WITH CHECK (app_is_system())');

  // plans: readable by everyone, writable by the platform only.
  await c.query('ALTER TABLE plans ENABLE ROW LEVEL SECURITY');
  await c.query('ALTER TABLE plans FORCE ROW LEVEL SECURITY');
  await c.query('DROP POLICY IF EXISTS plans_read ON plans');
  await c.query('DROP POLICY IF EXISTS plans_write ON plans');
  await c.query('CREATE POLICY plans_read ON plans FOR SELECT USING (TRUE)');
  await c.query('CREATE POLICY plans_write ON plans FOR ALL USING (app_is_system()) WITH CHECK (app_is_system())');
}

async function ensureAppRole(c) {
  await c.query(`DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = '${APP_ROLE}') THEN
      CREATE ROLE ${q(APP_ROLE)} NOLOGIN NOSUPERUSER NOBYPASSRLS;
    END IF;
  END $$`);
  await c.query(`GRANT ${q(APP_ROLE)} TO CURRENT_USER`);
  await c.query(`GRANT USAGE ON SCHEMA public TO ${q(APP_ROLE)}`);
  // Deliberately no TRUNCATE: it ignores row-level security.
  await c.query(`GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO ${q(APP_ROLE)}`);
  await c.query(`GRANT USAGE, SELECT, UPDATE ON ALL SEQUENCES IN SCHEMA public TO ${q(APP_ROLE)}`);
  await c.query(`GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO ${q(APP_ROLE)}`);
}

/**
 * @param {import('pg').Pool} ownerPool  raw pool connected as the schema owner
 * @returns {Promise<{defaultOrgId:number}>}
 */
async function applyTenancyMigration(ownerPool, { defaultOrgSlug, defaultOrgName }) {
  const client = await ownerPool.connect();
  try {
    await client.query('SELECT pg_advisory_lock(7351001)');
    await client.query('BEGIN');

    await createPlatformTables(client);
    const defaultOrgId = await ensureDefaultOrganization(client, { slug: defaultOrgSlug, name: defaultOrgName });

    await client.query('ALTER TABLE staff_accounts ADD COLUMN IF NOT EXISTS role_key TEXT');
    const legacy = await client.query('SELECT email, role FROM staff_accounts WHERE role_key IS NULL');
    for (const row of legacy.rows) {
      await client.query('UPDATE staff_accounts SET role_key = $1 WHERE email = $2', [roleKeyFromLegacyLabel(row.role), row.email]);
    }
    await client.query("ALTER TABLE staff_accounts ALTER COLUMN role_key SET DEFAULT 'teacher'");
    await client.query('ALTER TABLE staff_accounts ALTER COLUMN role_key SET NOT NULL');

    for (const table of TENANT_TABLES) await addOrgColumn(client, table, defaultOrgId, { nullable: false });
    for (const table of NULLABLE_ORG_TABLES) await addOrgColumn(client, table, defaultOrgId, { nullable: true });

    await convertRegNoKeysToPerOrg(client);
    await convertSubjectCodeUniquenessToPerOrg(client);
    await enableRowLevelSecurity(client);
    await ensureAppRole(client);

    await client.query('COMMIT');
    return { defaultOrgId };
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    await client.query('SELECT pg_advisory_unlock(7351001)').catch(() => {});
    client.release();
  }
}

module.exports = {
  TENANT_TABLES,
  NULLABLE_ORG_TABLES,
  DEFAULT_PLANS,
  applyTenancyMigration,
};
