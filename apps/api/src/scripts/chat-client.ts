import { randomUUID } from 'node:crypto';
import { createInterface } from 'node:readline';
import { io } from 'socket.io-client';

const [token, tripId, oneShot] = process.argv.slice(2);
if (!token || !tripId) {
  console.log('usage: npm run chat --workspace apps/api -- <accessToken> <tripId> ["message to send once"]');
  process.exit(1);
}

const url = process.env.CHAT_URL ?? 'http://localhost:8080';
const path = process.env.CHAT_PATH ?? '/api/socket.io'; // direct to an API instance: CHAT_PATH=/socket.io

const socket = io(url, { path, transports: ['websocket'], auth: { token }, reconnection: false });

type Ack = { ok: boolean; error?: string; retryAfterMs?: number };

function send(body: string): void {
  socket.emit('message:send', { tripId, body, clientId: randomUUID() }, (res: Ack) => {
    if (!res.ok) {
      console.log(`send failed: ${res.error}${res.retryAfterMs ? ` (retry in ${res.retryAfterMs} ms)` : ''}`);
    }
  });
}

function start(): void {
  if (oneShot) {
    send(oneShot);
    setTimeout(() => socket.disconnect(), 1_000).unref();
    return;
  }
  const lines = createInterface({ input: process.stdin });
  lines.on('line', (line) => {
    if (line.trim()) send(line);
  });
  // Piped input (e.g. `seq 1 70 | ...`): give the acks a moment, then leave.
  lines.on('close', () => setTimeout(() => socket.disconnect(), 1_500).unref());
}

socket.on('connect', () => {
  console.log(`connected (${socket.id})`);
  socket.emit('trip:join', { tripId }, (res: Ack) => {
    console.log(res.ok ? 'joined trip room' : `join failed: ${res.error}`);
    start(); // continue even when the join failed, so you can see how sending fails too
  });
});

socket.on('connect_error', (err) => {
  console.log(`connect_error: ${err.message}`);
  process.exit(1);
});
socket.on('message:new', (m: { senderName: string | null; senderId: string; body: string }) => {
  console.log(`${m.senderName ?? m.senderId.slice(0, 8)}: ${m.body}`);
});
socket.on('notification:new', (n: unknown) => console.log('notification:', JSON.stringify(n)));
socket.on('auth:expired', () => console.log('auth:expired (refresh the token and reconnect)'));
socket.on('disconnect', (reason) => {
  console.log(`disconnected: ${reason}`);
  process.exit(0);
});