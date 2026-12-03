import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';

/**
 * Scrolls to #hash targets (marketing anchors) and to the top on route change.
 * Routes are lazy-loaded, so on a direct visit the target may not exist yet:
 * keep looking for it for a couple of seconds.
 */
export default function ScrollManager() {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    if (!hash) { window.scrollTo(0, 0); return undefined; }
    const id = decodeURIComponent(hash.slice(1));
    let tries = 0;
    let timer;
    const seek = () => {
      const el = document.getElementById(id);
      if (el) { el.scrollIntoView(); return; }
      if (tries++ < 40) timer = setTimeout(seek, 50);
      else window.scrollTo(0, 0);
    };
    seek();
    return () => clearTimeout(timer);
  }, [pathname, hash]);
  return null;
}
