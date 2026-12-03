import Icon from './Icon.jsx';
import { useCountUp } from '../../hooks/useCountUp.js';
import { Skeleton } from './Skeleton.jsx';
import './StatTile.css';

export function AnimatedNumber({ value }) {
  const n = useCountUp(value);
  return <>{n.toLocaleString()}</>;
}

/** KPI tile. `value` may be a number (animated) or a string. */
export default function StatTile({ label, value, icon, hint, loading = false }) {
  return (
    <div className="stat card">
      <div className="stat-top">
        <span className="stat-label">{label}</span>
        {icon && <span className="stat-icon"><Icon name={icon} size={18} /></span>}
      </div>
      <div className="stat-value">
        {loading ? <Skeleton h={34} w="60%" /> : typeof value === 'number' ? <AnimatedNumber value={value} /> : value}
      </div>
      {hint && <div className="stat-hint muted">{hint}</div>}
    </div>
  );
}
