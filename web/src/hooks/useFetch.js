import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * useFetch(loader, deps) – loader({ signal }) returns a promise.
 * Returns { data, error, loading, reload, setData }. `loading` is only true for
 * the first load (use `refreshing` for later reloads) so lists don't flash skeletons.
 */
export function useFetch(loader, deps = [], { enabled = true } = {}) {
  const [state, setState] = useState({ data: null, error: null, loading: enabled, refreshing: false });
  const loaderRef = useRef(loader);
  loaderRef.current = loader;
  const alive = useRef(true);

  const run = useCallback(async (signal) => {
    setState((s) => ({ ...s, error: null, refreshing: s.data !== null }));
    try {
      const data = await loaderRef.current({ signal });
      if (alive.current && !signal?.aborted) setState({ data, error: null, loading: false, refreshing: false });
      return data;
    } catch (error) {
      if (error?.name === 'AbortError') return undefined;
      if (alive.current) setState((s) => ({ ...s, error, loading: false, refreshing: false }));
      return undefined;
    }
  }, []);

  useEffect(() => {
    alive.current = true;
    if (!enabled) return undefined;
    const ctrl = new AbortController();
    run(ctrl.signal);
    return () => {
      alive.current = false;
      ctrl.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, ...deps]);

  const reload = useCallback(() => run(undefined), [run]);
  const setData = useCallback((updater) => {
    setState((s) => ({ ...s, data: typeof updater === 'function' ? updater(s.data) : updater }));
  }, []);

  return { ...state, reload, setData };
}
