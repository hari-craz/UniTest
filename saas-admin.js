/**
 * SaaS add-on for the admin console: shows the organization, hides what the
 * signed-in user's role cannot use, renders plan usage and manages roles.
 *
 * The server is the real gatekeeper (every route checks permissions); hiding UI
 * here is only about not showing controls that would return 403.
 */
(() => {
    let session = null;
    try { session = JSON.parse(sessionStorage.getItem('chemtest_superadmin') || 'null'); } catch (_e) { /* ignore */ }
    if (!session?.token) return; // dashboard script redirects to login

    const $ = (id) => document.getElementById(id);
    const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

    async function api(url, options = {}) {
        const res = await fetch(url, {
            ...options,
            headers: { Authorization: `Bearer ${session.token}`, ...(options.headers || {}) },
        });
        const body = await res.json().catch(() => ({}));
        if (res.status === 401) {
            sessionStorage.removeItem('chemtest_superadmin');
            window.location.replace('superadmin-login.html');
            throw new Error('Unauthorized');
        }
        if (!res.ok) throw new Error(body?.error || `Request failed (${res.status})`);
        return body;
    }

    let permissions = new Set(session.permissions || []);
    const can = (perm) => permissions.has(perm);
    const canAny = (list) => String(list || '').split(/\s+/).filter(Boolean).some(can);

    function applyPermissionGates() {
        document.querySelectorAll('[data-perm]').forEach((el) => {
            el.style.display = canAny(el.dataset.perm) ? '' : 'none';
        });
        // Hide whole dropdown groups whose entries are all hidden.
        document.querySelectorAll('.nav-dropdown').forEach((dd) => {
            const visible = Array.from(dd.querySelectorAll('.nav-sub-btn')).some((b) => b.style.display !== 'none');
            const group = dd.closest('.nav-group');
            if (group && !visible && !group.querySelector('[data-perm]')) group.style.display = 'none';
        });
    }

    function fmtBytes(n) {
        if (n === null || n === undefined) return 'Unlimited';
        const units = ['B', 'KB', 'MB', 'GB', 'TB'];
        let v = Number(n); let i = 0;
        while (v >= 1024 && i < units.length - 1) { v /= 1024; i += 1; }
        return `${v.toFixed(v >= 10 || i === 0 ? 0 : 1)} ${units[i]}`;
    }

    function usageRow(label, used, limit, format = (x) => x) {
        const pct = limit ? Math.min(100, Math.round((used / limit) * 100)) : 0;
        const cls = pct >= 100 ? 'full' : pct >= 80 ? 'warn' : '';
        return `<div class="usage-row">
            <div style="display:flex;justify-content:space-between;"><span>${esc(label)}</span>
            <span class="meta">${esc(format(used))} / ${limit === null ? 'Unlimited' : esc(format(limit))}</span></div>
            ${limit ? `<div class="usage-bar ${cls}"><span style="width:${pct}%"></span></div>` : ''}
        </div>`;
    }

    async function renderUsage() {
        if (!can('org.usage.view')) return;
        try {
            const { plan, usage } = await api('/api/org');
            $('planUsageBody').innerHTML =
                `<div class="meta" style="margin-bottom:12px;">Current plan: <strong>${esc(plan.name)}</strong></div>` +
                usageRow('Students', usage.students, plan.limits.students) +
                usageRow('Active staff', usage.staff, plan.limits.staff) +
                usageRow('Storage', usage.storageBytes, plan.limits.storageBytes, fmtBytes);
            $('plan-usage').style.display = '';
        } catch (_e) { /* usage card is optional */ }
    }

    // ── roles ──────────────────────────────────────────────────────────────
    let catalog = [];

    function permCheckboxes() {
        $('rolePermGrid').innerHTML = catalog.map((p) => `
            <label><input type="checkbox" value="${esc(p.key)}" ${can(p.key) ? '' : 'disabled'} />
            <span><code>${esc(p.key)}</code><small>${esc(p.description)}${can(p.key) ? '' : ' — you do not hold this permission'}</small></span></label>`).join('');
    }

    function fillStaffRoleSelect(roles) {
        const select = $('staffRole');
        if (!select) return;
        select.innerHTML = roles
            .filter((r) => r.key !== 'org_owner' || permissions.has('org.manage'))
            .map((r) => `<option value="${esc(r.key)}">${esc(r.name)}</option>`).join('');
        select.value = roles.some((r) => r.key === 'teacher') ? 'teacher' : roles[0]?.key;
    }

    async function renderRoles() {
        if (!can('roles.manage')) return;
        try {
            const data = await api('/api/admin/roles');
            catalog = data.permissions;
            fillStaffRoleSelect(data.roles);
            $('rolesList').innerHTML = data.roles.map((r) => `
                <div class="list-item" style="display:flex;justify-content:space-between;gap:12px;align-items:flex-start;">
                    <div style="flex:1;">
                        <div class="name">${esc(r.name)} <span class="chip">${esc(r.key)}</span>${r.system ? '<span class="chip">built-in</span>' : ''}</div>
                        <div class="meta">${esc(r.description || '')} · ${r.members} member${r.members === 1 ? '' : 's'}</div>
                        <div>${r.permissions.map((p) => `<span class="chip">${esc(p)}</span>`).join('')}</div>
                    </div>
                    ${r.system ? '' : `<button class="btn ghost role-del" data-key="${esc(r.key)}" type="button" style="padding:6px 10px;">Delete</button>`}
                </div>`).join('');
            $('rolesList').querySelectorAll('.role-del').forEach((btn) => btn.addEventListener('click', async () => {
                if (!confirm(`Delete role "${btn.dataset.key}"?`)) return;
                try { await api(`/api/admin/roles/${encodeURIComponent(btn.dataset.key)}`, { method: 'DELETE' }); await renderRoles(); }
                catch (err) { alert(err.message); }
            }));
            permCheckboxes();
        } catch (err) {
            $('rolesList').innerHTML = `<div class="meta" style="color:#ffb8c7">${esc(err.message)}</div>`;
        }
    }

    function wireRoleForm() {
        const form = $('roleForm');
        if (!form) return;
        form.addEventListener('submit', async (e) => {
            e.preventDefault();
            const msg = $('roleMsg');
            const permissionsPicked = Array.from(form.querySelectorAll('#rolePermGrid input:checked')).map((i) => i.value);
            try {
                await api('/api/admin/roles', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ key: $('roleKey').value.trim(), name: $('roleName').value.trim(), permissions: permissionsPicked }),
                });
                msg.style.color = '#9de9ff';
                msg.textContent = 'Role created';
                form.reset();
                await renderRoles();
            } catch (err) {
                msg.style.color = '#ffb8c7';
                msg.textContent = err.message;
            }
        });
    }

    // ── boot ───────────────────────────────────────────────────────────────
    (async () => {
        try {
            const me = await api('/api/auth/me');
            permissions = new Set(me.permissions || []);
            session = { ...session, permissions: [...permissions], org: me.org, roleKey: me.roleKey };
            sessionStorage.setItem('chemtest_superadmin', JSON.stringify(session));
            if ($('orgBadge')) $('orgBadge').textContent = me.org?.name || '';
            if ($('consoleTitle')) $('consoleTitle').textContent = me.roleKey === 'org_owner' ? 'Super Admin Console' : 'Admin Console';
        } catch (_e) { /* fall back to the permissions cached at login */ }
        applyPermissionGates();
        wireRoleForm();
        renderRoles();
        renderUsage();
    })();
})();
