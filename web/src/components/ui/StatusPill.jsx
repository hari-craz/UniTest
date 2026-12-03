/** tone: neutral | success | warning | danger */
export default function StatusPill({ tone = 'neutral', children, dot = true }) {
  return (
    <span className={`pill ${tone === 'neutral' ? '' : tone}`.trim()}>
      {dot && <span aria-hidden="true" style={{ width: 6, height: 6, borderRadius: 999, background: 'currentColor' }} />}
      {children}
    </span>
  );
}
