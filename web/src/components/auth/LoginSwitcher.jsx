import { Link } from 'react-router-dom';
import './LoginSwitcher.css';

/** Small links between the sign-in variants. */
export default function LoginSwitcher({ current }) {
  const all = [
    { key: 'unified', to: '/login', label: 'Everyone' },
    { key: 'student', to: '/login/student', label: 'Student' },
    { key: 'staff', to: '/login/staff', label: 'Staff' },
    { key: 'admin', to: '/login/admin', label: 'Admin' },
  ];
  return (
    <nav className="login-switch" aria-label="Sign in as">
      {all.map((l) => (current === l.key
        ? <span key={l.key} className="on" aria-current="page">{l.label}</span>
        : <Link key={l.key} to={l.to}>{l.label}</Link>))}
    </nav>
  );
}
