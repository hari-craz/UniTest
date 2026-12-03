'use strict';

const { runAsSystem, runInTenant } = require('./tenant');

class HttpError extends Error {
  constructor(status, message, code) {
    super(message);
    this.status = status;
    this.code = code;
    this.expose = true;
  }
}

const SLUG_PATTERN = /^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/;
const RESERVED_SLUGS = new Set(['platform', 'admin', 'api', 'www', 'app', 'login', 'static', 'files', 'health']);
const STATUS_CACHE_MS = 15 * 1000;

function normalizeSlug(value) {
  return String(value || '').trim().toLowerCase();
}

function validateSlug(slug) {
  if (!SLUG_PATTERN.test(slug)) {
    throw new HttpError(400, 'Organization code must be 3-40 characters: lowercase letters, digits and hyphens', 'INVALID_SLUG');
  }
  if (RESERVED_SLUGS.has(slug)) {
    throw new HttpError(400, 'That organization code is reserved', 'RESERVED_SLUG');
  }
}

function createOrgService(pool) {
  const statusCache = new Map(); // orgId -> { status, at }

  function invalidate(orgId) {
    if (orgId === undefined) statusCache.clear();
    else statusCache.delete(String(orgId));
  }

  const sys = (fn) => runAsSystem(fn);

  async function findBySlug(slug) {
    return sys(async () => {
      const r = await pool.query(
        `SELECT o.id, o.slug, o.name, o.plan_key, o.status, o.settings, o.created_at
         FROM organizations o WHERE o.slug = $1`,
        [normalizeSlug(slug)]
      );
      return r.rows[0] || null;
    });
  }

  async function findById(orgId) {
    return sys(async () => {
      const r = await pool.query(
        `SELECT o.id, o.slug, o.name, o.plan_key, o.status, o.settings, o.created_at, o.updated_at,
                p.name AS plan_name, p.max_students, p.max_staff, p.max_storage_bytes, p.features
         FROM organizations o JOIN plans p ON p.key = o.plan_key
         WHERE o.id = $1`,
        [Number(orgId)]
      );
      return r.rows[0] || null;
    });
  }

  /** Cheap, briefly cached "is this tenant allowed to operate?" check. */
  async function isActive(orgId) {
    const key = String(orgId);
    const hit = statusCache.get(key);
    if (hit && Date.now() - hit.at < STATUS_CACHE_MS) return hit.status === 'active';
    const org = await sys(async () => (await pool.query('SELECT status FROM organizations WHERE id = $1', [Number(orgId)])).rows[0]);
    const status = org?.status || 'missing';
    statusCache.set(key, { status, at: Date.now() });
    return status === 'active';
  }

  async function getUsage(orgId) {
    return runInTenant(orgId, async () => {
      const [students, staff, storage] = await Promise.all([
        pool.query('SELECT COUNT(*)::int AS n FROM students'),
        pool.query('SELECT COUNT(*)::int AS n FROM staff_accounts WHERE is_active = TRUE'),
        pool.query(`SELECT (COALESCE((SELECT SUM(size_bytes) FROM uploads), 0)
                          + COALESCE((SELECT SUM(size_bytes) FROM official_materials WHERE is_active = TRUE), 0))::bigint AS bytes`),
      ]);
      return { students: students.rows[0].n, staff: staff.rows[0].n, storageBytes: Number(storage.rows[0].bytes) };
    });
  }

  /**
   * Throw 402-style PLAN_LIMIT error if adding `adding` more of `kind`
   * ('students' | 'staff' | 'storageBytes') would exceed the org's plan.
   */
  async function assertWithinLimit(orgId, kind, adding = 1) {
    const org = await findById(orgId);
    if (!org) throw new HttpError(404, 'Organization not found', 'ORG_NOT_FOUND');
    const limitByKind = {
      students: org.max_students,
      staff: org.max_staff,
      storageBytes: org.max_storage_bytes === null ? null : Number(org.max_storage_bytes),
    };
    const limit = limitByKind[kind];
    if (limit === null || limit === undefined) return;
    const usage = await getUsage(orgId);
    if (usage[kind] + adding > Number(limit)) {
      throw new HttpError(
        403,
        `Your ${org.plan_name} plan allows ${kind === 'storageBytes' ? 'less storage than this upload needs' : `at most ${limit} ${kind}`}. Upgrade to add more.`,
        'PLAN_LIMIT'
      );
    }
  }

  return { findBySlug, findById, isActive, invalidate, getUsage, assertWithinLimit };
}

module.exports = { HttpError, createOrgService, normalizeSlug, validateSlug, SLUG_PATTERN };
