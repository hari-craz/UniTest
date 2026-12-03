# Migration from the multi-page site to React

Branch `ccr-cced62cb-muwtuh`. The old HTML, CSS and JS files are still in the repository root so you can
compare. They are no longer served by the Docker stack. Once you have approved the result they move to `legacy/`.

## Old file to new file

| Old | New |
|---|---|
| `splash.html`, `splash.css`, `splash.js` | `src/pages/Splash.jsx`, `Splash.css` (route `/`) |
| `index.html` (portal page) | `src/pages/Landing.jsx` (`/landing`) and the student app below |
| `login.html`, `login.css`, `login.js` | `src/pages/Login.jsx`, `components/auth/`, `hooks/useLogin.js` (`/login`) |
| `student-login.html` / `.css` / `.js` | `src/pages/StudentLogin.jsx` (`/login/student`) |
| `staff-login.html` / `.css` / `.js` | `src/pages/StaffLogin.jsx` (`/login/staff`) |
| `superadmin-login.html` / `.css` / `.js` | `src/pages/AdminLogin.jsx` (`/login/admin`) |
| `platform-login.html` / `platform-login.js` | `src/pages/PlatformLogin.jsx` (`/platform/login`) |
| `org-signup.html` | `src/pages/Signup.jsx` (`/signup`) |
| `index.html`, `student.css`, `student.js` (student app) | `src/pages/student/` (`/student`, `/student/results`, `/student/messages`, `/student/profile`), `components/student/`, `context/StudentContext.jsx`, `services/studentApi.js` |
| `staff-dashboard.html` / `.css` / `.js` | `src/pages/staff/` (`/staff`, `tracker`, `records`, `ppt`, `marks`), `components/staff/`, `context/StaffContext.jsx`, `services/staffApi.js` |
| `grade.html` / `.css` / `.js` | `src/pages/staff/GradePage.jsx` (`/staff/grade/:id`) |
| `superadmin-dashboard.html` / `.css` / `.js`, `saas-admin.js` | `src/pages/admin/` (`/admin`, `staff`, `assignments`, `passwords`, `roles`, `operations`), `components/admin/`, `services/adminApi.js` |
| `platform.html` / `.css` / `.js` | `src/pages/platform/PlatformPage.jsx` (`/platform`), `services/platformApi.js` |
| `students-db.js` (loaded in the browser) | removed from the front end (see below). The API still reads its own copy |
| `nginx/default.conf`, `nginx/Dockerfile` | rewritten: multi-stage build, SPA fallback, redirects for old URLs |
| (new) | `styles/tokens.css`, `styles/global.css`, `components/ui/`, `components/layout/`, `hooks/`, `data/navigation.js`, `vercel.json` |

Not part of the front end and untouched: `api/`, `generate-students-list.js`, `local-dev.js`, `verify-local.js`,
`smoke-new-endpoints.ps1`, `docker-compose.yml`.

## Unchanged on purpose

Every API endpoint, request field name and response shape. The session storage keys
(`chemtest_student`, `chemtest_staff`, `chemtest_superadmin`, `unitest_platform`, `chemtest_prelogin_ok`) and the
local keys (`unitest_org`, `chemtest_staff_email`, `unitest_theme`), so people who are signed in stay signed in.

## Behaviour that is different

Things you might notice, and why.

**Removed**
* **No student records in the browser.** `students-db.js` is no longer shipped to browsers; it held a whole class list. You asked for this.
* **Hard-coded names.** Staff names for Chemistry and UHV that were written into the staff page are gone; names come from the API.
* **The 1.2 second sign-in delay and shake animation** on the staff login.
* **The old PPT portal URLs** and the `chemtest_ppt_staff` fallback; old `/ppt-*.html` links go to staff login.
* **`currentGradeId` in storage.** The grade page is now `/staff/grade/:id`, so it can be linked, refreshed and used with the back button.

**Changed**
* **Splash** shows once per browser tab, then sign-in links go straight to the login page.
* **Staff pages refresh every 15 seconds** (the old page polled every 500 ms).
* **Hand-entered AL and SSA marks** are stored by the server as pseudo-submissions. They no longer appear in the tracker, records or KPI counts. They are still on the Marks page.
* **"Clear tracker"** archives every subject, which is what the server always did. The dialog now says so.
* **Announcements to "subject"** default to the subject you have selected.
* **Student results** show the subject name next to each test.
* **"Mark as read"** only appears on unread messages. Opening a material falls back to a download if it cannot be previewed.
* **Questions to staff** only list subjects that have a teacher assigned.
* **Uploads are tagged with their subject.** Without it a teacher could not open a student's answer sheet (403). This also fixes the old site for newly uploaded files.
* **Admin filters** for department and section are built from your data instead of fixed A3/A7 lists.
* **Admin staff quick-action form** is replaced by actions on each person's row. The staff email field must be a valid email.
* **Backups:** create, list, download and restore are in the UI; wiping organization data sits in a type-to-confirm danger zone for owners.
* **Per-person permission exceptions**, **signing a live user out**, and **renaming the organization** are now in the UI (they were API-only).
* **Destructive actions** (delete a student, organization, role, wipe, restore) ask you to confirm in a dialog, some by typing a phrase. There are no browser `alert` or `confirm` calls.

## Added

Dark mode, command palette (Ctrl/Cmd K), toasts, skeleton loading, bottom tab bar on phones, the public `/landing` page,
and the redirect table in nginx for old bookmarks.

## Not migrated

* Nothing from the old pages is missing functionally, with one exception: the old admin page had a free-form JSON editor for permission overrides. It is replaced by the exceptions form on the Roles page.
* The API's `PATCH /org` accepts a free-form `settings` object that no screen edits yet.
* No charts library: the dashboards use small inline SVG for real numbers only.

## Fixed in the API while migrating

Found by testing the new screens against a real database. All three have tests or were checked end to end.

1. **Restoring a backup failed** for any organization with JSON array data such as submission images.
2. **File ownership was lost on wipe or restore**, so every uploaded file became unreadable (403). Backups now include the `uploads` table. Backups made before this fix restore without file ownership, so make a fresh backup.
3. **Renaming an organization (`PATCH /org`) was rejected** by row-level security.
4. Added `GET /superadmin/database/backups` so the UI can list backups.
5. `POST /student/notes` had a broken INSERT (fixed earlier).

## Checked

Chromium against the real API, on the production build served by nginx: sign-in for every role, the student, staff, admin and platform
consoles, the landing page, plan and backup flows, a restricted role, dark mode, and phone widths (360, 375, 768) with no horizontal scroll.
The API integration suite (`npm run test:saas`) passes.

Not checked: the Docker image build itself (no Docker daemon was available here; the nginx config and the built app were tested directly
with nginx 1.24), a real Vercel deploy, and widths above 1440.
