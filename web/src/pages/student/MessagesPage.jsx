import { useState } from 'react';
import PageHeader from '../../components/layout/PageHeader.jsx';
import Button from '../../components/ui/Button.jsx';
import Tabs, { TabPanel } from '../../components/ui/Tabs.jsx';
import { useToast } from '../../components/ui/Toast.jsx';
import { AnnouncementsPanel, EmergencyPanel, MaterialsPanel, QaPanel } from '../../components/student/MessagePanels.jsx';
import { useStudent } from '../../context/StudentContext.jsx';
import './StudentPages.css';

export default function MessagesPage() {
  const toast = useToast();
  const { announcements, emergency, subjects } = useStudent();
  const [tab, setTab] = useState('announcements');
  const unread = (announcements.data || []).filter((a) => !a.is_read).length;

  const refresh = async () => {
    await Promise.all([announcements.reload(), emergency.reload(), subjects.reload()]);
    toast.success('Messages refreshed');
  };

  return (
    <>
      <PageHeader
        title="Messages"
        subtitle="Announcements, alerts, questions for your teachers and subject materials."
        actions={<Button variant="secondary" icon="refresh" onClick={refresh}>Refresh</Button>}
      />
      <Tabs
        label="Messages sections"
        value={tab}
        onChange={setTab}
        tabs={[
          { id: 'announcements', label: 'Announcements', count: unread },
          { id: 'emergency', label: 'Emergency', count: (emergency.data || []).length },
          { id: 'qa', label: 'Q&A' },
          { id: 'materials', label: 'Materials' },
        ]}
      />
      <TabPanel id="announcements" value={tab}><AnnouncementsPanel /></TabPanel>
      <TabPanel id="emergency" value={tab}><EmergencyPanel /></TabPanel>
      <TabPanel id="qa" value={tab}><QaPanel /></TabPanel>
      <TabPanel id="materials" value={tab}><MaterialsPanel /></TabPanel>
    </>
  );
}
