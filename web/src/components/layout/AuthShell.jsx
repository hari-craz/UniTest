import Logo from '../ui/Logo.jsx';
import ThemeToggle from '../ui/ThemeToggle.jsx';
import './AuthShell.css';

/** Centered card layout shared by every sign-in / sign-up page. */
export default function AuthShell({ title, subtitle, children, footer, wide = false }) {
  return (
    <div className="auth">
      <header className="auth-top">
        <Logo />
        <ThemeToggle />
      </header>
      <main id="main" className="auth-main">
        <div className={`auth-card card${wide ? ' wide' : ''}`}>
          <h1 className="auth-title">{title}</h1>
          {subtitle && <p className="muted auth-sub">{subtitle}</p>}
          {children}
        </div>
        {footer && <div className="auth-foot muted">{footer}</div>}
      </main>
    </div>
  );
}
