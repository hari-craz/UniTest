import { useState } from 'react';
import PageHeader from '../../components/layout/PageHeader.jsx';
import Tabs, { TabPanel } from '../../components/ui/Tabs.jsx';
import { AccountPanel, NotesPanel, PptPanel } from '../../components/student/ProfilePanels.jsx';
import './StudentPages.css';

export default function ProfilePage() {
  const [tab, setTab] = useState('account');
  return (
    <>
      <PageHeader title="Profile" subtitle="Your account, personal notes and subject presentations." />
      <Tabs
        label="Profile sections"
        value={tab}
        onChange={setTab}
        tabs={[
          { id: 'account', label: 'Account' },
          { id: 'notes', label: 'Personal notes' },
          { id: 'ppt', label: 'Presentations' },
        ]}
      />
      <TabPanel id="account" value={tab}><AccountPanel /></TabPanel>
      <TabPanel id="notes" value={tab}><NotesPanel /></TabPanel>
      <TabPanel id="ppt" value={tab}><PptPanel /></TabPanel>
    </>
  );
}
