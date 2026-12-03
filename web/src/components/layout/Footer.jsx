import { Link } from 'react-router-dom';
import Logo from '../ui/Logo.jsx';
import './Footer.css';

export default function Footer() {
  return (
    <footer className="footer">
      <div className="container footer-inner">
        <div className="footer-brand">
          <Logo />
          <p className="muted">Test submission, grading and records for institutions of any size.</p>
        </div>
        <nav aria-label="Product" className="footer-col">
          <h4>Product</h4>
          <Link to="/landing#features">Features</Link>
          <Link to="/landing#roles">Roles</Link>
          <Link to="/landing#security">Security</Link>
        </nav>
        <nav aria-label="Sign in" className="footer-col">
          <h4>Sign in</h4>
          <Link to="/login">Students & staff</Link>
          <Link to="/signup">Register an institution</Link>
          <Link to="/platform/login">Platform operators</Link>
        </nav>
      </div>
      <div className="container footer-legal muted">
        <span>© {new Date().getFullYear()} UniTest</span>
      </div>
    </footer>
  );
}
