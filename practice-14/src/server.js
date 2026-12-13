import { once } from 'node:events';
import { createApp } from './app.js';
import { readConfig } from './config.js';
import { createPool } from './db.js';
import { createShutdown } from './lifecycle.js';
import { createLogger } from './logger.js';
import { createPostgresStore } from './store.js';

let logger = createLogger();
let pool;
let stage = 'configuration';

try {
  const config = readConfig();
  logger = createLogger({ level: config.logLevel });
  stage = 'database';
  pool = createPool(config.connectionString, { logger });
  const store = createPostgresStore(pool);
  if (!(await store.ping())) {
    throw new Error('Проверка PostgreSQL не пройдена.');
  }

  stage = 'listen';
  const app = createApp({
    store,
    logger,
    enableDebugReset: config.enableDebugReset,
    releaseVersion: config.releaseVersion,
  });
  const server = app.listen(config.port, config.host);
  await once(server, 'listening');
  logger.info('server_started', {
    host: config.host,
    port: config.port,
    version: config.releaseVersion,
  });

  const shutdown = createShutdown({ server, pool, logger });
  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.once(signal, () => {
      shutdown(signal).then(
        () => {
          process.exitCode = 0;
        },
        () => {
          process.exitCode = 1;
          process.exit();
        },
      );
    });
  }
} catch (error) {
  logger.error('startup_failed', {
    stage,
    ...(stage === 'configuration' ? { reason: error.message } : {}),
  });
  await pool?.end().catch(() => {});
  process.exitCode = 1;
}
