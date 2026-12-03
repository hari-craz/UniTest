import './admin.css';

/** Small accessible donut. `segments` = [{ label, value, color }]. Real numbers only. */
export default function DonutChart({ segments, centerLabel = 'Total' }) {
  const total = segments.reduce((sum, s) => sum + s.value, 0);
  const r = 62;
  const c = 2 * Math.PI * r;
  let offset = 0;
  const summary = segments.map((s) => `${s.label}: ${s.value}`).join(', ');
  return (
    <div className="donut-wrap">
      <svg className="donut" viewBox="0 0 160 160" role="img" aria-label={`${centerLabel} ${total}. ${summary}`}>
        <circle cx="80" cy="80" r={r} fill="none" stroke="var(--surface-2)" strokeWidth="20" />
        {total > 0 && segments.map((s) => {
          const len = (s.value / total) * c;
          const el = (
            <circle
              key={s.label}
              cx="80" cy="80" r={r} fill="none" stroke={s.color} strokeWidth="20"
              strokeDasharray={`${Math.max(0, len - 2)} ${c - Math.max(0, len - 2)}`}
              strokeDashoffset={-offset}
              transform="rotate(-90 80 80)"
            />
          );
          offset += len;
          return el;
        })}
        <text x="80" y="82" textAnchor="middle" fontSize="28" fontWeight="700">{total.toLocaleString()}</text>
        <text x="80" y="102" textAnchor="middle" fontSize="11" style={{ fill: 'var(--muted)' }}>{centerLabel}</text>
      </svg>
      <ul className="legend">
        {segments.map((s) => (
          <li key={s.label}>
            <span className="swatch" style={{ background: s.color }} aria-hidden="true" />
            <span><strong>{s.value.toLocaleString()}</strong> <span className="muted">{s.label}</span></span>
          </li>
        ))}
      </ul>
    </div>
  );
}
