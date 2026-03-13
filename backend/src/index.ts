import { createApp } from './app';
import { config } from './config';
import { getDb, closeDb } from './db';

// Initialize DB eagerly so schema errors surface at boot
getDb();

const app = createApp();

const server = app.listen(config.port, () => {
  console.log(`[dinehub] API listening on port ${config.port} (${config.nodeEnv})`);
});

function shutdown(signal: string) {
  console.log(`[dinehub] Received ${signal}, shutting down...`);
  server.close(() => {
    closeDb();
    process.exit(0);
  });
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
