import { useId, useRef } from 'react';
import './Tabs.css';

/**
 * Accessible tab list (arrow keys, Home/End). Controlled: value + onChange.
 * Renders only the tablist; the page renders the matching panel with `tabPanelProps(id)`.
 */
export default function Tabs({ tabs, value, onChange, label = 'Sections', scroll = true }) {
  const base = useId();
  const refs = useRef([]);

  const onKeyDown = (e, i) => {
    const last = tabs.length - 1;
    let next = null;
    if (e.key === 'ArrowRight') next = i === last ? 0 : i + 1;
    else if (e.key === 'ArrowLeft') next = i === 0 ? last : i - 1;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = last;
    if (next === null) return;
    e.preventDefault();
    onChange(tabs[next].id);
    refs.current[next]?.focus();
  };

  return (
    <div className={`tabs${scroll ? ' scroll' : ''}`} role="tablist" aria-label={label}>
      {tabs.map((t, i) => (
        <button
          key={t.id}
          ref={(el) => { refs.current[i] = el; }}
          id={`${base}-${t.id}`}
          type="button"
          role="tab"
          aria-selected={value === t.id}
          aria-controls={`${base}-${t.id}-panel`}
          tabIndex={value === t.id ? 0 : -1}
          className={`tab-btn${value === t.id ? ' on' : ''}`}
          onClick={() => onChange(t.id)}
          onKeyDown={(e) => onKeyDown(e, i)}
        >
          {t.label}
          {t.count ? <span className="tab-count">{t.count}</span> : null}
        </button>
      ))}
    </div>
  );
}

export function TabPanel({ id, value, children, base }) {
  if (value !== id) return null;
  return <div role="tabpanel" id={base ? `${base}-${id}-panel` : undefined} className="tab-panel">{children}</div>;
}
