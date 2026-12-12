import { env, assertEnv } from './config/env.js';
import { connectDB } from './config/db.js';
import { createApp } from './app.js';
import { expireStaleOrders } from './controllers/order.controller.js';
import { logger, reportError } from './utils/logger.js';

assertEnv();

await connectDB();
const app = createApp();
const server = app.listen(env.PORT, () =>
  logger.info(`Glamarc API running on :${env.PORT}`, { env: env.NODE_ENV })
);

const timer = setInterval(
  () => expireStaleOrders().catch((e) => logger.error('Stale order cleanup failed', { error: e.message })),
  10 * 60 * 1000
);

const shutdown = (sig) => {
  logger.info(`${sig} received, shutting down gracefully`);
  clearInterval(timer);
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(1), 10000).unref();
};
['SIGINT', 'SIGTERM'].forEach((s) => process.on(s, () => shutdown(s)));
process.on('unhandledRejection', (e) => {
  logger.error('Unhandled promise rejection', { error: e?.message || String(e) });
  reportError(e);
});
