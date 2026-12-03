'use strict';

/**
 * Write a structured audit log entry to the database.
 */
async function writeAuditLog(pool, { actor, action, targetType, targetId, beforeJson = null, afterJson = null, orgId = undefined }) {
  try {
    await pool.query(
      // org_id defaults to the current tenant; platform-level events pass orgId explicitly (or null).
      `INSERT INTO audit_logs (actor, action, target_type, target_id, before_json, after_json, org_id)
       VALUES ($1, $2, $3, $4, $5::jsonb, $6::jsonb, CASE WHEN $7::boolean THEN $8::bigint ELSE app_current_org() END)`,
      [
        String(actor || ''),
        String(action || ''),
        String(targetType || ''),
        targetId === undefined || targetId === null ? null : String(targetId),
        beforeJson ? JSON.stringify(beforeJson) : null,
        afterJson ? JSON.stringify(afterJson) : null,
        orgId !== undefined,
        orgId === undefined ? null : orgId,
      ]
    );
  } catch (err) {
    console.warn('[AUDIT] Failed to write audit log:', err.message);
  }
}

module.exports = { writeAuditLog };
