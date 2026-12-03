import { useEffect } from 'react';
import { UNAUTHORIZED_EVENT } from '../services/http.js';
import { useToast } from './ui/Toast.jsx';

/** Replaces the old alert('Session expired…'): one toast, then the route guard redirects. */
export default function SessionWatcher() {
  const toast = useToast();
  useEffect(() => {
    let last = 0;
    const onExpired = () => {
      const now = Date.now();
      if (now - last < 3000) return;
      last = now;
      toast.error('Session expired. Please sign in again.');
    };
    window.addEventListener(UNAUTHORIZED_EVENT, onExpired);
    return () => window.removeEventListener(UNAUTHORIZED_EVENT, onExpired);
  }, [toast]);
  return null;
}
