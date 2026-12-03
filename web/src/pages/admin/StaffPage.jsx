import { useMemo, useState } from 'react';
import PageHeader from '../../components/layout/PageHeader.jsx';
import Tabs from '../../components/ui/Tabs.jsx';
import Gate from '../../components/admin/Gate.jsx';
import StaffPanel from '../../components/admin/StaffPanel.jsx';
import StudentsPanel, { useStudents } from '../../components/admin/StudentsPanel.jsx';
import ImportPanel from '../../components/admin/ImportPanel.jsx';
import { useShell } from '../../components/layout/AppShell.jsx';
import '../student/StudentPages.css';
import '../../components/staff/staff.css';
import '../../components/admin/admin.css';

export default function StaffPage() {
  const { can } = useShell();
  const students = useStudents();
  const tabs = useMemo(() => [
    can('staff.manage') && { id: 'staff', label: 'Staff accounts' },
    can('students.manage') && { id: 'students', label: 'Students' },
    can('students.manage') && { id: 'import', label: 'Import' },
  ].filter(Boolean), [can]);
  const [tab, setTab] = useState(null);
  const current = tabs.find((t) => t.id === tab)?.id || tabs[0]?.id;

  return (
    <>
      <PageHeader title="Staff & students" subtitle="Accounts, imports and the student register." />
      <Gate perm="staff.manage students.manage">
        <Tabs tabs={tabs} value={current} onChange={setTab} label="Staff and students sections" />
        <div className="tab-panel" style={{ display: 'grid', gap: 24, marginTop: 20 }}>
          {current === 'staff' && <StaffPanel />}
          {current === 'students' && <StudentsPanel students={students} />}
          {current === 'import' && <ImportPanel onDone={students.reload} />}
        </div>
      </Gate>
    </>
  );
}
