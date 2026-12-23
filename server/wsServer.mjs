import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer, WebSocket } from 'ws';

const PORT = Number(process.env.PORT || process.env.WS_PORT || 8787);
const ROOM_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const DIST_DIR = process.env.DIST_DIR
  ? path.resolve(process.env.DIST_DIR)
  : path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../dist');
const HAS_DIST = fs.existsSync(path.join(DIST_DIR, 'index.html'));

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav',
  '.mp3': 'audio/mpeg',
  '.woff2': 'font/woff2',
};

/**
 * Lightweight Fury Fist WebSocket Relay Server
 * - Room codes (4 chars, uppercase)
 * - Host = slot 1 (authoritative game sim), Guest = slot 2 (input sender + HD-2D renderer)
 * - Relays lobby selections, match start, inputs, snapshots, VFX events, rematch, and RTT ping/pong
 */

/** @type {Map<string, { code: string, host: WebSocket | null, guest: WebSocket | null, hostRole: string, guestRole: string, stageId: string, hazards: boolean, createdAt: number }>} */
const rooms = new Map();

function makeRoomCode() {
  for (let i = 0; i < 40; i++) {
    let code = '';
    for (let j = 0; j < 4; j++) {
      code += ROOM_CHARS[Math.floor(Math.random() * ROOM_CHARS.length)];
    }
    if (!rooms.has(code)) return code;
  }
  return String(Date.now()).slice(-4);
}

function sendJson(ws, payload) {
  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function broadcastRoom(room, payload) {
  sendJson(room.host, payload);
  sendJson(room.guest, payload);
}

function lobbyState(room) {
  return {
    type: 'lobby_state',
    code: room.code,
    hasGuest: Boolean(room.guest && room.guest.readyState === WebSocket.OPEN),
    hostRole: room.hostRole,
    guestRole: room.guestRole,
    stageId: room.stageId,
    hazards: room.hazards,
  };
}

function leaveRoom(ws) {
  const code = ws._roomCode;
  if (!code) return;
  const room = rooms.get(code);
  ws._roomCode = null;
  ws._role = null;
  if (!room) return;

  if (room.host === ws) {
    if (room.guest && room.guest.readyState === WebSocket.OPEN) {
      sendJson(room.guest, { type: 'peer_left', reason: 'host_left' });
      room.guest._roomCode = null;
      room.guest._role = null;
    }
    rooms.delete(code);
  } else if (room.guest === ws) {
    room.guest = null;
    sendJson(room.host, { type: 'peer_left', reason: 'guest_left' });
    sendJson(room.host, lobbyState(room));
  }
}

const server = http.createServer((req, res) => {
  const rawUrl = (req.url || '/').split('?')[0];
  if (rawUrl === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: true, rooms: rooms.size, static: HAS_DIST }));
    return;
  }

  if (HAS_DIST && (req.method === 'GET' || req.method === 'HEAD')) {
    let decoded;
    try {
      decoded = decodeURIComponent(rawUrl);
    } catch {
      res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Bad Request');
      return;
    }
    const relPath = decoded === '/' ? 'index.html' : decoded.replace(/^\/+/, '');
    const absPath = path.resolve(DIST_DIR, relPath);
    if (!absPath.startsWith(DIST_DIR + path.sep)) {
      res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Forbidden');
      return;
    }
    if (fs.existsSync(absPath) && fs.statSync(absPath).isFile()) {
      const stat = fs.statSync(absPath);
      const ext = path.extname(absPath).toLowerCase();
      res.writeHead(200, {
        'Content-Type': MIME_TYPES[ext] ?? 'application/octet-stream',
        'Content-Length': String(stat.size),
        'Accept-Ranges': 'bytes',
        'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=3600',
      });
      if (req.method === 'HEAD') {
        res.end();
        return;
      }
      fs.createReadStream(absPath).pipe(res);
      return;
    }
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not Found');
    return;
  }

  res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('Fury Fist WebSocket Relay Server is running.\n');
});

const wss = new WebSocketServer({ server });

