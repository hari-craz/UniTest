import { createContext, useCallback, useContext, useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation, useNavigate } from 'react-router-dom';
import Icon from './Icon.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useTheme } from '../../hooks/useTheme.js';
import { NAV } from '../../data/navigation.js';
import './CommandPalette.css';

const PaletteContext = createContext(null);

export function usePalette() {
  const ctx = useContext(PaletteContext);
  if (!ctx) throw new Error('usePalette must be used inside <CommandPaletteProvider>');
  return ctx;
}

/** Pages call useCommands([{ id, label, icon, run }]) to add commands while mounted. */
export function useCommands(commands) {
  const { register } = usePalette();
  useEffect(() => register(commands), [register, commands]);
}

export function CommandPaletteProvider({ children }) {
  const [open, setOpen] = useState(false);
  const [extras, setExtras] = useState([]);
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { active, signOut } = useAuth();
  const { theme, toggle } = useTheme();

  const register = useCallback((cmds) => {
    const tag = Symbol('cmds');
    setExtras((list) => [...list, { tag, cmds }]);
    return () => setExtras((list) => list.filter((e) => e.tag !== tag));
  }, []);

  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => setOpen(false), [pathname]);

  const commands = useMemo(() => {
    const list = [];
    if (active) {
      NAV[active].items.forEach((i) => list.push({ id: `go:${i.to}`, group: 'Go to', label: i.label, icon: i.icon, run: () => navigate(i.to) }));
    } else {
      list.push({ id: 'go:/login', group: 'Go to', label: 'Sign in', icon: 'lock', run: () => navigate('/login') });
      list.push({ id: 'go:/landing', group: 'Go to', label: 'About UniTest', icon: 'home', run: () => navigate('/landing') });
    }
    extras.forEach((e) => e.cmds.forEach((c) => list.push({ group: 'Actions', ...c })));
    list.push({ id: 'theme', group: 'Preferences', label: theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme', icon: theme === 'dark' ? 'sun' : 'moon', run: toggle });
    if (active) list.push({ id: 'signout', group: 'Preferences', label: 'Sign out', icon: 'logout', run: () => { signOut(); navigate('/login'); } });
    return list;
  }, [active, extras, theme, toggle, navigate, signOut]);

  const value = useMemo(() => ({ open: () => setOpen(true), close: () => setOpen(false), register }), [register]);

  return (
    <PaletteContext.Provider value={value}>
      {children}
      {open && <Palette commands={commands} onClose={() => setOpen(false)} />}
    </PaletteContext.Provider>
  );
}

function Palette({ commands, onClose }) {
  const [query, setQuery] = useState('');
  const [index, setIndex] = useState(0);
  const listId = useId();
  const inputRef = useRef(null);
  const listRef = useRef(null);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? commands.filter((c) => `${c.label} ${c.group}`.toLowerCase().includes(q)) : commands;
  }, [commands, query]);

  useEffect(() => setIndex(0), [query]);
  useEffect(() => {
    const prev = document.activeElement;
    inputRef.current?.focus();
    return () => prev?.focus?.();
  }, []);
  useEffect(() => {
    listRef.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [index]);

  const run = (cmd) => {
    onClose();
    cmd?.run();
  };

  const onKeyDown = (e) => {
    if (e.key === 'Escape') { e.preventDefault(); onClose(); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); setIndex((i) => (results.length ? (i + 1) % results.length : 0)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setIndex((i) => (results.length ? (i - 1 + results.length) % results.length : 0)); }
    else if (e.key === 'Enter') { e.preventDefault(); run(results[index]); }
    else if (e.key === 'Tab') e.preventDefault();
  };

  let lastGroup = null;
  return createPortal(
    <div className="cp-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="cp" role="dialog" aria-modal="true" aria-label="Command palette" onKeyDown={onKeyDown}>
        <div className="cp-input">
          <Icon name="search" size={18} />
          <input
            ref={inputRef}
            role="combobox"
            aria-expanded="true"
            aria-controls={listId}
            aria-activedescendant={results[index] ? `${listId}-${index}` : undefined}
            aria-label="Search commands"
            placeholder="Type a command or page name"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            autoComplete="off"
          />
          <kbd>Esc</kbd>
        </div>
        <ul className="cp-list" id={listId} role="listbox" ref={listRef}>
          {results.length === 0 && <li className="cp-empty" role="presentation">No matching commands</li>}
          {results.map((c, i) => {
            const header = c.group !== lastGroup ? c.group : null;
            lastGroup = c.group;
            return (
              <li key={c.id} role="presentation">
                {header && <div className="cp-group">{header}</div>}
                <div
                  id={`${listId}-${i}`}
                  role="option"
                  aria-selected={i === index}
                  className={`cp-item${i === index ? ' on' : ''}`}
                  onMouseEnter={() => setIndex(i)}
                  onClick={() => run(c)}
                >
                  <Icon name={c.icon || 'arrowRight'} size={18} />
                  <span>{c.label}</span>
                </div>
              </li>
            );
          })}
        </ul>
        <div className="cp-foot muted"><span><kbd>↑</kbd><kbd>↓</kbd> navigate</span><span><kbd>Enter</kbd> select</span></div>
      </div>
    </div>,
    document.body,
  );
}

/** Search-style trigger shown in the app header. */
export function PaletteTrigger({ className = '' }) {
  const { open } = usePalette();
  const mac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
  return (
    <button type="button" className={`cp-trigger ${className}`.trim()} onClick={open} aria-label="Open command palette">
      <Icon name="search" size={18} />
      <span className="cp-trigger-text">Search or jump to…</span>
      <kbd>{mac ? '⌘' : 'Ctrl'} K</kbd>
    </button>
  );
}
