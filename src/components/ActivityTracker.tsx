import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { reportPing, reportView } from '../app/modules/activity/_requests';

const HEARTBEAT_MS = 60_000;

/**
 * Tells the server which page is open (for the admin activity log) and sends a small heartbeat every minute
 * while the tab is visible, so admins can see who is online. Only the path is sent, never the query string.
 */
export default function ActivityTracker() {
  const location = useLocation();
  const path = useRef(location.pathname);

  useEffect(() => {
    path.current = location.pathname;
    reportView(location.pathname);
  }, [location.pathname]);

  useEffect(() => {
    const beat = () => {
      if (document.visibilityState === 'visible') reportPing(path.current);
    };
    const timer = window.setInterval(beat, HEARTBEAT_MS);
    document.addEventListener('visibilitychange', beat);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', beat);
    };
  }, []);

  return null;
}
