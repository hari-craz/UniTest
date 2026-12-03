import { useState } from 'react';
import { Link } from 'react-router-dom';
import PageHeader from '../../components/layout/PageHeader.jsx';
import Button from '../../components/ui/Button.jsx';
import EmptyState from '../../components/ui/EmptyState.jsx';
import StatTile from '../../components/ui/StatTile.jsx';
import { SkeletonRows } from '../../components/ui/Skeleton.jsx';
import { useToast } from '../../components/ui/Toast.jsx';
import SubjectSwitcher from '../../components/staff/SubjectSwitcher.jsx';
import SubjectGate from '../../components/staff/SubjectGate.jsx';
import PasswordModal from '../../components/staff/PasswordModal.jsx';
import { AnnouncementCard, EmergencyCard, MaterialsCard } from '../../components/staff/CommsPanels.jsx';
import { SubmissionStatus, byNewest, percent, scoreText } from '../../components/staff/bits.jsx';
import { useStaff } from '../../context/StaffContext.jsx';
import { useReveal } from '../../hooks/useReveal.js';
import { staffApi } from '../../services/api.js';
import { formatDate } from '../../utils/format.js';
import '../student/StudentPages.css';
import '../../components/staff/staff.css';

function greeting(name) {
  const h = new Date().getHours();
  const part = h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
  const first = String(name || '').trim().split(/\s+/)[0];
  return first ? `${part}, ${first}` : part;
}

export default function OverviewPage() {
  const toast = useToast();
  const { session, active, submissions, subject, roster } = useStaff();
  const [pwOpen, setPwOpen] = useState(false);
  const commsRef = useReveal();

  const graded = active.filter((s) => s.status === 'graded');
  const pending = active.filter((s) => s.status !== 'graded');
  const scored = graded.map(percent).filter((p) => p !== null);
  const avg = scored.length ? `${Math.round(scored.reduce((a, b) => a + b, 0) / scored.length)}%` : '–';
  const recent = [...active].sort(byNewest).slice(0, 5);
  const loading = submissions.loading;

  const changePassword = async (pw) => {
    await staffApi.changeOwnPassword(pw);
    toast.success('Your password has been changed');
    setPwOpen(false);
  };

  return (
    <>
      <PageHeader
        title={greeting(session?.name)}
        subtitle={subject ? `Here is where ${subject.code || subject.name} stands today.` : 'Your classes at a glance.'}
        actions={(
          <>
            <SubjectSwitcher />
            <Button variant="secondary" icon="key" onClick={() => setPwOpen(true)}>Change password</Button>
          </>
        )}
      />
      <SubjectGate>
        <div className="kpis">
          <StatTile label="Submissions" value={active.length} icon="upload" loading={loading} hint={`${roster.length} students assigned`} />
          <StatTile label="To grade" value={pending.length} icon="clipboard" loading={loading} />
          <StatTile label="Graded" value={graded.length} icon="check" loading={loading} />
          <StatTile label="Average score" value={avg} icon="award" loading={loading} />
        </div>

        <section className="card" aria-labelledby="recent-h" style={{ padding: 20 }}>
          <div className="item-head" style={{ marginBottom: 12 }}>
            <h2 id="recent-h" className="card-title" style={{ margin: 0 }}>Recent submissions</h2>
            <Button to="/staff/tracker" variant="ghost" size="sm" iconRight="arrowRight">Open tracker</Button>
          </div>
          {loading && <SkeletonRows rows={4} cols={3} />}
          {submissions.error && <p className="field-error" role="alert">{submissions.error.message}</p>}
          {!loading && !recent.length && !submissions.error && (
            <EmptyState icon="upload" title="No submissions yet" compact>
              When students upload a test for this subject it will show up here, and the bell will count it.
            </EmptyState>
          )}
          <div className="recent-list">
            {recent.map((s) => (
              <Link key={s.id} to={`/staff/grade/${encodeURIComponent(s.id)}`} className="recent-row">
                <span>
                  <strong>{s.studentName}</strong>
                  <span className="meta">{s.rollNumber} · {s.testTitle} · {formatDate(s.submittedAt)}</span>
                </span>
                <span className="score">{scoreText(s)}</span>
                <SubmissionStatus status={s.status} />
              </Link>
            ))}
          </div>
        </section>

        <div ref={commsRef} className="comms reveal">
          <AnnouncementCard />
          <EmergencyCard />
          <MaterialsCard />
        </div>
      </SubjectGate>
      <PasswordModal
        open={pwOpen}
        title="Change your password"
        intro="You will stay signed in on this device."
        strength
        onSubmit={changePassword}
        onClose={() => setPwOpen(false)}
      />
    </>
  );
}
