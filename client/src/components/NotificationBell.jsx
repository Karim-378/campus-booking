import { useEffect, useRef, useState } from 'react';
import { api, API_URL, tokens } from '../api';

// Real-time notifications over WebSocket (falls back to initial fetch if WS is unavailable)
export default function NotificationBell() {
  const [items, setItems] = useState([]);
  const [unread, setUnread] = useState(0);
  const [open, setOpen] = useState(false);
  const wsRef = useRef(null);

  const load = () => api('/notifications').then((d) => { setItems(d.data); setUnread(d.unread); }).catch(() => {});

  useEffect(() => {
    load();
    const wsUrl = `${API_URL.replace(/^http/, 'ws')}/ws?token=${encodeURIComponent(tokens.access || '')}`;
    let ws;
    try {
      ws = new WebSocket(wsUrl);
      wsRef.current = ws;
      ws.onmessage = (e) => {
        const msg = JSON.parse(e.data);
        if (msg.event === 'notification') {
          setItems((prev) => [msg.data, ...prev]);
          setUnread((n) => n + 1);
        }
      };
    } catch { /* ignore */ }
    return () => ws && ws.close();
  }, []);

  const markAll = async () => {
    await api('/notifications/read-all', { method: 'PATCH' });
    setUnread(0);
    setItems((p) => p.map((n) => ({ ...n, is_read: true })));
  };

  return (
    <div className="bell">
      <button className="btn icon-btn" aria-label={`Notifications, ${unread} unread`} aria-expanded={open} onClick={() => setOpen(!open)}>
        🔔{unread > 0 && <span className="bell-count">{unread}</span>}
      </button>
      {open && (
        <div className="bell-panel" role="dialog" aria-label="Notifications">
          <div className="row between">
            <strong>Notifications</strong>
            <button className="link-btn" onClick={markAll}>Mark all read</button>
          </div>
          {items.length === 0 && <p className="muted">No notifications yet.</p>}
          <ul>
            {items.slice(0, 8).map((n) => (
              <li key={n.id} className={n.is_read ? '' : 'unread'}>
                <strong>{n.title}</strong>
                <div className="muted small">{n.message}</div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
