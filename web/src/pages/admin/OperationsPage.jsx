import { useMemo, useState } from 'react';
import PageHeader from '../../components/layout/PageHeader.jsx';
import Tabs from '../../components/ui/Tabs.jsx';
import Gate from '../../components/admin/Gate.jsx';
import { AuditPanel, BackupPanel, HealthPanel, LiveUsersPanel, OrgPanel, SubjectsPanel } from '../../components/admin/OperationsPanels.jsx';
import { useShell } from '../../components/layout/AppShell.jsx';
import '../student/StudentPages.css';
import '../../components/admin/admin.css';

const PANELS = { health: HealthPanel, live: LiveUsersPanel, subjects: SubjectsPanel, audit: AuditPanel, backup: BackupPanel, org: OrgPanel };

export default function OperationsPage() {
  const { can } = useShell();
  const tabs = useMemo(() => [
    can('analytics.view') && { id: 'health', label: 'Health' },
    can('sessions.manage') && { id: 'live', label: 'Live users' },
    can('subjects.manage') && { id: 'subjects', label: 'Subjects' },
    can('audit.view') && { id: 'audit', label: 'Audit trail' },
    can('database.backup') && { id: 'backup', label: 'Backup' },
    can('org.manage') && { id: 'org', label: 'Organization' },
  ].filter(Boolean), [can]);
  const [tab, setTab] = useState(null);
  const current = tabs.find((t) => t.id === tab)?.id || tabs[0]?.id;
  const Panel = PANELS[current];

  return (
    <>
      <PageHeader title="Operations" subtitle="System health, subjects, activity, backups and organization settings." />
      <Gate perm="analytics.view sessions.manage subjects.manage audit.view database.backup org.manage">
        <Tabs tabs={tabs} value={current} onChange={setTab} label="Operations sections" />
        <div className="tab-panel" style={{ display: 'grid', gap: 24, marginTop: 20 }}>{Panel && <Panel />}</div>
      </Gate>
    </>
  );
}