wss.on('connection', (ws) => {
  ws._roomCode = null;
  ws._role = null;

  ws.on('message', (raw) => {
    let msg;
    try {
      msg = JSON.parse(raw.toString());
    } catch {
      return;
    }
    if (!msg || typeof msg.type !== 'string') return;

    switch (msg.type) {
      case 'ping': {
        sendJson(ws, { type: 'pong', ts: msg.ts });
        break;
      }
      case 'create_room': {
        leaveRoom(ws);
        const code = makeRoomCode();
        const room = {
          code,
          host: ws,
          guest: null,
          hostRole: typeof msg.roleId === 'string' ? msg.roleId : 'kunio',
          guestRole: 'riki',
          stageId: typeof msg.stageId === 'string' ? msg.stageId : 'arena_1',
          hazards: msg.hazards !== false,
          createdAt: Date.now(),
        };
        rooms.set(code, room);
        ws._roomCode = code;
        ws._role = 'host';
        sendJson(ws, { type: 'room_created', code, role: 'host' });
        sendJson(ws, lobbyState(room));
        break;
      }
      case 'join_room': {
        leaveRoom(ws);
        const code = String(msg.code || '').trim().toUpperCase();
        const room = rooms.get(code);
        if (!room || !room.host || room.host.readyState !== WebSocket.OPEN) {
          sendJson(ws, { type: 'error', code: 'ROOM_NOT_FOUND', message: 'Room not found.' });
          return;
        }
        if (room.guest && room.guest.readyState === WebSocket.OPEN) {
          sendJson(ws, { type: 'error', code: 'ROOM_FULL', message: 'Room is full.' });
          return;
        }
        room.guest = ws;
        if (typeof msg.roleId === 'string') room.guestRole = msg.roleId;
        ws._roomCode = code;
        ws._role = 'guest';
        sendJson(ws, { type: 'room_joined', code, role: 'guest' });
        broadcastRoom(room, lobbyState(room));
        break;
      }
      case 'leave_room': {
        leaveRoom(ws);
        break;
      }
      case 'lobby_update': {
        const room = rooms.get(ws._roomCode);
        if (!room) return;
        if (ws._role === 'host') {
          if (typeof msg.roleId === 'string') room.hostRole = msg.roleId;
          if (typeof msg.stageId === 'string') room.stageId = msg.stageId;
          if (typeof msg.hazards === 'boolean') room.hazards = msg.hazards;
        } else if (ws._role === 'guest') {
          if (typeof msg.roleId === 'string') room.guestRole = msg.roleId;
        }
        broadcastRoom(room, lobbyState(room));
        break;
      }
      case 'start_match': {
        const room = rooms.get(ws._roomCode);
        if (!room || ws._role !== 'host' || !room.guest) return;
        broadcastRoom(room, {
          type: 'match_start',
          code: room.code,
          hostRole: room.hostRole,
          guestRole: room.guestRole,
          stageId: room.stageId,
          hazards: room.hazards,
        });
        break;
      }
      case 'rematch': {
        const room = rooms.get(ws._roomCode);
        if (!room || !room.guest) return;
        broadcastRoom(room, { type: 'rematch' });
        break;
      }
      case 'input':
      case 'state':
      case 'vfx': {
        const room = rooms.get(ws._roomCode);
        if (!room) return;
        const target = ws._role === 'host' ? room.guest : room.host;
        sendJson(target, msg);
        break;
      }
    }
  });

  ws.on('close', () => leaveRoom(ws));
  ws.on('error', () => leaveRoom(ws));
});

// Clean up stale empty rooms every 10 minutes
setInterval(() => {
  const now = Date.now();
  for (const [code, room] of rooms.entries()) {
    const alive = room.host && room.host.readyState === WebSocket.OPEN;
    if (!alive || now - room.createdAt > 1000 * 60 * 60 * 4) {
      rooms.delete(code);
    }
  }
}, 1000 * 60 * 10);

server.listen(PORT, '0.0.0.0', () => {
  console.log(`[Fury Fist WS Relay] listening on ws://0.0.0.0:${PORT}/ws`);
  if (HAS_DIST) {
    console.log(`[Fury Fist Web] serving ${DIST_DIR} at http://localhost:${PORT}`);
  }
});
