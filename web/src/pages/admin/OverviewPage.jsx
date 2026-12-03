import PageHeader from '../../components/layout/PageHeader.jsx';
import Button from '../../components/ui/Button.jsx';
import EmptyState from '../../components/ui/EmptyState.jsx';
import StatTile from '../../components/ui/StatTile.jsx';
import { SkeletonCard } from '../../components/ui/Skeleton.jsx';
import DonutChart from '../../components/admin/DonutChart.jsx';
import UsageRows from '../../components/admin/UsageRows.jsx';
import { useShell } from '../../components/layout/AppShell.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useFetch } from '../../hooks/useFetch.js';
import { useAutoRefresh } from '../../hooks/useAutoRefresh.js';
import { adminApi } from '../../services/api.js';
import '../student/StudentPages.css';
import '../../components/admin/admin.css';

export default function OverviewPage() {
  const { can } = useShell();
  const { sessions } = useAuth();
  const session = sessions.admin;
  const canAnalytics = can('analytics.view');
  const canUsage = can('org.usage.view');
  const stats = useFetch(({ signal }) => adminApi.analytics(signal), [], { enabled: canAnalytics });
  const org = useFetch(({ signal }) => adminApi.org(signal), [], { enabled: canUsage });
  useAutoRefresh(() => { if (canAnalytics) stats.reload(); }, 30000, canAnalytics);

  const d = stats.data;
  const first = String(session?.name || '').trim().split(/\s+/)[0];

  return (
    <>
      <PageHeader
        title={first ? `Welcome, ${first}` : 'Welcome'}
        subtitle={session?.org?.name ? `${session.org.name} · ${session.role || 'Admin'}` : 'Your organization at a glance.'}
        actions={canAnalytics && <Button variant="secondary" icon="refresh" loading={stats.refreshing} onClick={stats.reload}>Refresh</Button>}
      />
      {canAnalytics && (
        <div className="kpis">
          <StatTile label="Signed in now" value={d?.activeLogins ?? 0} icon="activity" loading={stats.loading} hint={d ? `${d.activeStudents ?? 0} students · ${d.activeStaff ?? 0} staff` : undefined} />
          <StatTile label="Students" value={d?.totalStudents ?? 0} icon="users" loading={stats.loading} />
          <StatTile label="Staff" value={d?.totalStaff ?? 0} icon="shield" loading={stats.loading} />
        </div>
      )}
      {stats.error && <p className="field-error" role="alert">{stats.error.message}</p>}

      <div className="cols-2">
        {canAnalytics && (
          <section className="card panel" aria-labelledby="mix-h">
            <h2 id="mix-h">People in your organization</h2>
            {stats.loading ? <SkeletonCard lines={2} /> : (
              d && (d.totalStudents + d.totalStaff) > 0 ? (
                <DonutChart centerLabel="people" segments={[
                  { label: 'Students', value: d.totalStudents, color: 'var(--accent)' },
                  { label: 'Staff', value: d.totalStaff, color: 'var(--ink-2)' },
                ]}
                />
              ) : <EmptyState compact icon="users" title="No people yet">Import students and add staff to see the split here.</EmptyState>
            )}
          </section>
        )}
        {canUsage && (
          <section className="card panel" aria-labelledby="plan-h">
            <h2 id="plan-h">Plan and usage</h2>
            {org.loading && <SkeletonCard lines={3} />}
            {org.error && <p className="field-error" role="alert">{org.error.message}</p>}
            {org.data && <UsageRows plan={org.data.plan} usage={org.data.usage} />}
          </section>
        )}
        {!canAnalytics && !canUsage && (
          <div className="card"><EmptyState icon="shield" title="Welcome">Use the menu to open the sections your role can manage.</EmptyState></div>
        )}
      </div>
    </>
  );
}
