(() => {
  let session = null;
  try { session = JSON.parse(sessionStorage.getItem('unitest_platform') || 'null'); } catch (_e) { /* ignore */ }
  if (!session?.token) { window.location.replace('platform-login.html'); return; }

  const $ = (id) => document.getElementById(id);
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const GB = 1024 ** 3;
  $('who').textContent = session.name || session.email;

  async function api(url, options = {}) {
    const res = await fetch(`/api${url}`, {
      ...options,
      headers: { Authorization: `Bearer ${session.token}`, 'Content-Type': 'application/json', ...(options.headers || {}) },
    });
    const body = await res.json().catch(() => ({}));
    if (res.status === 401) { sessionStorage.removeItem('unitest_platform'); window.location.replace('platform-login.html'); throw new Error('Unauthorized'); }
    if (!res.ok) throw new Error(body?.error || `Request failed (${res.status})`);
    return body;
  }
  const say = (id, text, ok) => { const el = $(id); el.textContent = text; el.className = `msg ${text ? (ok ? 'ok' : 'err') : ''}`; };

  let plans = [];

  async function load() {
    const [stats, orgs, planRes] = await Promise.all([api('/platform/stats'), api('/platform/orgs'), api('/platform/plans')]);
    plans = planRes.plans;
    const o = stats.organizations;
    $('stats').innerHTML = [
      ['Active orgs', o.active || 0], ['Suspended', o.suspended || 0], ['Students', stats.students], ['Active staff', stats.staff],
    ].map(([l, v]) => `<div class="stat"><b>${esc(v)}</b><span>${esc(l)}</span></div>`).join('');

    const planOptions = (sel) => plans.filter((p) => p.is_active || p.key === sel)
      .map((p) => `<option value="${esc(p.key)}" ${p.key === sel ? 'selected' : ''}>${esc(p.name)}</option>`).join('');
    $('cPlan').innerHTML = planOptions('free');

    $('orgs').innerHTML = orgs.organizations.map((g) => `
      <tr>
        <td>${esc(g.name)}</td><td><code>${esc(g.slug)}</code></td>
        <td><select class="plan-pick" data-id="${esc(g.id)}">${planOptions(g.plan_key)}</select></td>
        <td>${esc(g.students)}</td><td>${esc(g.staff)}</td>
        <td><span class="badge ${esc(g.status)}">${esc(g.status)}</span></td>
        <td class="actions">
          <button class="ghost small" data-act="${g.status === 'active' ? 'suspend' : 'activate'}" data-id="${esc(g.id)}">${g.status === 'active' ? 'Suspend' : 'Activate'}</button>
          <button class="ghost small" data-act="reset" data-id="${esc(g.id)}">Reset owner pw</button>
          <button class="danger small" data-act="delete" data-id="${esc(g.id)}" data-slug="${esc(g.slug)}">Delete</button>
        </td>
      </tr>`).join('') || '<tr><td colspan="7" style="color:var(--muted)">No organizations yet.</td></tr>';

    $('plans').innerHTML = plans.map((p) => `
      <tr data-key="${esc(p.key)}">
        <td><code>${esc(p.key)}</code></td>
        <td><input class="pn" value="${esc(p.name)}" /></td>
        <td><input class="ps" type="number" min="0" value="${esc(p.max_students ?? '')}" /></td>
        <td><input class="pf" type="number" min="0" value="${esc(p.max_staff ?? '')}" /></td>
        <td><input class="pg" type="number" min="0" step="0.5" value="${p.max_storage_bytes === null ? '' : esc(Number(p.max_storage_bytes) / GB)}" /></td>
        <td><button class="small plan-save">Save</button></td>
      </tr>`).join('');
  }

  $('orgs').addEventListener('change', async (e) => {
    if (!e.target.classList.contains('plan-pick')) return;
    try { await api(`/platform/orgs/${e.target.dataset.id}`, { method: 'PATCH', body: JSON.stringify({ plan: e.target.value }) }); say('orgMsg', 'Plan updated', true); }
    catch (err) { say('orgMsg', err.message); }
    load();
  });

  $('orgs').addEventListener('click', async (e) => {
    const btn = e.target.closest('button[data-act]');
    if (!btn) return;
    const { act, id, slug } = btn.dataset;
    try {
      if (act === 'suspend' || act === 'activate') {
        await api(`/platform/orgs/${id}/${act}`, { method: 'POST' });
      } else if (act === 'reset') {
        const password = prompt('New owner password (min 8 characters):');
        if (!password) return;
        await api(`/platform/orgs/${id}/owner/reset-password`, { method: 'POST', body: JSON.stringify({ password }) });
      } else if (act === 'delete') {
        const typed = prompt(`This permanently deletes the organization and ALL its data.\nType its code (${slug}) to confirm:`);
        if (typed === null) return;
        await api(`/platform/orgs/${id}`, { method: 'DELETE', body: JSON.stringify({ confirmSlug: typed }) });
      }
      say('orgMsg', 'Done', true);
    } catch (err) { say('orgMsg', err.message); }
    load();
  });

  $('createForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await api('/platform/orgs', {
        method: 'POST',
        body: JSON.stringify({
          name: $('cName').value.trim(), slug: $('cSlug').value.trim().toLowerCase(), plan: $('cPlan').value,
          ownerName: $('cOwnerName').value.trim(), ownerEmail: $('cOwnerEmail').value.trim(), ownerPassword: $('cOwnerPw').value,
        }),
      });
      say('createMsg', 'Organization created', true);
      e.target.reset();
      load();
    } catch (err) { say('createMsg', err.message); }
  });

  $('plans').addEventListener('click', async (e) => {
    if (!e.target.classList.contains('plan-save')) return;
    const row = e.target.closest('tr');
    const num = (sel) => { const v = row.querySelector(sel).value.trim(); return v === '' ? null : Number(v); };
    const gb = num('.pg');
    try {
      await api(`/platform/plans/${row.dataset.key}`, {
        method: 'PUT',
        body: JSON.stringify({ name: row.querySelector('.pn').value.trim(), maxStudents: num('.ps'), maxStaff: num('.pf'), maxStorageBytes: gb === null ? null : Math.round(gb * GB) }),
      });
      say('planMsg', `Plan ${row.dataset.key} saved`, true);
    } catch (err) { say('planMsg', err.message); }
  });

  $('logout').addEventListener('click', () => { sessionStorage.removeItem('unitest_platform'); window.location.replace('platform-login.html'); });

  load().catch((err) => say('orgMsg', err.message));
})();
