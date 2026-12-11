const { WebSocketServer } = require('ws');
const jwt = require('jsonwebtoken');
const config = require('../config');

// userId (string) -> Set<WebSocket>
const clients = new Map();

function init(server) {
  const wss = new WebSocketServer({ server, path: '/ws' });
  wss.on('connection', (ws, req) => {
    try {
      const url = new URL(req.url, 'http://localhost');
      const payload = jwt.verify(url.searchParams.get('token') || '', config.accessSecret);
      ws.userId = String(payload.sub);
    } catch (e) {
      ws.close(4401, 'Unauthorized');
      return;
    }
    if (!clients.has(ws.userId)) clients.set(ws.userId, new Set());
    clients.get(ws.userId).add(ws);
    ws.on('close', () => {
      const set = clients.get(ws.userId);
      if (set) {
        set.delete(ws);
        if (!set.size) clients.delete(ws.userId);
      }
    });
  });
  return wss;
}

function sendToUser(userId, event, data) {
  const set = clients.get(String(userId));
  if (!set) return;
  const msg = JSON.stringify({ event, data });
  for (const ws of set) if (ws.readyState === 1) ws.send(msg);
}

module.exports = { init, sendToUser };
