import { formatBytes } from '../../utils/format.js';
import './admin.css';

function Row({ label, used, limit, format = (v) => v.toLocaleString() }) {
  const pct = limit ? Math.min(100, Math.round((used / limit) * 100)) : 0;
  const tone = pct >= 100 ? 'full' : pct >= 80 ? 'warn' : '';
  return (
    <div className="usage-row">
      <div className="top"><span>{label}</span><span className="muted">{format(used)} / {limit === null || limit === undefined ? 'Unlimited' : format(limit)}</span></div>
      {limit ? (
        <div className={`bar ${tone}`} role="progressbar" aria-label={`${label} usage`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}><span style={{ width: `${pct}%` }} /></div>
      ) : null}
    </div>
  );
}

/** Plan name and usage bars from GET /api/org. */
export default function UsageRows({ plan, usage }) {
  return (
    <div className="usage">
      <p className="muted">Current plan: <strong style={{ color: 'var(--ink)' }}>{plan.name}</strong></p>
      <Row label="Students" used={usage.students} limit={plan.limits.students} />
      <Row label="Active staff" used={usage.staff} limit={plan.limits.staff} />
      <Row label="Storage" used={usage.storageBytes} limit={plan.limits.storageBytes} format={formatBytes} />
    </div>
  );
}
