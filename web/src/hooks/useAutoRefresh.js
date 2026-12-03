import { useEffect, useRef } from 'react';

/** Calls `callback` every `ms` while the tab is visible. */
export function useAutoRefresh(callback, ms, enabled = true) {
  const cb = useRef(callback);
  cb.current = callback;
  useEffect(() => {
    if (!enabled || !ms) return undefined;
    const id = setInterval(() => {
      if (document.visibilityState === 'visible') cb.current();
    }, ms);
    return () => clearInterval(id);
  }, [ms, enabled]);
}
