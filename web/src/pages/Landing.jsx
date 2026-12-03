import { useEffect, useState } from 'react';
import Navbar from '../components/layout/Navbar.jsx';
import Footer from '../components/layout/Footer.jsx';
import Button from '../components/ui/Button.jsx';
import Icon from '../components/ui/Icon.jsx';
import { markSplashSeen } from '../components/RouteGuards.jsx';
import { useReveal } from '../hooks/useReveal.js';
import { authApi } from '../services/api.js';
import '../components/staff/staff.css';
import './Landing.css';

function Reveal({ as: Tag = 'div', className = '', children, ...rest }) {
  const ref = useReveal();
  return <Tag ref={ref} className={`reveal ${className}`.trim()} {...rest}>{children}</Tag>;
}

const FEATURES = [
  { icon: 'upload', title: 'Submit answer sheets from any phone', body: 'Students photograph or scan their paper test and upload up to 20 images or PDFs, with a live progress bar. Pending submissions can be edited or withdrawn until they are graded.', span: 'wide' },
  { icon: 'award', title: 'Grade with marks and feedback', body: 'Teachers open the sheets full size, enter marks out of any total, set a status and leave written feedback the student sees at once.', span: '' },
  { icon: 'clipboard', title: 'A tracker that answers "who is missing?"', body: 'Every assigned student in one table, filtered by department and section, with the latest status and a link into each test.', span: '' },
  { icon: 'message', title: 'Announcements and urgent banners', body: 'Post to everyone, a subject, a classroom or a single student. An emergency banner sits above everything else until it expires.', span: '' },
  { icon: 'book', title: 'Materials and question threads', body: 'Share files per subject, and keep student questions in threads addressed to the right teacher.', span: '' },
  { icon: 'table', title: 'Excel in, Excel out', body: 'Import a class from a spreadsheet using the provided template. Download graded reports and assignment (AL) and self-study (SSA) mark lists.', span: 'full' },
];

const ROLES = [
  { icon: 'user', name: 'Student', points: ['Upload tests and see marks and feedback', 'Download subject materials', 'Message teachers, keep notes, share a presentation'] },
  { icon: 'edit', name: 'Teacher', points: ['See only their assigned students and subjects', 'Grade, track and export results', 'Send announcements and upload materials'] },
  { icon: 'users', name: 'Admin', points: ['Manage staff, students and imports', 'Assign students, teachers and subjects', 'Reset passwords, review the audit trail'] },
  { icon: 'shield', name: 'Owner', points: ['Everything an admin can do', 'Restore or wipe the organization\'s data', 'Cannot be removed by anyone else'] },
];

const SECURITY = [
  { icon: 'database', title: 'Isolated by organization', body: 'Every record carries its organization, and the database itself refuses to return another organization\'s rows, even if application code makes a mistake.' },
  { icon: 'lock', title: 'Permissions enforced on the server', body: 'Hiding a button is only a courtesy. Each admin action is checked against the caller\'s role, and nobody can grant a permission they do not hold.' },
  { icon: 'key', title: 'Sessions you can revoke', body: 'Changing someone\'s role, resetting their password or deactivating them signs them out immediately. Suspending an organization blocks its sign-ins.' },
  { icon: 'activity', title: 'An audit trail and backups', body: 'Account and data changes are logged, and each organization can take and download its own backup.' },
];

const PLANS = [
  { name: 'Free', students: '50', staff: '3', storage: '1 GB' },
  { name: 'Pro', students: '1,000', staff: '50', storage: '50 GB' },
  { name: 'Enterprise', students: 'Unlimited', staff: 'Unlimited', storage: 'Unlimited' },
];

