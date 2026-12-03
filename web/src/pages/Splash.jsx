import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { markSplashSeen } from '../components/RouteGuards.jsx';
import { LogoMark } from '../components/ui/Logo.jsx';
import './Splash.css';

export default function Splash() {
  const navigate = useNavigate();

  useEffect(() => {
    const ms = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 300
      : window.matchMedia('(max-width: 640px)').matches ? 1100 : 1300;
    const id = setTimeout(() => {
      markSplashSeen();
      navigate('/login', { replace: true });
    }, ms);
    return () => clearTimeout(id);
  }, [navigate]);

  return (
    <main className="splash" aria-live="polite">
      <div className="splash-core">
        <LogoMark size={56} />
        <p className="eyebrow">Powered by</p>
        <h1 className="splash-brand">Team UnitaryX</h1>
        <div className="splash-bar" role="progressbar" aria-label="Loading secure workspace" aria-valuetext="Loading">
          <span className="splash-fill" />
        </div>
        <p className="muted">Loading secure workspace…</p>
      </div>
    </main>
  );
}
