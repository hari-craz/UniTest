'use strict';

/**
 * Tenant isolation for the shared-schema multi-tenant model.
 *
 * Every tenant-owned table carries an `org_id` column protected by a Postgres
 * row-level-security policy that compares it to the `app.tenant` session
 * setting. This module owns that setting:
 *
 *   - `runInTenant(orgId, fn)`  → queries made inside `fn` only see/write that org
 *   - `runAsSystem(fn)`         → trusted code (login lookup, migrations, platform
 *                                 console) that may see every org
 *   - no context                → fail closed: queries see no tenant rows
 *
 * The context travels with AsyncLocalStorage, so existing `pool.query(...)`
 * call sites are isolated without having to thread an org id through them.
 */

const { AsyncLocalStorage } = require('async_hooks');

const als = new AsyncLocalStorage();
const SYSTEM = '*';
const APP_ROLE = 'unitest_app';

function normalizeTenant(orgId) {
  const value = String(orgId ?? '').trim();
  if (value === SYSTEM) return SYSTEM;
  if (/^[0-9]{1,18}$/.test(value)) return value;
  throw new Error(`Invalid tenant id: ${value}`);
}

function runInTenant(orgId, fn) {
  return als.run({ tenant: normalizeTenant(orgId) }, fn);
}

function runAsSystem(fn) {
  return als.run({ tenant: SYSTEM }, fn);
}

function currentTenant() {
  return als.getStore()?.tenant || '';
}

function currentOrgId() {
  const tenant = currentTenant();
  return tenant && tenant !== SYSTEM ? Number(tenant) : null;
}

/**
 * Wrap a pg Pool so every connection (a) drops to the non-owner, non-superuser
 * application role (RLS does not apply to superusers/owners) and (b) carries the
 * current tenant before any statement runs.
 */
function createTenantPool(rawPool, { appRole = APP_ROLE } = {}) {
  async function prepare(client) {
    const tenant = currentTenant(); // '' | '*' | digits — validated, safe to inline
    if (!client.__tenantReady) {
      await client.query(`SET ROLE "${appRole}"; SELECT set_config('app.tenant', '${tenant}', false)`);
      client.__tenantReady = true;
      client.__tenant = tenant;
    } else if (client.__tenant !== tenant) {
      await client.query(`SELECT set_config('app.tenant', '${tenant}', false)`);
      client.__tenant = tenant;
    }
    return client;
  }

  async function connect() {
    const client = await rawPool.connect();
    try {
      return await prepare(client);
    } catch (err) {
      client.release(err);
      throw err;
    }
  }

  async function query(text, params) {
    const client = await connect();
    try {
      return await client.query(text, params);
    } finally {
      client.release();
    }
  }

  return {
    query,
    connect,
    end: () => rawPool.end(),
    on: (...args) => rawPool.on(...args),
    raw: rawPool,
  };
}

module.exports = {
  APP_ROLE,
  SYSTEM,
  runInTenant,
  runAsSystem,
  currentTenant,
  currentOrgId,
  createTenantPool,
};
