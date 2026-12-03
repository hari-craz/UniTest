# UniTest as a multi-tenant SaaS

UniTest now serves many institutions ("organizations") from one deployment, with
isolated data, plan limits and role-based access control.

## Who can do what

| Layer | Identity | Signs in at | Scope |
|---|---|---|---|
| **Platform** | `platform_admins` (the SaaS operator) | `/platform-login.html` | All organizations: create, suspend, change plan, delete, edit plans |
| **Organization staff** | `staff_accounts`, one role each | `/login.html` | One organization |
| **Students** | `students` | `/login.html` or `/student-login.html` + institution code | One organization, own data only |

### Organization roles

Built-in roles are fixed; owners/admins can add **custom roles** from
*Staff & Imports → Roles & Permissions* (or `POST /admin/roles`).

| Permission | Owner | Admin | Teacher |
|---|:-:|:-:|:-:|
| `org.manage` – edit org profile/settings | ✔ | | |
| `database.restore`, `database.wipe` | ✔ | | |
| `org.usage.view`, `staff.manage`, `roles.manage` | ✔ | ✔ | |
| `students.manage`, `students.passwords`, `subjects.manage`, `assignments.manage` | ✔ | ✔ | |
| `data.view_all`, `audit.view`, `sessions.manage`, `analytics.view`, `database.backup` | ✔ | ✔ | |
| `materials.manage`, `messages.broadcast`, `submissions.grade`, `reports.export` | ✔ | ✔ | ✔ |

A staff member's effective permissions = **role** + per-user grants − per-user
denials (`POST /admin/role-policies/:email`; legacy keys such as `viewAuditLogs`
are still understood). Teachers still only see the students/subjects they are
assigned to unless they hold `data.view_all`.

Safeguards, all enforced server-side:

* **No privilege escalation** – nobody can create a role, assign a role or grant an
  override containing permissions they do not hold themselves.
* **Owners are protected** – only an owner can create, edit, reset or remove another
  owner, and an organization can never lose its last active owner.
* Changing a person's role, resetting their password or deactivating them **revokes
  their live sessions** immediately.
* The UI hides controls a user cannot use, but the API is the real gate: every
  admin route is `requirePermission(...)`, and denials return `403 MISSING_PERMISSION`.

## How tenant isolation works

Shared schema, with **PostgreSQL row-level security** as the safety net:

1. Every tenant table has `org_id NOT NULL DEFAULT app_current_org()` and an RLS
   policy `app_org_visible(org_id)` (`ENABLE` + `FORCE`).
2. After authentication, `requireAuth` binds the request to the session's
   organization using `AsyncLocalStorage` (`lib/tenant.js`). The pool wrapper sets
   `app.tenant` on the connection before each statement, so **every existing
   `pool.query` is automatically confined to that organization** – there is no
   per-query `WHERE org_id = …` to forget.
3. The app connects as the owner but immediately `SET ROLE unitest_app`, a
   non-superuser role without `BYPASSRLS` and **without `TRUNCATE`** (which ignores
   RLS). DDL/migrations use a separate owner pool.
4. **Fail closed**: a query with no tenant context sees nothing. Trusted code that
   must cross tenants (login lookup, platform console, upload cleanup) opts in with
   `runAsSystem(...)`.
5. On every startup the API refuses to boot unless it can prove the app role bypasses
   nothing and a context-less query sees zero tenant rows.

Per-organization uniqueness: `(org_id, reg_no)` for students/auth/quotas and
`(org_id, code)` for subjects, so two colleges can both have student `ROLL001` or
subject `MATH`. Staff and platform emails are **globally unique** (the email is the
login identity and selects the organization).

## Plans & limits

`plans` define `max_students`, `max_staff`, `max_storage_bytes` (`NULL` = unlimited).
Defaults: **free** (50 / 3 / 1 GB), **pro** (1000 / 50 / 50 GB), **enterprise**
(unlimited). Limits are enforced when creating/activating staff, importing students
and uploading files (`403 PLAN_LIMIT`). Operators edit plans and move organizations
between them in the platform console. There is **no billing/payment integration** –
plan changes are made by the operator.

## Organization lifecycle

* Operators create organizations in the console (or enable `ALLOW_SELF_SIGNUP=true`
  for `/org-signup.html`, which creates a Free-plan org with the registrant as owner).
* **Suspend** blocks logins and rejects existing sessions within ~15 s (status cache);
  **Activate** restores access with data intact.
* **Delete** (type the org code to confirm) cascades all of that organization's rows.
  Uploaded files on disk are removed by the regular orphan-file cleanup after
  `RETENTION_DAYS`.
* Backup/restore/wipe are **per organization**. Restore only accepts a backup made by
  the same organization.

## Configuration

See `.env.example`:

| Variable | Purpose |
|---|---|
| `DEFAULT_ORG_SLUG`, `DEFAULT_ORG_NAME` | Organization that adopts all pre-existing data on first upgrade |
| `PLATFORM_ADMIN_EMAIL`, `PLATFORM_ADMIN_PASSWORD`, `PLATFORM_ADMIN_NAME` | Operator account (password preserved if the account exists). Leave empty to disable the console |
| `ALLOW_SELF_SIGNUP` | Public registration of new organizations (default `false`) |

The database user must be allowed to `CREATE ROLE` and `SET ROLE`. The stock `postgres`
image's `POSTGRES_USER` (a superuser) is, and is what the test suite uses. A
non-superuser with `CREATEROLE` should also work but has not been tested.

## Upgrading an existing deployment

Nothing to run by hand. On startup the migration (`db/tenancy.js`, idempotent):
creates the platform tables, adds `org_id`, assigns **all existing rows to the default
organization (Enterprise plan, unrestricted)**, maps the old `Super Admin` role to
`org_owner` and others to `teacher`, converts keys to per-organization, enables RLS
and creates the app role. Existing students keep their passwords; legacy
`role_policies` keep working. Active sessions created before the upgrade are asked to
sign in again. While only one organization exists, student login works without an
institution code.

## Known limits / not included

* **No billing** (Stripe etc.), per-tenant subdomains or custom domains: tenants are
  identified by the institution code entered at login.
* **Uploaded files share one storage directory** under random names; isolation is by
  database rows plus authorization, not by per-tenant folders or buckets.
* The bundled `students-db.js` list, `STUDENTS_SYNC_ON_STARTUP`, and
  `/students/resync` apply to the default organization only.
* Organization settings in the UI only cover the display name (`PATCH /org` also accepts a
  free-form `settings` object that nothing reads yet).
* `api/__tests__/auth.integration.test.js` predates this work and calls routes without
  the `/api` prefix, so it does not pass against the current server regardless of
  tenancy.

## Tests

`npm run test:saas` (in `api/`) spawns the real API against a real PostgreSQL + Redis
(set `DB_*` and `REDIS_URL`; CI provides service containers) and covers isolation,
RBAC, escalation guards, plan limits, suspension and scoped wipe/backup.
