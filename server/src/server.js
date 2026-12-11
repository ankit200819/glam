import { env, assertEnv } from './config/env.js';
import { connectDB } from './config/db.js';
import { createApp } from './app.js';
import { expireStaleOrders } from './controllers/order.controller.js';

assertEnv();

await connectDB();
const app = createApp();
const server = app.listen(env.PORT, () => console.log(`[API] Glamarc server running on :${env.PORT} (${env.NODE_ENV})`));

const timer = setInterval(() => expireStaleOrders().catch((e) => console.error('[JOB]', e.message)), 10 * 60 * 1000);

const shutdown = (sig) => {
  console.log(`\n[API] ${sig} received, shutting down...`);
  clearInterval(timer);
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(1), 10000).unref();
};
['SIGINT', 'SIGTERM'].forEach((s) => process.on(s, () => shutdown(s)));
process.on('unhandledRejection', (e) => console.error('[UNHANDLED]', e));
