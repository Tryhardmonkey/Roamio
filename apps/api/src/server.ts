import { createApp } from './app.js';
import { env } from './config/env.js';
import { logger } from './lib/logger.js';
import { registerRealtimeEventBridge } from './realtime/event-bridge.js';
import { attachRealtime } from './realtime/socket.js';

const app = await createApp();

const server = app.listen(env.PORT, () => {
  logger.info(`API listening on port ${env.PORT}`);
});

// Nginx reuses upstream connections for up to 60s. Node must keep them open longer,
// or an idle connection can be closed just as Nginx reuses it (a rare 502).
server.keepAliveTimeout = 65_000;
server.headersTimeout = 66_000;

const realtime = attachRealtime(server);
registerRealtimeEventBridge(realtime.io);

function shutdown(signal: string) {
  logger.info(`${signal} received, shutting down`);
  server.close(() => process.exit(0));
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
