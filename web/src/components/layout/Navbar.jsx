import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import Logo from '../ui/Logo.jsx';
import Button from '../ui/Button.jsx';
import { IconButton } from '../ui/Button.jsx';
import ThemeToggle from '../ui/ThemeToggle.jsx';
import { useScrolled } from '../../hooks/useScrolled.js';
import './Navbar.css';

const LINKS = [
  { to: '/landing#features', label: 'Features' },
  { to: '/landing#roles', label: 'Roles' },
  { to: '/landing#security', label: 'Security' },
];

/** Marketing navbar: sticky, blurs after scroll, hamburger under 800px. */
export default function Navbar() {
  const scrolled = useScrolled();
  const [open, setOpen] = useState(false);
  const { pathname, hash } = useLocation();

  useEffect(() => setOpen(false), [pathname, hash]);
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  return (
    <header className={`nav${scrolled ? ' scrolled' : ''}${open ? ' open' : ''}`}>
      <div className="container nav-inner">
        <Logo />
        <nav className="nav-links" aria-label="Primary">
          {LINKS.map((l) => <Link key={l.to} to={l.to}>{l.label}</Link>)}
        </nav>
        <div className="nav-actions">
          <ThemeToggle />
          <Button to="/login" size="sm" className="nav-cta">Sign in</Button>
          <IconButton
            className="nav-burger"
            icon={open ? 'close' : 'menu'}
            label={open ? 'Close menu' : 'Open menu'}
            aria-expanded={open}
            aria-controls="mobile-menu"
            onClick={() => setOpen((o) => !o)}
          />
        </div>
      </div>
      <div id="mobile-menu" className="nav-sheet" hidden={!open}>
        <div className="container">
          {LINKS.map((l) => <Link key={l.to} to={l.to}>{l.label}</Link>)}
          <Button to="/login" block size="lg">Sign in</Button>
        </div>
      </div>
    </header>
  );
}
