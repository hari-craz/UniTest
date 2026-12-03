import { useRef } from 'react';
import PageHeader from '../../components/layout/PageHeader.jsx';
import StatTile from '../../components/ui/StatTile.jsx';
import SubmissionForm from '../../components/student/SubmissionForm.jsx';
import SubjectList from '../../components/student/SubjectList.jsx';
import { useStudent } from '../../context/StudentContext.jsx';
import { useReveal } from '../../hooks/useReveal.js';
import './StudentPages.css';

export default function SubmitPage() {
  const { session, submissions, subjects } = useStudent();
  const rows = submissions.data || [];
  const graded = rows.filter((s) => s.status === 'graded').length;
  const formRef = useRef(null);
  const revealRef = useReveal();
  const first = String(session.name || '').trim().split(/\s+/)[0] || 'there';

  const pickSubject = () => {
    // Choosing a subject in the side list scrolls the form into view on small screens.
    if (window.innerWidth < 900) formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <>
      <PageHeader title={`Hello, ${first}`} subtitle="Upload your home test and track it from here." />
      <div className="kpis">
        <StatTile label="Submissions" value={rows.length} icon="upload" loading={submissions.loading} />
        <StatTile label="Graded" value={graded} icon="award" loading={submissions.loading} />
        <StatTile label="Pending" value={rows.length - graded} icon="clipboard" loading={submissions.loading} />
      </div>
      <div className="split reveal" ref={revealRef}>
        <div ref={formRef}><SubmissionForm /></div>
        <SubjectList subjects={subjects} onPick={pickSubject} />
      </div>
    </>
  );
}
