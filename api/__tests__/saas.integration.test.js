/**
 * Multi-tenancy + RBAC integration tests.
 *
 * Spawns the real API against a real PostgreSQL + Redis, so it exercises the
 * row-level-security isolation rather than mocks. Requires DB_HOST, DB_PORT,
 * DB_NAME, DB_USER, DB_PASSWORD and REDIS_URL in the environment (CI provides
 * service containers). The database should be empty/disposable.
 */

'use strict';

const assert = require('assert');
const crypto = require('crypto');
const { spawn } = require('child_process');
const path = require('path');

const PORT = Number(process.env.SAAS_TEST_PORT || 3911);
const BASE = `http://127.0.0.1:${PORT}`;
const run = crypto.randomBytes(3).toString('hex');
const PLATFORM = { email: `root-${run}@platform.test`, password: 'PlatformPass1' };

let server;

async function api(method, url, { token, body } = {}) {
  const res = await fetch(`${BASE}${url}`, {
    method,
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  let data = null;
  try { data = await res.json(); } catch (_e) { /* non-JSON */ }
  return { status: res.status, data };
}

async function startServer() {
  const required = ['DB_HOST', 'DB_PORT', 'DB_NAME', 'DB_USER', 'DB_PASSWORD', 'REDIS_URL'];
  const missing = required.filter((k) => !process.env[k]);
  if (missing.length) {
    console.log(`SKIP saas integration tests: missing ${missing.join(', ')}`);
    process.exit(0);
  }
  server = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], {
    env: {
      ...process.env,
      API_PORT: String(PORT),
      AUTH_PEPPER: 'test-pepper',
      FILE_URL_SIGNING_SECRET: 'test-signing-secret',
      RESYNC_TOKEN: 'test-resync',
      STAFF_DEFAULT_EMAIL: `staff-${run}@default.test`,
      STAFF_DEFAULT_PASSWORD: 'StaffPass1',
      SUPERADMIN_DEFAULT_EMAIL: `owner-${run}@default.test`,
      SUPERADMIN_DEFAULT_PASSWORD: 'OwnerPass1',
      UHV_STAFF_EMAIL: `uhv-${run}@default.test`,
      UHV_STAFF_PASSWORD: 'UhvPass123',
      PLATFORM_ADMIN_EMAIL: PLATFORM.email,
      PLATFORM_ADMIN_PASSWORD: PLATFORM.password,
      ALLOW_SELF_SIGNUP: 'true',
      STUDENTS_SYNC_ON_STARTUP: 'false',
      PASSWORD_HASH_ROUNDS: '10',
      UPLOAD_DIR: process.env.UPLOAD_DIR || require('os').tmpdir(),
      STUDENTS_FILE: path.join(__dirname, '..', '..', 'students-db.js'),
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let log = '';
  server.stdout.on('data', (d) => { log += d; });
  server.stderr.on('data', (d) => { log += d; });
  server.on('exit', (code) => { if (code) console.error(`server exited ${code}\n${log}`); });

  for (let i = 0; i < 120; i += 1) {
    try {
      const r = await fetch(`${BASE}/health`);
      if (r.ok && (await r.json()).db === 'ready') return;
    } catch (_e) { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`API did not become ready\n${log}`);
}

const login = async (email, password) => {
  const r = await api('POST', '/api/auth/staff/login', { body: { email, password } });
  assert.strictEqual(r.status, 200, `login ${email}: ${JSON.stringify(r.data)}`);
  return r.data.token;
};

async function main() {
  await startServer();

  // ── platform: create two tenants ───────────────────────────────────────
  const pt = (await api('POST', '/api/auth/platform/login', { body: PLATFORM })).data.token;
  assert(pt, 'platform login');

  const createOrg = async (slug, plan = 'enterprise') => {
    const r = await api('POST', '/platform/orgs', {
      token: pt,
      body: { slug, name: `Org ${slug}`, plan, ownerEmail: `owner@${slug}.test`, ownerName: 'Owner', ownerPassword: 'OwnerPass123' },
    });
    assert.strictEqual(r.status, 201, JSON.stringify(r.data));
    return r.data.org;
  };
  const slugA = `alpha-${run}`;
  const slugB = `beta-${run}`;
  const orgA = await createOrg(slugA);
  const orgB = await createOrg(slugB);
  const ownerA = await login(`owner@${slugA}.test`, 'OwnerPass123');
  const ownerB = await login(`owner@${slugB}.test`, 'OwnerPass123');

  // validation
  assert.strictEqual((await api('POST', '/platform/orgs', { token: pt, body: { slug: slugA, name: 'dup', ownerEmail: 'x@y.test', ownerName: 'x', ownerPassword: 'OwnerPass123' } })).status, 409, 'duplicate slug');
  assert.strictEqual((await api('POST', '/platform/orgs', { token: pt, body: { slug: 'Bad Slug!', name: 'x', ownerEmail: 'x@y.test', ownerName: 'x', ownerPassword: 'OwnerPass123' } })).status, 400, 'invalid slug');
  assert.strictEqual((await api('POST', '/platform/orgs', { token: pt, body: { slug: `gamma-${run}`, name: 'x', ownerEmail: `owner@${slugA}.test`, ownerName: 'x', ownerPassword: 'OwnerPass123' } })).status, 409, 'staff email is globally unique');
  assert.strictEqual((await api('GET', '/platform/orgs', { token: ownerA })).status, 403, 'tenant owner cannot use platform console');
  assert.strictEqual((await api('GET', '/platform/orgs')).status, 401, 'platform console needs auth');
  console.log('✓ platform creates organizations and validates input');

  // ── data isolation ─────────────────────────────────────────────────────
  for (const [tok, label] of [[ownerA, 'A'], [ownerB, 'B']]) {
    const s = await api('POST', '/admin/subjects', { token: tok, body: { code: 'MATH', name: `Math ${label}` } });
    assert.strictEqual(s.status, 200, 'same subject code allowed in both orgs: ' + JSON.stringify(s.data));
  }
  const importStudents = (tok, lines) => api('POST', '/admin/students/import', { token: tok, body: { section: 'A1', manualStudents: lines } });
  assert.strictEqual((await importStudents(ownerA, 'ROLL001|Alice A|CSE|A1\nROLL002|Aaron A|CSE|A1')).status, 200);
  assert.strictEqual((await importStudents(ownerB, 'ROLL001|Bob B|CSE|A1')).status, 200, 'same reg no allowed in different orgs');

  const studentsA = (await api('GET', '/admin/students', { token: ownerA })).data.students.map((s) => s.full_name).sort();
  const studentsB = (await api('GET', '/admin/students', { token: ownerB })).data.students.map((s) => s.full_name);
  assert.deepStrictEqual(studentsA, ['Aaron A', 'Alice A'], 'A sees only its students');
  assert.deepStrictEqual(studentsB, ['Bob B'], 'B sees only its students');

  const subjA = (await api('GET', '/admin/subjects', { token: ownerA })).data.subjects.find((s) => s.code === 'MATH');
  const subjB = (await api('GET', '/admin/subjects', { token: ownerB })).data.subjects.find((s) => s.code === 'MATH');
  assert.notStrictEqual(subjA.id, subjB.id);
  const cross = await api('PATCH', `/admin/subjects/${subjB.id}`, { token: ownerA, body: { name: 'hijacked' } });
  assert([403, 404].includes(cross.status), `cross-tenant subject edit must fail, got ${cross.status}`);
  assert.strictEqual((await api('GET', '/admin/subjects', { token: ownerB })).data.subjects.find((s) => s.code === 'MATH').name, 'Math B', 'B subject untouched');
  assert.strictEqual((await api('DELETE', '/admin/students/ROLL001', { token: ownerA })).status, 200);
  assert.strictEqual((await api('GET', '/admin/students', { token: ownerB })).data.students.length, 1, "deleting A's ROLL001 leaves B's");

  // students log in per organization
  const sl = (orgSlug, pw = 'ROLL002') => api('POST', '/api/auth/student/login', { body: { regNo: 'ROLL002', password: pw, orgSlug } });
  assert.strictEqual((await sl(slugA)).status, 200, 'student logs in with org code');
  assert.strictEqual((await sl(slugB)).status, 401, 'student unknown in other org');
  assert.strictEqual((await api('POST', '/api/auth/student/login', { body: { regNo: 'ROLL002', password: 'ROLL002' } })).status, 400, 'org code required once several orgs exist');
  const studentTok = (await sl(slugA)).data.token;
  assert.strictEqual((await api('GET', '/admin/students', { token: studentTok })).status, 403, 'student cannot reach admin API');
  console.log('✓ tenant data is isolated (queries, edits, deletes, student login)');

  // ── RBAC ───────────────────────────────────────────────────────────────
  const mkStaff = (tok, who, roleKey, extra = {}) => api('POST', '/admin/staff', { token: tok, body: { email: `${who}@${slugA}.test`, fullName: who, password: 'Password1', roleKey, ...extra } });
  assert.strictEqual((await mkStaff(ownerA, 'teach', 'teacher')).status, 200);
  const teacher = await login(`teach@${slugA}.test`, 'Password1');
  for (const [m, u] of [['GET', '/admin/staff'], ['GET', '/admin/subjects'], ['GET', '/admin/roles'], ['GET', '/superadmin/audit-logs'], ['POST', '/superadmin/database/wipe'], ['GET', '/org']]) {
    assert.strictEqual((await api(m, u, { token: teacher, body: m === 'POST' ? {} : undefined })).status, 403, `teacher blocked from ${m} ${u}`);
  }
  const me = (await api('GET', '/api/auth/me', { token: teacher })).data;
  assert.strictEqual(me.isAdmin, false);
  assert(me.permissions.includes('submissions.grade') && !me.permissions.includes('staff.manage'));

  // custom role: may manage staff but nothing else
  assert.strictEqual((await api('POST', '/admin/roles', { token: ownerA, body: { key: 'hr_team', name: 'HR', permissions: ['staff.manage', 'bogus.perm'] } })).status, 400, 'unknown permission rejected');
  const role = await api('POST', '/admin/roles', { token: ownerA, body: { key: 'hr_team', name: 'HR', permissions: ['staff.manage'] } });
  assert.strictEqual(role.status, 201, JSON.stringify(role.data));
  assert.strictEqual((await mkStaff(ownerA, 'hruser', 'hr_team')).status, 200);
  const hr = await login(`hruser@${slugA}.test`, 'Password1');
  assert.strictEqual((await api('GET', '/admin/staff', { token: hr })).status, 200, 'custom role grants staff.manage');
  assert.strictEqual((await api('GET', '/admin/subjects', { token: hr })).status, 403, 'custom role does not grant subjects.manage');
  assert.strictEqual((await api('GET', '/admin/roles', { token: hr })).status, 403, 'custom role does not grant roles.manage');

  // privilege-escalation guards
  const escalate = await mkStaff(hr, 'sneaky', 'org_admin');
  assert.strictEqual(escalate.status, 403, 'cannot grant a role with permissions you lack');
  assert.strictEqual((await mkStaff(hr, 'sneaky2', 'org_owner')).status, 403, 'cannot create an owner');
  assert.strictEqual((await api('POST', `/admin/staff/owner@${slugA}.test/reset-password`.replace('/reset-password', '/deactivate'), { token: hr })).status, 403, 'non-owner cannot deactivate an owner');
  assert.strictEqual((await api('PATCH', `/admin/staff/owner@${slugA}.test/reset-password`, { token: hr, body: { password: 'Hacked123' } })).status, 403, 'non-owner cannot reset an owner password');
  // per-user override cannot exceed the grantor's own permissions either
  assert.strictEqual((await api('POST', `/admin/role-policies/teach@${slugA}.test`, { token: ownerA, body: { permissions: { 'audit.view': true } } })).status, 200);
  assert.strictEqual((await api('GET', '/superadmin/audit-logs', { token: teacher })).status, 200, 'per-user grant takes effect immediately');
  assert.strictEqual((await api('POST', `/admin/role-policies/teach@${slugA}.test`, { token: ownerA, body: { permissions: { 'audit.view': false, 'submissions.grade': false } } })).status, 200);
  assert.strictEqual((await api('GET', '/superadmin/audit-logs', { token: teacher })).status, 403, 'per-user denial takes effect');
  // last-owner protection
  assert.strictEqual((await api('POST', `/admin/staff/owner@${slugA}.test/deactivate`, { token: ownerA })).status, 400, 'cannot deactivate yourself');
  // roles in use cannot be deleted; role change revokes the user's sessions
  assert.strictEqual((await api('DELETE', '/admin/roles/hr_team', { token: ownerA })).status, 409);
  assert.strictEqual((await api('PATCH', `/admin/staff/hruser@${slugA}.test`, { token: ownerA, body: { roleKey: 'teacher' } })).status, 200);
  assert.strictEqual((await api('GET', '/admin/staff', { token: hr })).status, 401, 'role change logs the user out');
  console.log('✓ RBAC: roles, custom roles, overrides, escalation and owner protections');

  // ── plans & limits ─────────────────────────────────────────────────────
  assert.strictEqual((await api('PUT', '/platform/plans/tiny', { token: pt, body: { name: 'Tiny', maxStudents: 2, maxStaff: 2, maxStorageBytes: 1000 } })).status, 200);
  const orgC = await createOrg(`tiny-${run}`, 'tiny');
  const ownerC = await login(`owner@tiny-${run}.test`, 'OwnerPass123');
  assert.strictEqual((await api('POST', '/admin/staff', { token: ownerC, body: { email: `t1@tiny-${run}.test`, fullName: 't1', password: 'Password1' } })).status, 200);
  const over = await api('POST', '/admin/staff', { token: ownerC, body: { email: `t2@tiny-${run}.test`, fullName: 't2', password: 'Password1' } });
  assert.strictEqual(over.status, 403);
  assert.strictEqual(over.data.code, 'PLAN_LIMIT', 'staff limit enforced');
  const tooMany = await api('POST', '/admin/students/import', { token: ownerC, body: { section: 'A1', manualStudents: 'S1|One|CSE|A1\nS2|Two|CSE|A1\nS3|Three|CSE|A1' } });
  assert.strictEqual(tooMany.data.code, 'PLAN_LIMIT', 'student limit enforced');
  assert.strictEqual((await api('PATCH', `/platform/orgs/${orgC.id}`, { token: pt, body: { plan: 'enterprise' } })).status, 200);
  assert.strictEqual((await api('POST', '/admin/staff', { token: ownerC, body: { email: `t2@tiny-${run}.test`, fullName: 't2', password: 'Password1' } })).status, 200, 'upgrade lifts the limit');
  const usage = (await api('GET', '/org', { token: ownerC })).data;
  assert.strictEqual(usage.usage.staff, 3);
  console.log('✓ plan limits enforced and lifted on upgrade');

  // ── lifecycle ──────────────────────────────────────────────────────────
  const liveA = (await api('GET', '/superadmin/active-users/live', { token: ownerA })).data.sessions;
  assert(liveA.length > 0 && liveA.every((s) => Number(s.orgId) === Number(orgA.id)), 'live sessions are per-org');

  assert.strictEqual((await api('POST', `/platform/orgs/${orgA.id}/suspend`, { token: pt })).status, 200);
  const susp = await api('GET', '/admin/staff', { token: ownerA });
  assert.strictEqual(susp.status, 403);
  assert.strictEqual(susp.data.code, 'ORG_SUSPENDED');
  assert.strictEqual((await api('POST', '/api/auth/staff/login', { body: { email: `owner@${slugA}.test`, password: 'OwnerPass123' } })).status, 403, 'suspended org cannot log in');
  assert.strictEqual((await sl(slugA)).status, 403, 'suspended org students cannot log in');
  assert.strictEqual((await api('GET', '/admin/staff', { token: ownerB })).status, 200, 'other orgs unaffected');
  assert.strictEqual((await api('POST', `/platform/orgs/${orgA.id}/activate`, { token: pt })).status, 200);
  assert.strictEqual((await api('GET', '/admin/staff', { token: ownerA })).status, 200, 'reactivated');

  // wipe is scoped to the caller's organization
  assert.strictEqual((await api('POST', '/superadmin/database/wipe', { token: ownerA, body: { confirmation: 'WIPE DATABASE' } })).status, 200);
  assert.strictEqual((await api('GET', '/admin/students', { token: ownerA })).data.students.length, 0, 'A wiped');
  assert.strictEqual((await api('GET', '/admin/students', { token: ownerB })).data.students.length, 1, 'B untouched by A wipe');
  // backups are org-stamped
  const bk = await api('POST', '/superadmin/database/backup', { token: ownerB });
  assert.strictEqual(bk.status, 200);
  assert.strictEqual((await api('POST', '/superadmin/database/restore', { token: ownerA, body: { backupId: bk.data.backup.id, confirmation: 'RESTORE DATABASE' } })).status, 404, "A cannot even see B's backups");

  // restore round trip: the owner can list their own backups, wipe, then restore
  const listed = await api('GET', '/superadmin/database/backups', { token: ownerB });
  assert.strictEqual(listed.status, 200);
  assert(listed.data.backups.some((b) => String(b.id) === String(bk.data.backup.id)), 'own backup is listed');
  assert((await api('GET', '/superadmin/database/backups', { token: ownerA })).data.backups.every((b) => String(b.id) !== String(bk.data.backup.id)), "A's list does not include B's backup");
  assert.strictEqual((await api('POST', '/superadmin/database/wipe', { token: ownerB, body: { confirmation: 'WIPE DATABASE' } })).status, 200);
  assert.strictEqual((await api('GET', '/admin/students', { token: ownerB })).data.students.length, 0, 'B wiped');
  const restored = await api('POST', '/superadmin/database/restore', { token: ownerB, body: { backupId: bk.data.backup.id, confirmation: 'RESTORE DATABASE' } });
  assert.strictEqual(restored.status, 200, JSON.stringify(restored.data));
  assert.strictEqual((await api('GET', '/admin/students', { token: ownerB })).data.students.length, 1, 'B restored from backup');

  // an owner can rename their own organization, and only their own
  const renamed = await api('PATCH', '/org', { token: ownerB, body: { name: 'Beta Renamed' } });
  assert.strictEqual(renamed.status, 200, JSON.stringify(renamed.data));
  assert.strictEqual((await api('GET', '/org', { token: ownerB })).data.org.name, 'Beta Renamed');
  assert.notStrictEqual((await api('GET', '/org', { token: ownerA })).data.org.name, 'Beta Renamed', 'A unaffected by B rename');
  assert.strictEqual((await api('PATCH', '/org', { token: ownerB, body: { name: '   ' } })).status, 400, 'empty name rejected');

  // self-service signup + public lookup
  const su = await api('POST', '/orgs/signup', { body: { slug: `self-${run}`, name: 'Self Serve', ownerEmail: `me@self-${run}.test`, ownerName: 'Me', ownerPassword: 'OwnerPass123' } });
  assert.strictEqual(su.status, 201, JSON.stringify(su.data));
  assert.strictEqual(su.data.org.plan_key, 'free');
  assert.strictEqual((await api('GET', `/orgs/lookup?slug=self-${run}`)).data.name, 'Self Serve');
  assert.strictEqual((await api('GET', '/orgs/lookup?slug=nope-nope')).status, 404);

  // platform deletion cascades
  assert.strictEqual((await api('DELETE', `/platform/orgs/${orgC.id}`, { token: pt, body: { confirmSlug: 'wrong' } })).status, 400);
  assert.strictEqual((await api('DELETE', `/platform/orgs/${orgC.id}`, { token: pt, body: { confirmSlug: `tiny-${run}` } })).status, 200);
  assert.strictEqual((await api('POST', '/api/auth/staff/login', { body: { email: `owner@tiny-${run}.test`, password: 'OwnerPass123' } })).status, 401, 'deleted org owner gone');
  console.log('✓ suspend/activate, scoped wipe/backup, signup, lookup, delete');

  console.log('\nAll SaaS integration tests passed');
}

main()
  .catch((err) => { console.error('\nFAILED:', err); process.exitCode = 1; })
  .finally(() => { if (server) server.kill(); });
