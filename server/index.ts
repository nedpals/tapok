import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve } from '@hono/node-server';
import { createApp } from './app.js';

const port = Number(process.env.PORT ?? 4321);
const currentDir = path.dirname(fileURLToPath(import.meta.url));

// Support running from both tsx (server/index.ts) and compiled JS (dist/server/server/index.js).
const candidateStaticDirs = [
  path.resolve(currentDir, '../dist/web'),
  path.resolve(currentDir, '../../web')
];
const staticDir = candidateStaticDirs.find((dir) => existsSync(path.join(dir, 'index.html')));

const directoryUrl = (process.env.DIRECTORY_URL ?? process.env.VITE_DIRECTORY_URL)?.trim() || undefined;

const app = createApp({
  staticDir,
  directoryUrl
});

const server = serve(
  {
    fetch: app.fetch,
    hostname: '0.0.0.0',
    port
  },
  (info) => {
    console.log(
      `Tapok server listening on http://localhost:${info.port}${staticDir ? ` (serving ${staticDir})` : ''}`
    );
  }
);

function shutdown(signal: string) {
  console.log(`Received ${signal}, shutting down Tapok server...`);
  server.close(() => {
    process.exit(0);
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
