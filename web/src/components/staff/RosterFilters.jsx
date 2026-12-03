import { useMemo } from 'react';
import Icon from '../ui/Icon.jsx';

export function useRosterFilter(roster, { stream, section, query = '' }) {
  return useMemo(() => {
    const q = query.trim().toLowerCase();
    return roster.filter((s) => {
      if (stream !== 'all' && String(s.stream || '').trim() !== stream) return false;
      if (section !== 'all' && String(s.section || '').trim() !== section) return false;
      if (q && !String(s.full_name || '').toLowerCase().includes(q) && !String(s.reg_no || '').toLowerCase().includes(q)) return false;
      return true;
    });
  }, [roster, stream, section, query]);
}

/** Department / section dropdowns (+ optional search), built from the assigned students. */
export default function RosterFilters({ roster, value, onChange, search = false, children }) {
  const streams = useMemo(() => [...new Set(roster.map((s) => s.stream).filter(Boolean))].sort(), [roster]);
  const sections = useMemo(() => [...new Set(roster.map((s) => s.section).filter(Boolean))].sort(), [roster]);
  const set = (patch) => onChange({ ...value, ...patch });
  return (
    <div className="toolbar">
      {search && (
        <div className="search">
          <Icon name="search" size={18} />
          <input
            className="input"
            type="search"
            aria-label="Search by name or register number"
            placeholder="Search name or register number"
            value={value.query}
            onChange={(e) => set({ query: e.target.value })}
          />
        </div>
      )}
      <select className="select" aria-label="Department" value={value.stream} onChange={(e) => set({ stream: e.target.value })}>
        <option value="all">Any department</option>
        {streams.map((s) => <option key={s} value={s}>{s}</option>)}
      </select>
      <select className="select" aria-label="Section" value={value.section} onChange={(e) => set({ section: e.target.value })}>
        <option value="all">Any section</option>
        {sections.map((s) => <option key={s} value={s}>{s}</option>)}
      </select>
      {children}
    </div>
  );
}