function Hero() {
  return (
    <section className="hero container">
      <div className="hero-copy">
        <p className="eyebrow">Test submission, grading and records</p>
        <h1>Paper tests, graded without the paperwork.</h1>
        <p className="lead">Students upload their answer sheets. Teachers grade them and give feedback. Your institution keeps every record in one place, separate from every other institution on UniTest.</p>
        <div className="hero-cta">
          <Button to="/login" size="lg" iconRight="arrowRight">Sign in</Button>
          <Button href="#features" size="lg" variant="secondary">See how it works</Button>
        </div>
      </div>
      <div className="hero-art" aria-hidden="true">
        <div className="mock card">
          <div className="mock-bar"><span /><span /><span /></div>
          <div className="mock-row head"><i style={{ width: '34%' }} /><i style={{ width: '18%' }} /><i style={{ width: '22%' }} /></div>
          {[['Graded', 'success'], ['Pending', 'warning'], ['Graded', 'success'], ['Not submitted', 'danger'], ['Pending', 'warning']].map(([s, t], i) => (
            <div className="mock-row" key={i}>
              <i style={{ width: `${38 + ((i * 13) % 22)}%` }} />
              <i style={{ width: '14%' }} />
              <span className={`pill ${t}`}>{s}</span>
            </div>
          ))}
        </div>
        <div className="mock card mock-feedback">
          <div className="mock-line" style={{ width: '40%' }} />
          <div className="mock-line" style={{ width: '88%' }} />
          <div className="mock-line" style={{ width: '70%' }} />
        </div>
      </div>
    </section>
  );
}

export default function Landing() {
  const [selfSignup, setSelfSignup] = useState(false);
  useEffect(() => {
    markSplashSeen(); // coming from the landing page, "Sign in" should not replay the splash
    authApi.orgConfig().then((c) => setSelfSignup(Boolean(c?.selfSignup))).catch(() => {});
  }, []);

  return (
    <>
      <Navbar />
      <main id="main">
        <Hero />

        <section id="features" className="section container">
          <Reveal className="section-head">
            <p className="eyebrow">Features</p>
            <h2>Everything a test day needs, nothing it doesn't.</h2>
          </Reveal>
          <div className="bento">
            {FEATURES.map((f) => (
              <Reveal key={f.title} as="article" className={`card bento-item ${f.span}`}>
                <span className="feat-icon"><Icon name={f.icon} size={22} /></span>
                <h3>{f.title}</h3>
                <p className="muted">{f.body}</p>
              </Reveal>
            ))}
          </div>
        </section>

        <section id="roles" className="section alt">
          <div className="container">
            <Reveal className="section-head">
              <p className="eyebrow">Roles</p>
              <h2>The right access for each person.</h2>
              <p className="muted">Admins can also create custom roles with exactly the permissions they choose.</p>
            </Reveal>
            <div className="roles">
              {ROLES.map((r) => (
                <Reveal key={r.name} as="article" className="card role">
                  <span className="feat-icon"><Icon name={r.icon} size={22} /></span>
                  <h3>{r.name}</h3>
                  <ul>{r.points.map((p) => <li key={p}><Icon name="check" size={16} />{p}</li>)}</ul>
                </Reveal>
              ))}
            </div>
          </div>
        </section>

        <section id="security" className="section container">
          <Reveal className="section-head">
            <p className="eyebrow">Security</p>
            <h2>Built for institutions that share one platform.</h2>
          </Reveal>
          <div className="security">
            {SECURITY.map((s) => (
              <Reveal key={s.title} as="article" className="sec-item">
                <span className="feat-icon"><Icon name={s.icon} size={22} /></span>
                <div><h3>{s.title}</h3><p className="muted">{s.body}</p></div>
              </Reveal>
            ))}
          </div>
        </section>

        <section id="plans" className="section container">
          <Reveal className="section-head">
            <p className="eyebrow">Plans</p>
            <h2>Start small, raise the limits when you need to.</h2>
            <p className="muted">These are the default limits. The platform operator can change them and move an organization between plans. UniTest has no built-in billing.</p>
          </Reveal>
          <Reveal className="table-wrap">
            <table className="table cards">
              <thead><tr><th>Plan</th><th>Students</th><th>Staff</th><th>Storage</th></tr></thead>
              <tbody>{PLANS.map((p) => <tr key={p.name}><td data-label="Plan" className="wide"><strong>{p.name}</strong></td><td data-label="Students">{p.students}</td><td data-label="Staff">{p.staff}</td><td data-label="Storage">{p.storage}</td></tr>)}</tbody>
            </table>
          </Reveal>
        </section>

        <section className="cta">
          <div className="container cta-inner">
            <h2>Ready to run your tests on UniTest?</h2>
            <p>{selfSignup ? 'Register your institution and become its owner in a minute.' : 'Sign in with the details your institution gave you.'}</p>
            <div className="hero-cta">
              <Button to="/login" size="lg" className="cta-primary">Sign in</Button>
              {selfSignup && <Button to="/signup" size="lg" variant="secondary" className="cta-secondary">Register an institution</Button>}
            </div>
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}
